import { Router } from 'express';
import { GoldKarat, UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const updateRatesSchema = z.object({
  rates: z
    .array(
      z.object({
        karat: z.nativeEnum(GoldKarat),
        purityPercent: z.number().min(10).max(100),
        pricePerGram: z.number().int().positive('Harga per gram harus positif'),
        maxLtvPercent: z.number().min(10).max(95),
      })
    )
    .min(1),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const rates = await prisma.goldRate.findMany({
      where: { branchId: req.user!.branchId },
      include: { updatedBy: { select: { name: true, role: true } } },
      orderBy: { purityPercent: 'desc' },
    });

    res.json({
      data: rates.map((r) => ({
        ...r,
        purityPercent: Number(r.purityPercent),
        pricePerGram: Number(r.pricePerGram),
        maxLtvPercent: Number(r.maxLtvPercent),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/',
  requireRole(UserRole.KEPALA_CABANG, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const { rates } = updateRatesSchema.parse(req.body);
      const branchId = req.user!.branchId;
      const userId = req.user!.userId;

      const updated = await prisma.$transaction(
        rates.map((r) =>
          prisma.goldRate.upsert({
            where: { branchId_karat: { branchId, karat: r.karat } },
            update: {
              purityPercent: r.purityPercent,
              pricePerGram: r.pricePerGram,
              maxLtvPercent: r.maxLtvPercent,
              effectiveDate: new Date(),
              updatedById: userId,
            },
            create: {
              branchId,
              karat: r.karat,
              purityPercent: r.purityPercent,
              pricePerGram: r.pricePerGram,
              maxLtvPercent: r.maxLtvPercent,
              effectiveDate: new Date(),
              updatedById: userId,
            },
          })
        )
      );

      await prisma.auditLog.create({
        data: {
          branchId,
          userId,
          action: 'UPDATE_GOLD_RATES',
          entityType: 'GoldRate',
          entityId: branchId,
          metadata: { rates },
        },
      });

      res.json({
        data: updated.map((r) => ({
          ...r,
          purityPercent: Number(r.purityPercent),
          pricePerGram: Number(r.pricePerGram),
          maxLtvPercent: Number(r.maxLtvPercent),
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
