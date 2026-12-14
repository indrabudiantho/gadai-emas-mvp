export interface AppraisalItemInput {
  grossWeightGrams: number;
  stoneDeductionGrams: number;
  goldRatePerGram: number;
  maxLtvPercent: number;
}

export interface AppraisalItemResult {
  netWeightGrams: number;
  appraisedValue: number;
  maxLoanAmount: number;
}

export interface InterestAccrualInput {
  outstandingPrincipal: number;
  interestRatePer15Days: number; // e.g., 1.2 for 1.2% per 15 days
  interestBaseDate: Date;
  asOfDate?: Date;
}

export interface InterestAccrualResult {
  elapsedDays: number;
  slabsUsed: number;
  interestPerSlab: number;
  accruedInterest: number;
  totalPayoff: number;
}

export const DEFAULT_TENOR_DAYS = 120;
export const DEFAULT_GRACE_PERIOD_DAYS = 15;
export const SLAB_LENGTH_DAYS = 15;
export const DEFAULT_INTEREST_RATE_PER_15_DAYS = 1.2;

/**
 * Calculates net gold weight, appraised value (Nilai Taksiran), and max loan (Uang Pinjaman Maksimal)
 * using Indonesian IDR integer rounding (floor for conservative collateral valuation).
 */
export function calculateItemAppraisal(input: AppraisalItemInput): AppraisalItemResult {
  if (input.grossWeightGrams <= 0) {
    throw new Error('Berat kotor harus lebih besar dari 0 gram');
  }
  if (input.stoneDeductionGrams < 0) {
    throw new Error('Potongan batu tidak boleh negatif');
  }
  if (input.stoneDeductionGrams >= input.grossWeightGrams) {
    throw new Error('Potongan batu harus lebih kecil dari berat kotor');
  }
  if (input.goldRatePerGram <= 0) {
    throw new Error('Harga emas per gram harus lebih besar dari 0');
  }

  const netWeightGrams = Number((input.grossWeightGrams - input.stoneDeductionGrams).toFixed(3));
  const appraisedValue = Math.floor(netWeightGrams * input.goldRatePerGram);
  const maxLoanAmount = Math.floor(appraisedValue * (input.maxLtvPercent / 100));

  return {
    netWeightGrams,
    appraisedValue,
    maxLoanAmount,
  };
}

/**
 * Calculates Pegadaian-style 15-day slab interest (Sewa Modal).
 * - Day 1..15  => 1 slab
 * - Day 16..30 => 2 slabs
 * - Day 106..120 => 8 slabs
 */
export function calculateAccruedInterest(input: InterestAccrualInput): InterestAccrualResult {
  const asOf = input.asOfDate ?? new Date();
  const msPerDay = 24 * 60 * 60 * 1000;

  // Normalize to start of UTC day for deterministic day counting
  const startUtc = Date.UTC(
    input.interestBaseDate.getUTCFullYear(),
    input.interestBaseDate.getUTCMonth(),
    input.interestBaseDate.getUTCDate()
  );
  const endUtc = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate());

  const diffDays = Math.floor((endUtc - startUtc) / msPerDay);
  const elapsedDays = Math.max(1, diffDays);
  const slabsUsed = Math.ceil(elapsedDays / SLAB_LENGTH_DAYS);

  const interestPerSlab = Math.ceil(
    input.outstandingPrincipal * (input.interestRatePer15Days / 100)
  );
  const accruedInterest = Math.ceil(
    input.outstandingPrincipal * (input.interestRatePer15Days / 100) * slabsUsed
  );

  return {
    elapsedDays,
    slabsUsed,
    interestPerSlab,
    accruedInterest,
    totalPayoff: Math.round(input.outstandingPrincipal) + accruedInterest,
  };
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Computes effective loan status based on maturity & grace period dates
 * for active/extended loans.
 */
export function evaluateEffectiveLoanStatus(
  currentStatus: string,
  maturityDate: Date,
  gracePeriodEndDate: Date,
  asOfDate: Date = new Date()
): string {
  if (currentStatus === 'LUNAS' || currentStatus === 'LELANG') {
    return currentStatus;
  }
  if (asOfDate > gracePeriodEndDate) {
    return 'SIAP_LELANG';
  }
  if (asOfDate > maturityDate) {
    return 'JATUH_TEMPO';
  }
  return currentStatus;
}

export function calculateLtvPercent(principalAmount: number, appraisedTotalValue: number): number {
  if (appraisedTotalValue <= 0) return 0;
  return Number(((principalAmount / appraisedTotalValue) * 100).toFixed(2));
}
