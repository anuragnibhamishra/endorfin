import { addDaysISO } from './date.js';
import { computeAllStats } from './finance.js';
import type { FinanceLoan, FinancePayment } from './finance.js';

export interface ReminderCandidate {
  loanId: string;
  type: 'principal' | 'interest';
  dueDate: string;
  leadDays: number;
  amountPaise: number;
}

export function buildReminderCandidates(
  loans: FinanceLoan[],
  payments: FinancePayment[],
  asOf: string,
  leadDays: number[],
): ReminderCandidate[] {
  const statsByLoan = computeAllStats(loans, payments, asOf);
  const candidates: ReminderCandidate[] = [];

  for (const loan of loans) {
    const stats = statsByLoan.get(loan.id);
    if (!stats || stats.status === 'paid') continue;

    const dueItems: { type: ReminderCandidate['type']; dueDate: string; amountPaise: number }[] = [];
    if (loan.dueDate && stats.outstanding > 0) {
      dueItems.push({ type: 'principal', dueDate: loan.dueDate, amountPaise: stats.outstanding });
    }
    for (const period of stats.schedule) {
      if (period.status === 'paid' || period.due <= period.paid) continue;
      dueItems.push({
        type: 'interest',
        dueDate: period.end,
        amountPaise: Math.max(0, period.due - period.paid),
      });
    }

    for (const item of dueItems) {
      for (const lead of leadDays) {
        if (addDaysISO(asOf, lead) === item.dueDate) {
          candidates.push({ loanId: loan.id, ...item, leadDays: lead });
        }
      }
    }
  }

  return candidates;
}
