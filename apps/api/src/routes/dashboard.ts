import { Router } from 'express';
import { LoanStatus, VaultStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { addDays, evaluateEffectiveLoanStatus } from '../services/loanCalculator';

const router = Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const branchId = req.user!.branchId;
    const now = new Date();
    const sevenDaysFromNow = addDays(now, 7);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [openLoans, vaultCount, todayPayments, goldRates, recentLoans] = await Promise.all([
      prisma.pawnLoan.findMany({
        where: {
          branchId,
          status: { notIn: [LoanStatus.LUNAS, LoanStatus.LELANG] },
        },
        select: {
          id: true,
          outstandingPrincipal: true,
          maturityDate: true,
          gracePeriodEndDate: true,
          status: true,
        },
      }),
      prisma.collateralItem.count({
        where: {
          branchId,
          vaultStatus: { in: [VaultStatus.DI_BRANKAS, VaultStatus.SIAP_LELANG] },
        },
      }),
      prisma.payment.findMany({
        where: {
          branchId,
          paidAt: { gte: startOfToday },
        },
        select: { type: true, amount: true },
      }),
      prisma.goldRate.findMany({
        where: { branchId },
        orderBy: { purityPercent: 'desc' },
      }),
      prisma.pawnLoan.findMany({
        where: { branchId },
        include: { customer: { select: { fullName: true, nik: true } } },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
    ]);

    let totalActivePrincipal = 0;
    let dueSoonCount = 0;
    let overdueCount = 0;
    let siapLelangCount = 0;

    for (const loan of openLoans) {
      totalActivePrincipal += Number(loan.outstandingPrincipal);
      const effective = evaluateEffectiveLoanStatus(
        loan.status,
        loan.maturityDate,
        loan.gracePeriodEndDate,
        now
      );

      if (effective === 'SIAP_LELANG') {
        siapLelangCount += 1;
        overdueCount += 1;
      } else if (effective === 'JATUH_TEMPO') {
        overdueCount += 1;
      } else if (loan.maturityDate <= sevenDaysFromNow) {
        dueSoonCount += 1;
      }
    }

    const todayInflow = todayPayments
      .filter((p) => p.type !== 'PENCAIRAN')
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const todayDisbursement = todayPayments
      .filter((p) => p.type === 'PENCAIRAN')
      .reduce((sum, p) => sum + Number(p.amount), 0);

    res.json({
      data: {
        kpis: {
          activeLoanCount: openLoans.length,
          totalActivePrincipal,
          dueSoonCount,
          overdueCount,
          siapLelangCount,
          vaultItemCount: vaultCount,
          todayTransactionCount: todayPayments.length,
          todayInflow,
          todayDisbursement,
        },
        goldRates: goldRates.map((r) => ({
          ...r,
          purityPercent: Number(r.purityPercent),
          pricePerGram: Number(r.pricePerGram),
          maxLtvPercent: Number(r.maxLtvPercent),
        })),
        recentLoans: recentLoans.map((l) => ({
          id: l.id,
          ticketNumber: l.ticketNumber,
          customerName: l.customer.fullName,
          customerNik: l.customer.nik,
          principalAmount: Number(l.principalAmount),
          outstandingPrincipal: Number(l.outstandingPrincipal),
          maturityDate: l.maturityDate,
          status: evaluateEffectiveLoanStatus(l.status, l.maturityDate, l.gracePeriodEndDate, now),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
