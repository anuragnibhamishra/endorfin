import { addDaysISO, addMonthsISO, monthsBetween, today } from './date.js';

export type LoanDirection = 'lent' | 'borrowed';

export interface FinanceLoan {
  id: string;
  direction: LoanDirection;
  person: string;
  principal: number;
  startDate: string;
  interestType: 'none' | 'simple';
  rate: number;
  ratePeriod: 'monthly' | 'quarterly' | 'yearly';
  dueDate?: string;
}

export interface FinancePayment {
  id: string;
  loanId: string;
  date: string;
  kind: 'principal' | 'interest';
  amount: number;
}

const TOL = 50;
const EPS = 0;
const roundPaise = (amount: number) => Math.round(amount);
const sum = (list: FinancePayment[]) => roundPaise(list.reduce((total, payment) => total + payment.amount, 0));

export type InterestMethod = 'simple' | 'compound';
export type LoanStatus = 'paid' | 'partial' | 'overdue' | 'pending';

export interface InterestPeriod {
  index: number;
  start: string;
  end: string;
  due: number;
  paid: number;
  status: LoanStatus;
}

export interface LoanStats {
  principal: number;
  principalRepaid: number;
  outstanding: number;
  interestAccrued: number;
  interestPaid: number;
  interestDue: number;
  interestAdvance: number;
  totalRepaid: number;
  monthsElapsed: number;
  monthsPaid: number;
  schedule: InterestPeriod[];
  status: LoanStatus;
}

export function accrueInterest(principal: number, ratePct: number, periods: number, method: InterestMethod): number {
  if (principal <= 0 || ratePct <= 0 || periods <= 0) return 0;
  const accrued =
    method === 'simple' ? principal * (ratePct / 100) * periods : principal * ((1 + ratePct / 100) ** periods - 1);
  return roundPaise(accrued);
}

export function repaymentBreakdown(payments: FinancePayment[]): { principalPaid: number; interestPaid: number } {
  return {
    principalPaid: sum(payments.filter((payment) => payment.kind === 'principal')),
    interestPaid: sum(payments.filter((payment) => payment.kind === 'interest')),
  };
}

export function monthlyRatePct(loan: FinanceLoan): number {
  if (loan.interestType === 'none' || !(loan.rate > 0)) return 0;
  if (loan.ratePeriod === 'monthly') return loan.rate;
  if (loan.ratePeriod === 'quarterly') return loan.rate / 3;
  return loan.rate / 12;
}

export function describeInterest(loan: FinanceLoan): string {
  if (loan.interestType === 'none' || !(loan.rate > 0)) return 'No interest';
  const per = loan.ratePeriod === 'monthly' ? 'month' : loan.ratePeriod === 'quarterly' ? 'quarter' : 'year';
  return `${loan.rate}% per ${per}, simple`;
}

export function outstandingAt(loan: FinanceLoan, payments: FinancePayment[], date: string): number {
  const repaid = payments
    .filter((payment) => payment.kind === 'principal' && payment.date <= date)
    .reduce((total, payment) => total + payment.amount, 0);
  return Math.max(0, roundPaise(loan.principal - repaid));
}

export function accruedBetween(loan: FinanceLoan, payments: FinancePayment[], from: string, to: string): number {
  const monthly = monthlyRatePct(loan);
  if (monthly <= 0 || to <= from) return 0;
  const cuts = Array.from(
    new Set(
      payments
        .filter((payment) => payment.kind === 'principal' && payment.date > from && payment.date < to)
        .map((payment) => payment.date),
    ),
  ).sort();
  let cursor = from;
  let total = 0;
  for (const end of [...cuts, to]) {
    total += outstandingAt(loan, payments, cursor) * (monthly / 100) * monthsBetween(cursor, end);
    cursor = end;
  }
  return roundPaise(total);
}

export function interestSchedule(
  loan: FinanceLoan,
  payments: FinancePayment[],
  asOf: string = today(),
): InterestPeriod[] {
  if (monthlyRatePct(loan) <= 0) return [];
  let pool = sum(payments.filter((payment) => payment.kind === 'interest'));
  const output: InterestPeriod[] = [];
  for (let index = 0; index < 600; index++) {
    const start = addMonthsISO(loan.startDate, index);
    if (start > asOf) break;
    if (index > 0 && outstandingAt(loan, payments, start) <= EPS) break;
    const end = addMonthsISO(loan.startDate, index + 1);
    const due = accruedBetween(loan, payments, start, end);
    const paid = roundPaise(Math.min(due, pool));
    pool = roundPaise(pool - paid);
    let status: LoanStatus;
    if (paid >= due - TOL) status = 'paid';
    else if (end < asOf) status = 'overdue';
    else if (paid > 0) status = 'partial';
    else status = 'pending';
    output.push({ index: index + 1, start, end, due, paid, status });
  }
  return output;
}

export function computeLoanStats(loan: FinanceLoan, payments: FinancePayment[], asOf: string = today()): LoanStats {
  const principalRepaid = sum(payments.filter((payment) => payment.kind === 'principal'));
  const interestPaid = sum(payments.filter((payment) => payment.kind === 'interest'));
  const outstanding = Math.max(0, roundPaise(loan.principal - principalRepaid));
  const interestAccrued = accruedBetween(loan, payments, loan.startDate, asOf);
  const interestDue = Math.max(0, roundPaise(interestAccrued - interestPaid));
  const interestAdvance = Math.max(0, roundPaise(interestPaid - interestAccrued));
  const schedule = interestSchedule(loan, payments, asOf);
  const elapsed = schedule.filter((period) => period.end <= asOf);
  const overdueInterest = schedule.some((period) => period.status === 'overdue');
  const pastDue = !!loan.dueDate && loan.dueDate < asOf && outstanding > EPS;

  let status: LoanStatus;
  if (outstanding <= EPS && interestDue <= TOL) status = 'paid';
  else if (overdueInterest || pastDue) status = 'overdue';
  else if (payments.length > 0) status = 'partial';
  else status = 'pending';

  return {
    principal: loan.principal,
    principalRepaid,
    outstanding,
    interestAccrued,
    interestPaid,
    interestDue,
    interestAdvance,
    totalRepaid: roundPaise(principalRepaid + interestPaid),
    monthsElapsed: elapsed.length,
    monthsPaid: elapsed.filter((period) => period.status === 'paid').length,
    schedule,
    status,
  };
}

export function computeAllStats(
  loans: FinanceLoan[],
  payments: FinancePayment[],
  asOf: string = today(),
): Map<string, LoanStats> {
  const byLoan = new Map<string, FinancePayment[]>();
  for (const payment of payments) {
    const list = byLoan.get(payment.loanId);
    if (list) list.push(payment);
    else byLoan.set(payment.loanId, [payment]);
  }
  const output = new Map<string, LoanStats>();
  for (const loan of loans) output.set(loan.id, computeLoanStats(loan, byLoan.get(loan.id) ?? [], asOf));
  return output;
}

export interface LoanTotals {
  count: number;
  principal: number;
  principalRepaid: number;
  outstanding: number;
  interestAccrued: number;
  interestPaid: number;
  interestDue: number;
  totalRepaid: number;
  open: number;
}

export function loanTotals(loans: FinanceLoan[], stats: Map<string, LoanStats>): LoanTotals {
  const totals: LoanTotals = {
    count: loans.length,
    principal: 0,
    principalRepaid: 0,
    outstanding: 0,
    interestAccrued: 0,
    interestPaid: 0,
    interestDue: 0,
    totalRepaid: 0,
    open: 0,
  };
  for (const loan of loans) {
    const statsForLoan = stats.get(loan.id);
    if (!statsForLoan) continue;
    totals.principal += statsForLoan.principal;
    totals.principalRepaid += statsForLoan.principalRepaid;
    totals.outstanding += statsForLoan.outstanding;
    totals.interestAccrued += statsForLoan.interestAccrued;
    totals.interestPaid += statsForLoan.interestPaid;
    totals.interestDue += statsForLoan.interestDue;
    totals.totalRepaid += statsForLoan.totalRepaid;
  }
  totals.principal = roundPaise(totals.principal);
  totals.principalRepaid = roundPaise(totals.principalRepaid);
  totals.outstanding = roundPaise(totals.outstanding);
  totals.interestAccrued = roundPaise(totals.interestAccrued);
  totals.interestPaid = roundPaise(totals.interestPaid);
  totals.interestDue = roundPaise(totals.interestDue);
  totals.totalRepaid = roundPaise(totals.totalRepaid);
  totals.open = roundPaise(totals.outstanding + totals.interestDue);
  return totals;
}

export interface FinanceReminder {
  key: string;
  loanId: string;
  person: string;
  direction: LoanDirection;
  kind: 'interest' | 'principal';
  date: string;
  amount: number;
  overdue: boolean;
}

export function buildReminders(
  loans: FinanceLoan[],
  stats: Map<string, LoanStats>,
  asOf: string = today(),
  horizonDays = 30,
): FinanceReminder[] {
  const limit = addDaysISO(asOf, horizonDays);
  const output: FinanceReminder[] = [];
  for (const loan of loans) {
    const statsForLoan = stats.get(loan.id);
    if (!statsForLoan || statsForLoan.status === 'paid') continue;
    const next = statsForLoan.schedule.find((period) => period.status !== 'paid');
    if (next && next.end <= limit) {
      output.push({
        key: `${loan.id}-i`,
        loanId: loan.id,
        person: loan.person,
        direction: loan.direction,
        kind: 'interest',
        date: next.end,
        amount: roundPaise(next.due - next.paid),
        overdue: next.end < asOf,
      });
    }
    if (loan.dueDate && statsForLoan.outstanding > EPS && loan.dueDate <= limit) {
      output.push({
        key: `${loan.id}-p`,
        loanId: loan.id,
        person: loan.person,
        direction: loan.direction,
        kind: 'principal',
        date: loan.dueDate,
        amount: statsForLoan.outstanding,
        overdue: loan.dueDate < asOf,
      });
    }
  }
  return output.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
}
