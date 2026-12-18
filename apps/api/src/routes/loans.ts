import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  GoldKarat,
  LoanStatus,
  PaymentMethod,
  PaymentType,
  UserRole,
  VaultAction,
  VaultStatus,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { generateDocumentNumber } from '../lib/formatters';
import {
  addDays,
  calculateAccruedInterest,
  calculateItemAppraisal,
  calculateLtvPercent,
  DEFAULT_GRACE_PERIOD_DAYS,
  DEFAULT_INTEREST_RATE_PER_15_DAYS,
  DEFAULT_TENOR_DAYS,
  evaluateEffectiveLoanStatus,
} from '../services/loanCalculator';
import { generateReceiptPdf, generateSbgPdf } from '../services/pdfService';
import { getPresignedDownloadUrl } from '../services/storageService';
import { startLoanApprovalWorkflow, getWorkflowExecutionGraph } from '../services/workflowService';

const router = Router();

const pdfRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Terlalu banyak permintaan cetak PDF. Silakan coba lagi dalam beberapa menit.',
  },
});

const createLoanSchema = z.object({
  customerId: z.string().min(1, 'Nasabah wajib dipilih'),
  principalAmount: z.number().int().positive('Uang pinjaman harus lebih dari 0'),
  interestRatePer15Days: z.number().min(0.1).max(10).default(DEFAULT_INTEREST_RATE_PER_15_DAYS),
  adminFee: z.number().int().min(0).default(25000),
  tenorDays: z.number().int().min(15).max(360).default(DEFAULT_TENOR_DAYS),
  gracePeriodDays: z.number().int().min(0).max(60).default(DEFAULT_GRACE_PERIOD_DAYS),
  disbursementMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.TUNAI),
  overrideLtv: z.boolean().optional().default(false),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        itemType: z.string().min(2, 'Jenis barang wajib diisi'),
        description: z.string().min(2, 'Keterangan barang wajib diisi'),
        karat: z.nativeEnum(GoldKarat),
        grossWeightGrams: z.number().positive('Berat kotor harus positif'),
        stoneDeductionGrams: z.number().min(0).default(0),
        photoKeys: z.array(z.string()).optional().default([]),
        sealCode: z.string().min(3).optional(),
        vaultSlot: z.string().min(2, 'Lokasi slot brankas wajib diisi'),
      })
    )
    .min(1, 'Minimal 1 barang jaminan emas wajib ditambahkan'),
});

const recordPaymentSchema = z.object({
  type: z.enum([
    PaymentType.SEWA_MODAL,
    PaymentType.CICIL_POKOK,
    PaymentType.PERPANJANGAN,
    PaymentType.PELUNASAN,
  ]),
  principalPaid: z.number().int().min(0).optional().default(0),
  feePaid: z.number().int().min(0).optional().default(0),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.TUNAI),
  notes: z.string().optional(),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
    const now = new Date();

    const loans = await prisma.pawnLoan.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(q
          ? {
              OR: [
                { ticketNumber: { contains: q, mode: 'insensitive' } },
                { customer: { fullName: { contains: q, mode: 'insensitive' } } },
                { customer: { nik: { contains: q } } },
              ],
            }
          : {}),
      },
      include: {
        customer: { select: { id: true, fullName: true, nik: true, phone: true } },
        appraiser: { select: { name: true } },
        collateralItems: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    const formatted = loans
      .map((l) => {
        const effectiveStatus = evaluateEffectiveLoanStatus(
          l.status,
          l.maturityDate,
          l.gracePeriodEndDate,
          now
        );
        const outstanding = Number(l.outstandingPrincipal);
        const accrual =
          effectiveStatus === 'LUNAS' || effectiveStatus === 'LELANG'
            ? {
                elapsedDays: 0,
                slabsUsed: 0,
                interestPerSlab: 0,
                accruedInterest: 0,
                totalPayoff: 0,
              }
            : calculateAccruedInterest({
                outstandingPrincipal: outstanding,
                interestRatePer15Days: Number(l.interestRatePer15Days),
                interestBaseDate: l.interestBaseDate,
                asOfDate: now,
              });

        return {
          ...l,
          status: effectiveStatus,
          principalAmount: Number(l.principalAmount),
          outstandingPrincipal: outstanding,
          appraisedTotalValue: Number(l.appraisedTotalValue),
          ltvPercent: Number(l.ltvPercent),
          interestRatePer15Days: Number(l.interestRatePer15Days),
          adminFee: Number(l.adminFee),
          accrual,
          collateralItems: l.collateralItems.map((i) => ({
            ...i,
            grossWeightGrams: Number(i.grossWeightGrams),
            stoneDeductionGrams: Number(i.stoneDeductionGrams),
            netWeightGrams: Number(i.netWeightGrams),
            goldRatePerGram: Number(i.goldRatePerGram),
            appraisedValue: Number(i.appraisedValue),
          })),
        };
      })
      .filter((l) => (!statusFilter ? true : l.status === statusFilter));

    res.json({ data: formatted });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const loan = await prisma.pawnLoan.findFirst({
      where: { id: req.params.id, branchId: req.user!.branchId },
      include: {
        branch: true,
        customer: true,
        appraiser: { select: { id: true, name: true, role: true } },
        approvedBy: { select: { id: true, name: true, role: true } },
        collateralItems: {
          include: {
            vaultLogs: {
              orderBy: { createdAt: 'desc' },
              include: { performedBy: { select: { name: true } } },
            },
          },
        },
        payments: {
          orderBy: { paidAt: 'desc' },
          include: { cashier: { select: { name: true } } },
        },
      },
    });

    if (!loan) {
      throw new AppError('Surat Bukti Gadai tidak ditemukan', 404);
    }

    const now = new Date();
    const effectiveStatus = evaluateEffectiveLoanStatus(
      loan.status,
      loan.maturityDate,
      loan.gracePeriodEndDate,
      now
    );
    const outstanding = Number(loan.outstandingPrincipal);

    const accrual =
      effectiveStatus === 'LUNAS' || effectiveStatus === 'LELANG'
        ? {
            elapsedDays: 0,
            slabsUsed: 0,
            interestPerSlab: 0,
            accruedInterest: 0,
            totalPayoff: 0,
          }
        : calculateAccruedInterest({
            outstandingPrincipal: outstanding,
            interestRatePer15Days: Number(loan.interestRatePer15Days),
            interestBaseDate: loan.interestBaseDate,
            asOfDate: now,
          });

    const itemsWithUrls = await Promise.all(
      loan.collateralItems.map(async (item) => ({
        ...item,
        grossWeightGrams: Number(item.grossWeightGrams),
        stoneDeductionGrams: Number(item.stoneDeductionGrams),
        netWeightGrams: Number(item.netWeightGrams),
        goldRatePerGram: Number(item.goldRatePerGram),
        appraisedValue: Number(item.appraisedValue),
        photoUrls: await Promise.all(
          item.photoKeys.map((k) => getPresignedDownloadUrl(k).catch(() => ''))
        ),
      }))
    );

    res.json({
      data: {
        ...loan,
        status: effectiveStatus,
        principalAmount: Number(loan.principalAmount),
        outstandingPrincipal: outstanding,
        appraisedTotalValue: Number(loan.appraisedTotalValue),
        ltvPercent: Number(loan.ltvPercent),
        interestRatePer15Days: Number(loan.interestRatePer15Days),
        adminFee: Number(loan.adminFee),
        accrual,
        collateralItems: itemsWithUrls,
        payments: loan.payments.map((p) => ({
          ...p,
          amount: Number(p.amount),
          principalPaid: Number(p.principalPaid),
          interestPaid: Number(p.interestPaid),
          feePaid: Number(p.feePaid),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireRole(UserRole.PENAKSIR, UserRole.KEPALA_CABANG, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const body = createLoanSchema.parse(req.body);
      const branchId = req.user!.branchId;

      const customer = await prisma.customer.findFirst({
        where: { id: body.customerId, branchId },
      });
      if (!customer) {
        throw new AppError('Nasabah tidak ditemukan', 404);
      }
      if (customer.isBlacklisted) {
        throw new AppError('Nasabah masuk daftar hitam dan tidak dapat mengajukan gadai', 403);
      }

      const rates = await prisma.goldRate.findMany({ where: { branchId } });
      const rateMap = new Map(rates.map((r) => [r.karat, r]));

      let appraisedTotalValue = 0;
      let maxLoanTotal = 0;

      const calculatedItems = body.items.map((item) => {
        const rate = rateMap.get(item.karat);
        if (!rate) {
          throw new AppError(`Harga emas untuk karat ${item.karat} belum diatur`, 400);
        }
        const calc = calculateItemAppraisal({
          grossWeightGrams: item.grossWeightGrams,
          stoneDeductionGrams: item.stoneDeductionGrams,
          goldRatePerGram: Number(rate.pricePerGram),
          maxLtvPercent: Number(rate.maxLtvPercent),
        });

        appraisedTotalValue += calc.appraisedValue;
        maxLoanTotal += calc.maxLoanAmount;

        return {
          ...item,
          goldRatePerGram: Number(rate.pricePerGram),
          netWeightGrams: calc.netWeightGrams,
          appraisedValue: calc.appraisedValue,
          sealCode: item.sealCode || generateDocumentNumber('SGL'),
        };
      });

      if (body.principalAmount > maxLoanTotal) {
        const canOverride =
          body.overrideLtv &&
          (req.user!.role === UserRole.KEPALA_CABANG || req.user!.role === UserRole.ADMIN);

        if (!canOverride) {
          throw new AppError(
            `Uang pinjaman (Rp ${body.principalAmount.toLocaleString('id-ID')}) melebihi batas maksimal LTV (Rp ${maxLoanTotal.toLocaleString('id-ID')}). Persetujuan Kepala Cabang diperlukan.`,
            400
          );
        }
      }

      const ltvPercent = calculateLtvPercent(body.principalAmount, appraisedTotalValue);
      const now = new Date();
      const maturityDate = addDays(now, body.tenorDays);
      const gracePeriodEndDate = addDays(maturityDate, body.gracePeriodDays);
      const ticketNumber = generateDocumentNumber('SBG');
      const receiptNumber = generateDocumentNumber('KWT');

      const created = await prisma.$transaction(async (tx) => {
        const loan = await tx.pawnLoan.create({
          data: {
            branchId,
            ticketNumber,
            customerId: customer.id,
            appraiserId: req.user!.userId,
            approvedById: body.overrideLtv ? req.user!.userId : null,
            principalAmount: body.principalAmount,
            outstandingPrincipal: body.principalAmount,
            appraisedTotalValue,
            ltvPercent,
            interestRatePer15Days: body.interestRatePer15Days,
            adminFee: body.adminFee,
            tenorDays: body.tenorDays,
            gracePeriodDays: body.gracePeriodDays,
            startDate: now,
            interestBaseDate: now,
            maturityDate,
            gracePeriodEndDate,
            status: LoanStatus.AKTIF,
            notes: body.notes ?? null,
            collateralItems: {
              create: calculatedItems.map((ci) => ({
                branchId,
                itemType: ci.itemType,
                description: ci.description,
                karat: ci.karat,
                grossWeightGrams: ci.grossWeightGrams,
                stoneDeductionGrams: ci.stoneDeductionGrams,
                netWeightGrams: ci.netWeightGrams,
                goldRatePerGram: ci.goldRatePerGram,
                appraisedValue: ci.appraisedValue,
                photoKeys: ci.photoKeys,
                sealCode: ci.sealCode,
                vaultSlot: ci.vaultSlot,
                vaultStatus: VaultStatus.DI_BRANKAS,
                vaultLogs: {
                  create: {
                    action: VaultAction.MASUK_BRANKAS,
                    toSlot: ci.vaultSlot,
                    performedById: req.user!.userId,
                    notes: `Masuk brankas untuk SBG ${ticketNumber}`,
                  },
                },
              })),
            },
            payments: {
              create: {
                branchId,
                receiptNumber,
                type: PaymentType.PENCAIRAN,
                amount: body.principalAmount,
                principalPaid: 0,
                interestPaid: 0,
                feePaid: body.adminFee,
                paymentMethod: body.disbursementMethod,
                cashierId: req.user!.userId,
                paidAt: now,
                notes: 'Pencairan pinjaman gadai baru',
              },
            },
          },
          include: {
            customer: true,
            collateralItems: true,
            payments: true,
          },
        });

        await tx.auditLog.create({
          data: {
            branchId,
            userId: req.user!.userId,
            action: 'CREATE_PAWN_LOAN',
            entityType: 'PawnLoan',
            entityId: loan.id,
            metadata: {
              ticketNumber,
              principalAmount: body.principalAmount,
              ltvPercent,
              overrideLtv: body.overrideLtv,
            },
          },
        });

        return loan;
      });

      const workflowExecutionArn = await startLoanApprovalWorkflow({
        loanId: created.id,
        ticketNumber: created.ticketNumber,
        customerId: created.customerId,
        isBlacklisted: customer.isBlacklisted,
        ltvPercent: Number(created.ltvPercent),
        principalAmount: Number(created.principalAmount),
        managerApproved: Boolean(created.approvedById),
      });

      if (workflowExecutionArn) {
        await prisma.pawnLoan.update({
          where: { id: created.id },
          data: { workflowExecutionArn },
        });
      }

      res.status(201).json({
        data: {
          ...created,
          principalAmount: Number(created.principalAmount),
          outstandingPrincipal: Number(created.outstandingPrincipal),
          appraisedTotalValue: Number(created.appraisedTotalValue),
          ltvPercent: Number(created.ltvPercent),
          interestRatePer15Days: Number(created.interestRatePer15Days),
          adminFee: Number(created.adminFee),
          workflowExecutionArn,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/payments',
  requireRole(UserRole.KASIR, UserRole.KEPALA_CABANG, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const body = recordPaymentSchema.parse(req.body);
      const branchId = req.user!.branchId;

      const loan = await prisma.pawnLoan.findFirst({
        where: { id: String(req.params.id), branchId },
        include: { collateralItems: true },
      });

      if (!loan) {
        throw new AppError('Surat Bukti Gadai tidak ditemukan', 404);
      }
      if (loan.status === LoanStatus.LUNAS || loan.status === LoanStatus.LELANG) {
        throw new AppError(`Pinjaman sudah berstatus ${loan.status} dan tidak dapat menerima pembayaran`, 400);
      }

      const now = new Date();
      const outstanding = Number(loan.outstandingPrincipal);
      const accrual = calculateAccruedInterest({
        outstandingPrincipal: outstanding,
        interestRatePer15Days: Number(loan.interestRatePer15Days),
        interestBaseDate: loan.interestBaseDate,
        asOfDate: now,
      });

      let principalPaid = 0;
      let interestPaid = accrual.accruedInterest;
      const feePaid = body.feePaid;
      let newOutstanding = outstanding;
      let newStatus: LoanStatus = loan.status;
      let newMaturityDate = loan.maturityDate;
      let newGraceEndDate = loan.gracePeriodEndDate;
      let newRenewalCount = loan.renewalCount;

      if (body.type === PaymentType.SEWA_MODAL) {
        // Interest-only payment: resets interest accrual clock to today
        principalPaid = 0;
      } else if (body.type === PaymentType.CICIL_POKOK) {
        if (body.principalPaid <= 0) {
          throw new AppError('Nominal cicilan pokok harus lebih dari 0', 400);
        }
        if (body.principalPaid >= outstanding) {
          throw new AppError(
            'Nominal cicilan mencapai/melebihi sisa pokok. Gunakan transaksi PELUNASAN.',
            400
          );
        }
        principalPaid = body.principalPaid;
        newOutstanding = outstanding - principalPaid;
      } else if (body.type === PaymentType.PERPANJANGAN) {
        // Pay accrued interest (+ optional principal reduction) and extend maturity by tenorDays
        if (body.principalPaid >= outstanding) {
          throw new AppError('Nominal pengurangan pokok melebihi sisa pokok. Gunakan PELUNASAN.', 400);
        }
        principalPaid = body.principalPaid;
        newOutstanding = outstanding - principalPaid;
        newMaturityDate = addDays(now, loan.tenorDays);
        newGraceEndDate = addDays(newMaturityDate, loan.gracePeriodDays);
        newRenewalCount += 1;
        newStatus = LoanStatus.DIPERPANJANG;
      } else if (body.type === PaymentType.PELUNASAN) {
        principalPaid = outstanding;
        newOutstanding = 0;
        newStatus = LoanStatus.LUNAS;
      }

      const totalAmount = principalPaid + interestPaid + feePaid;
      const receiptNumber = generateDocumentNumber('KWT');

      const result = await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.create({
          data: {
            pawnLoanId: loan.id,
            branchId,
            receiptNumber,
            type: body.type,
            amount: totalAmount,
            principalPaid,
            interestPaid,
            feePaid,
            slabsCovered: accrual.slabsUsed,
            paymentMethod: body.paymentMethod,
            cashierId: req.user!.userId,
            paidAt: now,
            notes: body.notes ?? null,
          },
        });

        const updatedLoan = await tx.pawnLoan.update({
          where: { id: loan.id },
          data: {
            outstandingPrincipal: newOutstanding,
            interestBaseDate: now,
            maturityDate: newMaturityDate,
            gracePeriodEndDate: newGraceEndDate,
            renewalCount: newRenewalCount,
            status: newStatus,
          },
        });

        if (newStatus === LoanStatus.LUNAS) {
          for (const item of loan.collateralItems) {
            await tx.collateralItem.update({
              where: { id: item.id },
              data: { vaultStatus: VaultStatus.DISERAHKAN },
            });
            await tx.vaultLog.create({
              data: {
                collateralItemId: item.id,
                action: VaultAction.KELUAR_TEBUS,
                fromSlot: item.vaultSlot,
                performedById: req.user!.userId,
                notes: `Barang diserahkan ke nasabah (Pelunasan ${receiptNumber})`,
              },
            });
          }
        }

        await tx.auditLog.create({
          data: {
            branchId,
            userId: req.user!.userId,
            action: `PAYMENT_${body.type}`,
            entityType: 'PawnLoan',
            entityId: loan.id,
            metadata: { receiptNumber, totalAmount, principalPaid, interestPaid, newStatus },
          },
        });

        return { payment, updatedLoan };
      });

      res.status(201).json({
        data: {
          payment: {
            ...result.payment,
            amount: Number(result.payment.amount),
            principalPaid: Number(result.payment.principalPaid),
            interestPaid: Number(result.payment.interestPaid),
            feePaid: Number(result.payment.feePaid),
          },
          loanStatus: result.updatedLoan.status,
          outstandingPrincipal: Number(result.updatedLoan.outstandingPrincipal),
          maturityDate: result.updatedLoan.maturityDate,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/forfeit',
  requireRole(UserRole.KEPALA_CABANG, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const loan = await prisma.pawnLoan.findFirst({
        where: { id: String(req.params.id), branchId: req.user!.branchId },
        include: { collateralItems: true },
      });

      if (!loan) {
        throw new AppError('Surat Bukti Gadai tidak ditemukan', 404);
      }
      if (loan.status === LoanStatus.LUNAS || loan.status === LoanStatus.LELANG) {
        throw new AppError(`Pinjaman sudah berstatus ${loan.status}`, 400);
      }

      const now = new Date();
      const effective = evaluateEffectiveLoanStatus(
        loan.status,
        loan.maturityDate,
        loan.gracePeriodEndDate,
        now
      );

      if (effective !== 'SIAP_LELANG') {
        throw new AppError(
          'Pinjaman belum melewati batas masa tenggang (grace period) untuk dilelang',
          400
        );
      }

      const notes = typeof req.body?.notes === 'string' ? req.body.notes : 'Penetapan lelang barang jaminan jatuh tempo';

      await prisma.$transaction(async (tx) => {
        await tx.pawnLoan.update({
          where: { id: loan.id },
          data: { status: LoanStatus.LELANG, notes },
        });

        for (const item of loan.collateralItems) {
          await tx.collateralItem.update({
            where: { id: item.id },
            data: { vaultStatus: VaultStatus.TERLELANG },
          });
          await tx.vaultLog.create({
            data: {
              collateralItemId: item.id,
              action: VaultAction.KELUAR_LELANG,
              fromSlot: item.vaultSlot,
              performedById: req.user!.userId,
              notes,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            branchId: req.user!.branchId,
            userId: req.user!.userId,
            action: 'FORFEIT_PAWN_LOAN',
            entityType: 'PawnLoan',
            entityId: loan.id,
            metadata: { ticketNumber: loan.ticketNumber, notes },
          },
        });
      });

      res.json({ message: 'Pinjaman berhasil ditetapkan ke status LELANG' });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id/workflow', async (req, res, next) => {
  try {
    const loan = await prisma.pawnLoan.findFirst({
      where: { id: String(req.params.id), branchId: req.user!.branchId },
      select: { id: true, ticketNumber: true, workflowExecutionArn: true },
    });

    if (!loan) {
      throw new AppError('Surat Bukti Gadai tidak ditemukan', 404);
    }

    if (!loan.workflowExecutionArn) {
      res.json({ data: null });
      return;
    }

    const graph = await getWorkflowExecutionGraph(loan.workflowExecutionArn);
    res.json({ data: graph });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/pdf', pdfRateLimiter, async (req, res, next) => {
  try {
    const loan = await prisma.pawnLoan.findFirst({
      where: { id: String(req.params.id), branchId: req.user!.branchId },
      include: {
        branch: true,
        customer: true,
        appraiser: true,
        collateralItems: true,
      },
    });
    if (!loan) {
      throw new AppError('Surat Bukti Gadai tidak ditemukan', 404);
    }

    const pdfBuffer = await generateSbgPdf({
      ticketNumber: loan.ticketNumber,
      branchName: loan.branch.name,
      branchAddress: loan.branch.address,
      branchPhone: loan.branch.phone,
      customerName: loan.customer.fullName,
      customerNik: loan.customer.nik,
      customerPhone: loan.customer.phone,
      customerAddress: loan.customer.address,
      appraiserName: loan.appraiser.name,
      startDate: loan.startDate,
      maturityDate: loan.maturityDate,
      gracePeriodEndDate: loan.gracePeriodEndDate,
      appraisedTotalValue: Number(loan.appraisedTotalValue),
      principalAmount: Number(loan.principalAmount),
      outstandingPrincipal: Number(loan.outstandingPrincipal),
      ltvPercent: Number(loan.ltvPercent),
      interestRatePer15Days: Number(loan.interestRatePer15Days),
      adminFee: Number(loan.adminFee),
      status: evaluateEffectiveLoanStatus(loan.status, loan.maturityDate, loan.gracePeriodEndDate),
      notes: loan.notes,
      items: loan.collateralItems.map((i) => ({
        itemType: i.itemType,
        description: i.description,
        karat: i.karat,
        grossWeightGrams: Number(i.grossWeightGrams),
        stoneDeductionGrams: Number(i.stoneDeductionGrams),
        netWeightGrams: Number(i.netWeightGrams),
        appraisedValue: Number(i.appraisedValue),
        sealCode: i.sealCode,
        vaultSlot: i.vaultSlot,
      })),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${loan.ticketNumber}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

router.get('/payments/:paymentId/pdf', pdfRateLimiter, async (req, res, next) => {
  try {
    const payment = await prisma.payment.findFirst({
      where: { id: String(req.params.paymentId), branchId: req.user!.branchId },
      include: {
        branch: true,
        cashier: true,
        pawnLoan: { include: { customer: true } },
      },
    });
    if (!payment) {
      throw new AppError('Kwitansi pembayaran tidak ditemukan', 404);
    }

    const pdfBuffer = await generateReceiptPdf({
      receiptNumber: payment.receiptNumber,
      ticketNumber: payment.pawnLoan.ticketNumber,
      branchName: payment.branch.name,
      branchAddress: payment.branch.address,
      customerName: payment.pawnLoan.customer.fullName,
      customerNik: payment.pawnLoan.customer.nik,
      cashierName: payment.cashier.name,
      paymentType: payment.type,
      paymentMethod: payment.paymentMethod,
      paidAt: payment.paidAt,
      amount: Number(payment.amount),
      principalPaid: Number(payment.principalPaid),
      interestPaid: Number(payment.interestPaid),
      feePaid: Number(payment.feePaid),
      slabsCovered: payment.slabsCovered,
      remainingPrincipal: Number(payment.pawnLoan.outstandingPrincipal),
      newMaturityDate: payment.pawnLoan.maturityDate,
      loanStatus: payment.pawnLoan.status,
      notes: payment.notes,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${payment.receiptNumber}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

export default router;
