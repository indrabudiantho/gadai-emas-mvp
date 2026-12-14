import { describe, it, expect } from 'vitest';
import { generateSbgPdf, generateReceiptPdf } from './pdfService';

describe('pdfService', () => {
  it('generates a valid PDF buffer for Surat Bukti Gadai (SBG)', async () => {
    const buffer = await generateSbgPdf({
      ticketNumber: 'SBG-202612-0001',
      branchName: 'Cabang Utama Jakarta Pusat',
      branchAddress: 'Jl. Kebon Sirih No. 45',
      branchPhone: '021-555-0199',
      customerName: 'Andi Kurniawan',
      customerNik: '3171041205880001',
      customerPhone: '081234567890',
      customerAddress: 'Jl. Cikini Raya No. 12',
      appraiserName: 'Dedi Pratama',
      startDate: new Date('2026-12-01'),
      maturityDate: new Date('2027-03-31'),
      gracePeriodEndDate: new Date('2027-04-15'),
      appraisedTotalValue: 16500000,
      principalAmount: 12000000,
      outstandingPrincipal: 12000000,
      ltvPercent: 72.73,
      interestRatePer15Days: 1.2,
      adminFee: 50000,
      status: 'AKTIF',
      items: [
        {
          itemType: 'Logam Mulia',
          description: 'Antam 10g',
          karat: 'K24',
          grossWeightGrams: 10,
          stoneDeductionGrams: 0,
          netWeightGrams: 10,
          appraisedValue: 16500000,
          sealCode: 'SGL-202612-0001',
          vaultSlot: 'BRK-A1-01',
        },
      ],
    });

    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('generates a valid PDF buffer for Bukti Pembayaran', async () => {
    const buffer = await generateReceiptPdf({
      receiptNumber: 'KWT-202612-0002',
      ticketNumber: 'SBG-202612-0001',
      branchName: 'Cabang Utama Jakarta Pusat',
      branchAddress: 'Jl. Kebon Sirih No. 45',
      customerName: 'Andi Kurniawan',
      customerNik: '3171041205880001',
      cashierName: 'Siti Rahmawati',
      paymentType: 'SEWA_MODAL',
      paymentMethod: 'TUNAI',
      paidAt: new Date('2026-12-14'),
      amount: 144000,
      principalPaid: 0,
      interestPaid: 144000,
      feePaid: 0,
      slabsCovered: 1,
      remainingPrincipal: 12000000,
      newMaturityDate: new Date('2027-03-31'),
      loanStatus: 'AKTIF',
    });

    expect(buffer.length).toBeGreaterThan(800);
    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });
});
