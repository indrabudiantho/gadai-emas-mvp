import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { getPresignedDownloadUrl } from '../services/storageService';

const router = Router();

const customerSchema = z.object({
  nik: z
    .string()
    .regex(/^\d{16}$/, 'NIK KTP harus terdiri dari tepat 16 digit angka'),
  fullName: z.string().min(2, 'Nama lengkap minimal 2 karakter'),
  phone: z.string().min(8, 'Nomor telepon minimal 8 digit'),
  address: z.string().min(5, 'Alamat minimal 5 karakter'),
  ktpPhotoKey: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  isBlacklisted: z.boolean().optional(),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const customers = await prisma.customer.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(q
          ? {
              OR: [
                { fullName: { contains: q, mode: 'insensitive' } },
                { nik: { contains: q } },
                { phone: { contains: q } },
              ],
            }
          : {}),
      },
      include: {
        _count: { select: { pawnLoans: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const enriched = await Promise.all(
      customers.map(async (c) => ({
        ...c,
        ktpPhotoUrl: c.ktpPhotoKey ? await getPresignedDownloadUrl(c.ktpPhotoKey).catch(() => null) : null,
      }))
    );

    res.json({ data: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const customer = await prisma.customer.findFirst({
      where: { id: req.params.id, branchId: req.user!.branchId },
      include: {
        pawnLoans: {
          orderBy: { createdAt: 'desc' },
          include: { collateralItems: true },
        },
      },
    });
    if (!customer) {
      throw new AppError('Nasabah tidak ditemukan', 404);
    }

    const ktpPhotoUrl = customer.ktpPhotoKey
      ? await getPresignedDownloadUrl(customer.ktpPhotoKey).catch(() => null)
      : null;

    res.json({
      data: {
        ...customer,
        ktpPhotoUrl,
        pawnLoans: customer.pawnLoans.map((l) => ({
          ...l,
          principalAmount: Number(l.principalAmount),
          outstandingPrincipal: Number(l.outstandingPrincipal),
          appraisedTotalValue: Number(l.appraisedTotalValue),
          ltvPercent: Number(l.ltvPercent),
          interestRatePer15Days: Number(l.interestRatePer15Days),
          adminFee: Number(l.adminFee),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const body = customerSchema.parse(req.body);
    const created = await prisma.customer.create({
      data: {
        branchId: req.user!.branchId,
        nik: body.nik,
        fullName: body.fullName,
        phone: body.phone,
        address: body.address,
        ktpPhotoKey: body.ktpPhotoKey ?? null,
        notes: body.notes ?? null,
        isBlacklisted: body.isBlacklisted ?? false,
      },
    });

    await prisma.auditLog.create({
      data: {
        branchId: req.user!.branchId,
        userId: req.user!.userId,
        action: 'CREATE_CUSTOMER',
        entityType: 'Customer',
        entityId: created.id,
        metadata: { nik: created.nik, fullName: created.fullName },
      },
    });

    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const body = customerSchema.partial().parse(req.body);
    const existing = await prisma.customer.findFirst({
      where: { id: req.params.id, branchId: req.user!.branchId },
    });
    if (!existing) {
      throw new AppError('Nasabah tidak ditemukan', 404);
    }

    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data: body,
    });

    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
