import { describe, expect, it } from 'vitest';
import {
  accrueInterest,
  budgetState,
  computeLoanStats,
  netPosition,
  outstandingAt,
  repaymentBreakdown,
} from './finance';
import type { Loan, Payment } from '../types';

const loan: Loan = {
  id: 'loan-1',
  direction: 'lent',
  person: 'Alex',
  principal: 1_000_000,
  startDate: '2025-01-01',
  interestType: 'simple',
  rate: 1,
  ratePeriod: 'monthly',
};

function payment(id: string, date: string, kind: Payment['kind'], amount: number): Payment {
  return { id, loanId: loan.id, date, kind, amount };
}

describe('money domain calculations', () => {
  it('accrues simple and compound interest in integer paise', () => {
    expect(accrueInterest(100_000, 10, 2, 'simple')).toBe(20_000);
    expect(accrueInterest(100_000, 10, 2, 'compound')).toBe(21_000);
  });

  it('uses the reduced principal balance after a partial repayment at a month boundary', () => {
    const payments = [payment('p1', '2025-02-01', 'principal', 500_000)];
    expect(outstandingAt(loan, payments, '2025-02-01')).toBe(500_000);
    expect(computeLoanStats(loan, payments, '2025-03-01').interestAccrued).toBe(15_000);
  });

  it('keeps principal paid and interest paid separate when computing the balance', () => {
    const payments = [
      payment('p1', '2025-01-20', 'principal', 250_000),
      payment('p2', '2025-01-25', 'interest', 6_000),
    ];
    const stats = computeLoanStats(loan, payments, '2025-02-01');
    expect(repaymentBreakdown(payments)).toEqual({ principalPaid: 250_000, interestPaid: 6_000 });
    expect(stats.outstanding).toBe(750_000);
    expect(stats.interestAccrued).toBe(9_333);
    expect(stats.interestDue).toBe(3_333);
  });

  it('treats a calendar month boundary as a full month for accrual', () => {
    const endOfMonth = { ...loan, startDate: '2025-01-31' };
    expect(computeLoanStats(endOfMonth, [], '2025-02-28').interestAccrued).toBe(10_000);
  });

  it('does not make the balance negative after an overpayment', () => {
    const payments = [payment('p1', '2025-01-02', 'principal', 1_200_000)];
    expect(outstandingAt(loan, payments, '2025-01-03')).toBe(0);
    expect(computeLoanStats(loan, payments, '2025-01-03').outstanding).toBe(0);
  });

  it('returns no accrued interest for zero-interest loans', () => {
    const noInterest = { ...loan, interestType: 'none' as const, rate: 0 };
    expect(computeLoanStats(noInterest, [], '2025-03-01').interestAccrued).toBe(0);
  });

  it('classifies budget boundaries and calculates net position in paise', () => {
    expect(budgetState(799, 1_000)).toBe('on-track');
    expect(budgetState(800, 1_000)).toBe('near-limit');
    expect(budgetState(1_000, 1_000)).toBe('near-limit');
    expect(budgetState(1_001, 1_000)).toBe('over');
    expect(netPosition(50_000, 120_000, 30_000)).toBe(140_000);
  });
});
