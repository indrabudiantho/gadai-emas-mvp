import { describe, it, expect } from 'vitest';
import {
  calculateItemAppraisal,
  calculateAccruedInterest,
  evaluateEffectiveLoanStatus,
  calculateLtvPercent,
  addDays,
} from './loanCalculator';

describe('loanCalculator - Appraisal & LTV', () => {
  it('calculates net weight, appraised value, and max loan accurately for 22K gold with stone deduction', () => {
    const result = calculateItemAppraisal({
      grossWeightGrams: 10.5,
      stoneDeductionGrams: 0.5,
      goldRatePerGram: 1510000,
      maxLtvPercent: 82,
    });

    expect(result.netWeightGrams).toBe(10);
    expect(result.appraisedValue).toBe(15100000);
    expect(result.maxLoanAmount).toBe(12382000);
  });

  it('rejects stone deduction equal to or exceeding gross weight', () => {
    expect(() =>
      calculateItemAppraisal({
        grossWeightGrams: 5,
        stoneDeductionGrams: 5,
        goldRatePerGram: 1500000,
        maxLtvPercent: 80,
      })
    ).toThrow(/Potongan batu/);
  });

  it('calculates LTV percentage rounded to 2 decimals', () => {
    expect(calculateLtvPercent(12000000, 16500000)).toBe(72.73);
  });
});

describe('loanCalculator - 15-Day Slab Sewa Modal', () => {
  const baseDate = new Date('2026-01-01T00:00:00Z');

  it('charges 1 slab on day 0 / day 1', () => {
    const res = calculateAccruedInterest({
      outstandingPrincipal: 10000000,
      interestRatePer15Days: 1.2,
      interestBaseDate: baseDate,
      asOfDate: new Date('2026-01-01T12:00:00Z'),
    });

    expect(res.elapsedDays).toBe(1);
    expect(res.slabsUsed).toBe(1);
    expect(res.accruedInterest).toBe(120000);
    expect(res.totalPayoff).toBe(10120000);
  });

  it('charges 1 slab on exact day 15', () => {
    const res = calculateAccruedInterest({
      outstandingPrincipal: 10000000,
      interestRatePer15Days: 1.2,
      interestBaseDate: baseDate,
      asOfDate: addDays(baseDate, 15),
    });

    expect(res.elapsedDays).toBe(15);
    expect(res.slabsUsed).toBe(1);
    expect(res.accruedInterest).toBe(120000);
  });

  it('charges 2 slabs starting on day 16', () => {
    const res = calculateAccruedInterest({
      outstandingPrincipal: 10000000,
      interestRatePer15Days: 1.2,
      interestBaseDate: baseDate,
      asOfDate: addDays(baseDate, 16),
    });

    expect(res.elapsedDays).toBe(16);
    expect(res.slabsUsed).toBe(2);
    expect(res.accruedInterest).toBe(240000);
    expect(res.totalPayoff).toBe(10240000);
  });

  it('charges 8 slabs at full 120-day tenor', () => {
    const res = calculateAccruedInterest({
      outstandingPrincipal: 10000000,
      interestRatePer15Days: 1.2,
      interestBaseDate: baseDate,
      asOfDate: addDays(baseDate, 120),
    });

    expect(res.elapsedDays).toBe(120);
    expect(res.slabsUsed).toBe(8);
    expect(res.accruedInterest).toBe(960000);
  });
});

describe('loanCalculator - Status Lifecycle Evaluation', () => {
  const maturity = new Date('2026-05-01T00:00:00Z');
  const graceEnd = new Date('2026-05-16T00:00:00Z');

  it('keeps AKTIF before maturity date', () => {
    expect(
      evaluateEffectiveLoanStatus('AKTIF', maturity, graceEnd, new Date('2026-04-30T00:00:00Z'))
    ).toBe('AKTIF');
  });

  it('marks JATUH_TEMPO between maturity and grace period end', () => {
    expect(
      evaluateEffectiveLoanStatus('AKTIF', maturity, graceEnd, new Date('2026-05-05T00:00:00Z'))
    ).toBe('JATUH_TEMPO');
  });

  it('marks SIAP_LELANG after grace period end', () => {
    expect(
      evaluateEffectiveLoanStatus('AKTIF', maturity, graceEnd, new Date('2026-05-17T00:00:00Z'))
    ).toBe('SIAP_LELANG');
  });

  it('never overrides LUNAS or LELANG terminal states', () => {
    expect(
      evaluateEffectiveLoanStatus('LUNAS', maturity, graceEnd, new Date('2026-06-01T00:00:00Z'))
    ).toBe('LUNAS');
    expect(
      evaluateEffectiveLoanStatus('LELANG', maturity, graceEnd, new Date('2026-06-01T00:00:00Z'))
    ).toBe('LELANG');
  });
});
