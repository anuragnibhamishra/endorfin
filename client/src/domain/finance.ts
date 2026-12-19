import { describeInterest } from '@endorfin/shared/finance';
import type { AppData, Expense, SavingEntry, Txn } from '../types';
import { roundPaise } from './money';

export * from '@endorfin/shared/finance';

export function expenseTotal(expenses: Expense[], month: string): number {
  return roundPaise(
    expenses.filter((expense) => expense.date.startsWith(month)).reduce((total, expense) => total + expense.amount, 0),
  );
}

export function categoryTotals(expenses: Expense[], month: string): { category: string; total: number }[] {
  const map = new Map<string, number>();
  for (const expense of expenses) {
    if (expense.date.startsWith(month)) {
      map.set(expense.category, (map.get(expense.category) ?? 0) + expense.amount);
    }
  }
  return Array.from(map, ([category, total]) => ({ category, total: roundPaise(total) })).sort(
    (a, b) => b.total - a.total,
  );
}

export type BudgetState = 'on-track' | 'near-limit' | 'over';

export function budgetState(spent: number, limit: number): BudgetState {
  if (spent > limit) return 'over';
  if (limit > 0 && spent >= limit * 0.8) return 'near-limit';
  return 'on-track';
}

export function goalBalance(goalId: string, entries: SavingEntry[]): number {
  return roundPaise(
    entries
      .filter((entry) => entry.goalId === goalId)
      .reduce((total, entry) => total + (entry.type === 'contribution' ? entry.amount : -entry.amount), 0),
  );
}

export function totalSavings(entries: SavingEntry[]): number {
  return roundPaise(
    entries.reduce((total, entry) => total + (entry.type === 'contribution' ? entry.amount : -entry.amount), 0),
  );
}

export function netPosition(savings: number, receivables: number, payables: number): number {
  return roundPaise(savings + receivables - payables);
}

export function monthlyFlow(data: AppData, months: string[]): { month: string; income: number; expenses: number }[] {
  const directionByLoan = new Map(data.loans.map((loan) => [loan.id, loan.direction] as const));
  return months.map((month) => {
    let income = 0;
    let expenses = 0;
    for (const item of data.incomes) if (item.date.startsWith(month)) income += item.amount;
    for (const item of data.expenses) if (item.date.startsWith(month)) expenses += item.amount;
    for (const payment of data.payments) {
      if (payment.kind !== 'interest' || !payment.date.startsWith(month)) continue;
      const direction = directionByLoan.get(payment.loanId);
      if (direction === 'lent') income += payment.amount;
      else if (direction === 'borrowed') expenses += payment.amount;
    }
    return { month, income: roundPaise(income), expenses: roundPaise(expenses) };
  });
}

export function buildTransactions(data: AppData): Txn[] {
  const loans = new Map(data.loans.map((loan) => [loan.id, loan] as const));
  const goals = new Map(data.goals.map((goal) => [goal.id, goal] as const));
  const output: Txn[] = [];

  for (const expense of data.expenses) {
    output.push({
      id: `e-${expense.id}`,
      date: expense.date,
      type: 'expense',
      category: expense.category,
      title: expense.description || expense.category,
      detail: expense.method,
      amount: expense.amount,
      direction: 'out',
      source: { kind: 'expense', id: expense.id },
      ...(expense.importId ? { importId: expense.importId } : {}),
    });
  }
  for (const income of data.incomes) {
    output.push({
      id: `i-${income.id}`,
      date: income.date,
      type: 'income',
      category: 'Income',
      title: income.source,
      detail: income.note ?? '',
      amount: income.amount,
      direction: 'in',
      source: { kind: 'income', id: income.id },
      ...(income.importId ? { importId: income.importId } : {}),
    });
  }
  for (const loan of data.loans) {
    const lent = loan.direction === 'lent';
    output.push({
      id: `l-${loan.id}`,
      date: loan.startDate,
      type: lent ? 'lent' : 'borrowed',
      category: lent ? 'Lending' : 'Borrowing',
      title: lent ? `Lent to ${loan.person}` : `Borrowed from ${loan.person}`,
      detail: describeInterest(loan),
      amount: loan.principal,
      direction: lent ? 'out' : 'in',
      source: { kind: 'loan', id: loan.id },
    });
  }
  for (const payment of data.payments) {
    const loan = loans.get(payment.loanId);
    if (!loan) continue;
    const lent = loan.direction === 'lent';
    const principal = payment.kind === 'principal';
    output.push({
      id: `p-${payment.id}`,
      date: payment.date,
      type: lent
        ? principal
          ? 'principal_received'
          : 'interest_received'
        : principal
          ? 'principal_paid'
          : 'interest_paid',
      category: lent ? 'Lending' : 'Borrowing',
      title: `${principal ? 'Principal' : 'Interest'} ${lent ? 'received from' : 'paid to'} ${loan.person}`,
      detail: payment.note ?? '',
      amount: payment.amount,
      direction: lent ? 'in' : 'out',
      source: { kind: 'payment', id: payment.id },
    });
  }
  for (const entry of data.savingEntries) {
    const goal = goals.get(entry.goalId);
    if (!goal) continue;
    const deposit = entry.type === 'contribution';
    output.push({
      id: `s-${entry.id}`,
      date: entry.date,
      type: deposit ? 'savings_deposit' : 'savings_withdrawal',
      category: 'Savings',
      title: `${deposit ? 'Saved to' : 'Withdrawn from'} ${goal.name}`,
      detail: entry.note ?? '',
      amount: entry.amount,
      direction: deposit ? 'out' : 'in',
      source: { kind: 'saving', id: entry.id },
    });
  }
  return output.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}
