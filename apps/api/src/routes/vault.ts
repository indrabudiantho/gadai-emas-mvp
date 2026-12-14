import { Router } from 'express';
import { VaultAction, VaultStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const relocateSchema = z.object({
  vaultSlot: z.string().min(2, 'Lokasi rak brankas wajib diisi'),
  notes: z.string().optional(),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const items = await prisma.collateralItem.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(statusParam && Object.values(VaultStatus).includes(statusParam as VaultStatus)
          ? { vaultStatus: statusParam as VaultStatus }
          : {}),
        ...(q
          ? {
              OR: [
                { sealCode: { contains: q, mode: 'insensitive' } },
                { vaultSlot: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
                { pawnLoan: { ticketNumber: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        pawnLoan: {
          select: {
            id: true,
            ticketNumber: true,
            status: true,
            maturityDate: true,
            customer: { select: { fullName: true, nik: true } },
          },
        },
        vaultLogs: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { performedBy: { select: { name: true, role: true } } },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 150,
    });

    res.json({
      data: items.map((item) => ({
        ...item,
        grossWeightGrams: Number(item.grossWeightGrams),
        stoneDeductionGrams: Number(item.stoneDeductionGrams),
        netWeightGrams: Number(item.netWeightGrams),
        goldRatePerGram: Number(item.goldRatePerGram),
        appraisedValue: Number(item.appraisedValue),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:itemId/relocate', async (req, res, next) => {
  try {
    const body = relocateSchema.parse(req.body);
    const existing = await prisma.collateralItem.findFirst({
      where: { id: req.params.itemId, branchId: req.user!.branchId },
    });

    if (!existing) {
      throw new AppError('Barang jaminan tidak ditemukan di brankas', 404);
    }
    if (existing.vaultStatus === VaultStatus.DISERAHKAN || existing.vaultStatus === VaultStatus.TERLELANG) {
      throw new AppError('Barang sudah keluar dari brankas dan tidak dapat dipindahkan', 400);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const item = await tx.collateralItem.update({
        where: { id: existing.id },
        data: { vaultSlot: body.vaultSlot },
      });

      await tx.vaultLog.create({
        data: {
          collateralItemId: existing.id,
          action: VaultAction.PINDAH_LOKASI,
          fromSlot: existing.vaultSlot,
          toSlot: body.vaultSlot,
          performedById: req.user!.userId,
          notes: body.notes ?? 'Pemindahan lokasi penyimpanan brankas',
        },
      });

      return item;
    });

    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
