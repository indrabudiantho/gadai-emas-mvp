import { PrismaClient, GoldKarat, UserRole, LoanStatus, VaultStatus, VaultAction, PaymentType, PaymentMethod } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // 1. Default Branch
  const branch = await prisma.branch.upsert({
    where: { code: 'JKT-001' },
    update: {},
    create: {
      code: 'JKT-001',
      name: 'Cabang Utama Jakarta Pusat',
      address: 'Jl. Kebon Sirih No. 45, Menteng, Jakarta Pusat 10340',
      phone: '021-555-0199',
    },
  });

  // 2. Demo Staff Users (password: Password123!)
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const usersData: Array<{ name: string; email: string; role: UserRole }> = [
    { name: 'Budi Santoso (Admin)', email: 'admin@gadaiemas.id', role: UserRole.ADMIN },
    { name: 'Rina Wijaya (Kepala Cabang)', email: 'kepala.cabang@gadaiemas.id', role: UserRole.KEPALA_CABANG },
    { name: 'Dedi Pratama (Penaksir)', email: 'penaksir@gadaiemas.id', role: UserRole.PENAKSIR },
    { name: 'Siti Rahmawati (Kasir)', email: 'kasir@gadaiemas.id', role: UserRole.KASIR },
  ];

  const userMap: Record<string, string> = {};
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        branchId: branch.id,
        name: u.name,
        email: u.email,
        passwordHash,
        role: u.role,
      },
    });
    userMap[u.role] = user.id;
  }

  // 3. Gold Rates (Indonesian IDR per gram)
  const goldRatesData: Array<{
    karat: GoldKarat;
    purityPercent: number;
    pricePerGram: number;
    maxLtvPercent: number;
  }> = [
    { karat: GoldKarat.K24, purityPercent: 99.9, pricePerGram: 1650000, maxLtvPercent: 85 },
    { karat: GoldKarat.K22, purityPercent: 91.6, pricePerGram: 1510000, maxLtvPercent: 82 },
    { karat: GoldKarat.K18, purityPercent: 75.0, pricePerGram: 1235000, maxLtvPercent: 80 },
    { karat: GoldKarat.K14, purityPercent: 58.5, pricePerGram: 960000, maxLtvPercent: 75 },
  ];

  for (const rate of goldRatesData) {
    await prisma.goldRate.upsert({
      where: { branchId_karat: { branchId: branch.id, karat: rate.karat } },
      update: {},
      create: {
        branchId: branch.id,
        karat: rate.karat,
        purityPercent: rate.purityPercent,
        pricePerGram: rate.pricePerGram,
        maxLtvPercent: rate.maxLtvPercent,
        updatedById: userMap[UserRole.KEPALA_CABANG],
      },
    });
  }

  // 4. Sample Customers & Loans (only if none exist)
  const existingLoans = await prisma.pawnLoan.count();
  if (existingLoans === 0) {
    const customer1 = await prisma.customer.upsert({
      where: { nik: '3171041205880001' },
      update: {},
      create: {
        branchId: branch.id,
        nik: '3171041205880001',
        fullName: 'Andi Kurniawan',
        phone: '081234567890',
        address: 'Jl. Cikini Raya No. 12, Jakarta Pusat',
        notes: 'Nasabah prioritas, riwayat pembayaran lancar',
      },
    });

    const customer2 = await prisma.customer.upsert({
      where: { nik: '3174092408920003' },
      update: {},
      create: {
        branchId: branch.id,
        nik: '3174092408920003',
        fullName: 'Dewi Lestari',
        phone: '081398765432',
        address: 'Jl. Kemang Selatan No. 88, Jakarta Selatan',
      },
    });

    const now = new Date();
    const startActive = new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000); // 20 days ago (2 slabs)
    const maturityActive = new Date(startActive.getTime() + 120 * 24 * 60 * 60 * 1000);
    const graceActive = new Date(maturityActive.getTime() + 15 * 24 * 60 * 60 * 1000);

    const loan1 = await prisma.pawnLoan.create({
      data: {
        branchId: branch.id,
        ticketNumber: 'SBG-202612-0001',
        customerId: customer1.id,
        appraiserId: userMap[UserRole.PENAKSIR],
        principalAmount: 12000000,
        outstandingPrincipal: 12000000,
        appraisedTotalValue: 16500000,
        ltvPercent: 72.73,
        interestRatePer15Days: 1.2,
        adminFee: 50000,
        tenorDays: 120,
        gracePeriodDays: 15,
        startDate: startActive,
        interestBaseDate: startActive,
        maturityDate: maturityActive,
        gracePeriodEndDate: graceActive,
        status: LoanStatus.AKTIF,
        notes: 'Logam Mulia Antam 10 gram bersertifikat',
        collateralItems: {
          create: {
            branchId: branch.id,
            itemType: 'Logam Mulia',
            description: 'Antam CertiCard 10g tahun 2025, kondisi mulus',
            karat: GoldKarat.K24,
            grossWeightGrams: 10.0,
            stoneDeductionGrams: 0,
            netWeightGrams: 10.0,
            goldRatePerGram: 1650000,
            appraisedValue: 16500000,
            sealCode: 'SGL-202612-0001',
            vaultSlot: 'BRK-A1-01',
            vaultStatus: VaultStatus.DI_BRANKAS,
            vaultLogs: {
              create: {
                action: VaultAction.MASUK_BRANKAS,
                toSlot: 'BRK-A1-01',
                performedById: userMap[UserRole.PENAKSIR],
                notes: 'Penyimpanan awal saat pencairan SBG',
              },
            },
          },
        },
        payments: {
          create: {
            branchId: branch.id,
            receiptNumber: 'KWT-202612-0001',
            type: PaymentType.PENCAIRAN,
            amount: 12000000,
            principalPaid: 0,
            interestPaid: 0,
            feePaid: 50000,
            paymentMethod: PaymentMethod.TUNAI,
            cashierId: userMap[UserRole.KASIR],
            paidAt: startActive,
            notes: 'Pencairan pinjaman gadai awal',
          },
        },
      },
    });

    // Overdue sample loan (past maturity + grace period -> SIAP_LELANG)
    const startOverdue = new Date(now.getTime() - 140 * 24 * 60 * 60 * 1000);
    const maturityOverdue = new Date(startOverdue.getTime() + 120 * 24 * 60 * 60 * 1000);
    const graceOverdue = new Date(maturityOverdue.getTime() + 15 * 24 * 60 * 60 * 1000);

    await prisma.pawnLoan.create({
      data: {
        branchId: branch.id,
        ticketNumber: 'SBG-202607-0002',
        customerId: customer2.id,
        appraiserId: userMap[UserRole.PENAKSIR],
        principalAmount: 6500000,
        outstandingPrincipal: 6500000,
        appraisedTotalValue: 8645000,
        ltvPercent: 75.19,
        interestRatePer15Days: 1.25,
        adminFee: 35000,
        tenorDays: 120,
        gracePeriodDays: 15,
        startDate: startOverdue,
        interestBaseDate: startOverdue,
        maturityDate: maturityOverdue,
        gracePeriodEndDate: graceOverdue,
        status: LoanStatus.SIAP_LELANG,
        notes: 'Kalung emas 18K dengan liontin mata zirkon',
        collateralItems: {
          create: {
            branchId: branch.id,
            itemType: 'Kalung',
            description: 'Kalung rantai italy 18K + liontin (potongan batu 0.5g)',
            karat: GoldKarat.K18,
            grossWeightGrams: 7.5,
            stoneDeductionGrams: 0.5,
            netWeightGrams: 7.0,
            goldRatePerGram: 1235000,
            appraisedValue: 8645000,
            sealCode: 'SGL-202607-0002',
            vaultSlot: 'BRK-B2-04',
            vaultStatus: VaultStatus.SIAP_LELANG,
            vaultLogs: {
              create: {
                action: VaultAction.MASUK_BRANKAS,
                toSlot: 'BRK-B2-04',
                performedById: userMap[UserRole.PENAKSIR],
                notes: 'Penyimpanan awal',
              },
            },
          },
        },
        payments: {
          create: {
            branchId: branch.id,
            receiptNumber: 'KWT-202607-0002',
            type: PaymentType.PENCAIRAN,
            amount: 6500000,
            principalPaid: 0,
            interestPaid: 0,
            feePaid: 35000,
            paymentMethod: PaymentMethod.TRANSFER,
            cashierId: userMap[UserRole.KASIR],
            paidAt: startOverdue,
            notes: 'Pencairan pinjaman gadai awal',
          },
        },
      },
    });

    console.log(`Seeded branch ${branch.code}, 4 staff users, 4 gold rates, and sample loans (${loan1.ticketNumber}).`);
  } else {
    console.log(`Seed verified: branch ${branch.code}, staff users, and gold rates ready.`);
  }
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
