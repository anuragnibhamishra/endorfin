import type { AppData, Expense, ExpenseCategory, Income, PaymentMethod, SavingEntry } from '../types';
import { addDaysISO, addMonthsISO, parseISO, toISO, today } from './dates';
import { uid } from './id';
import { migrateLegacyData } from '../schemas';

/** Sample data is generated relative to today so every screen looks populated on first launch. */
export function createSampleData(): AppData {
  const t = today();
  const now = parseISO(t);
  const ago = (days: number) => addDaysISO(t, -days);

  // ----- Loans -----
  const rohan = {
    id: uid(),
    direction: 'lent' as const,
    person: 'Rohan Mehta',
    principal: 50000,
    startDate: ago(125),
    interestType: 'simple' as const,
    rate: 2,
    ratePeriod: 'monthly' as const,
    dueDate: addMonthsISO(t, 2),
    notes: 'For stock purchase. Interest due monthly.',
  };
  const priya = {
    id: uid(),
    direction: 'lent' as const,
    person: 'Priya Nair',
    principal: 120000,
    startDate: ago(200),
    interestType: 'none' as const,
    rate: 0,
    ratePeriod: 'monthly' as const,
    dueDate: addMonthsISO(t, 3),
    notes: 'Family loan, no interest. Returning in parts.',
  };
  const amit = {
    id: uid(),
    direction: 'lent' as const,
    person: 'Amit Verma',
    principal: 25000,
    startDate: ago(75),
    interestType: 'simple' as const,
    rate: 1.5,
    ratePeriod: 'monthly' as const,
    notes: 'Short-term loan.',
  };
  const kavya = {
    id: uid(),
    direction: 'lent' as const,
    person: 'Kavya Iyer',
    principal: 15000,
    startDate: ago(150),
    interestType: 'none' as const,
    rate: 0,
    ratePeriod: 'monthly' as const,
  };
  const suresh = {
    id: uid(),
    direction: 'borrowed' as const,
    person: 'Suresh Uncle',
    principal: 200000,
    startDate: ago(160),
    interestType: 'simple' as const,
    rate: 12,
    ratePeriod: 'yearly' as const,
    dueDate: addMonthsISO(t, 7),
    notes: 'Pay interest monthly, principal after 12 months.',
  };
  const neha = {
    id: uid(),
    direction: 'borrowed' as const,
    person: 'Neha Kapoor',
    principal: 30000,
    startDate: ago(45),
    interestType: 'none' as const,
    rate: 0,
    ratePeriod: 'monthly' as const,
    dueDate: addDaysISO(t, 12),
    notes: 'Return within two months.',
  };
  const loans = [rohan, priya, amit, kavya, suresh, neha];

  const pay = (loanId: string, date: string, kind: 'principal' | 'interest', amount: number, note?: string) => ({
    id: uid(),
    loanId,
    date,
    kind,
    amount,
    note,
  });
  const payments = [
    pay(rohan.id, addMonthsISO(rohan.startDate, 1), 'interest', 1000),
    pay(rohan.id, addMonthsISO(rohan.startDate, 2), 'interest', 1000),
    pay(rohan.id, addMonthsISO(rohan.startDate, 2), 'principal', 10000, 'Part repayment'),
    pay(rohan.id, addMonthsISO(rohan.startDate, 3), 'interest', 800),
    pay(priya.id, ago(90), 'principal', 30000),
    pay(priya.id, ago(30), 'principal', 20000),
    pay(kavya.id, ago(60), 'principal', 15000, 'Settled in full'),
    pay(suresh.id, addMonthsISO(suresh.startDate, 1), 'interest', 2000),
    pay(suresh.id, addMonthsISO(suresh.startDate, 2), 'interest', 2000),
    pay(suresh.id, addMonthsISO(suresh.startDate, 3), 'interest', 2000),
    pay(suresh.id, addMonthsISO(suresh.startDate, 4), 'interest', 2000),
    pay(suresh.id, addMonthsISO(suresh.startDate, 5), 'interest', 2000),
    pay(neha.id, ago(20), 'principal', 10000),
  ];

  // ----- Expenses & income: a few entries per month for the last 6 months -----
  const dayIn = (back: number, day: number) => {
    const last = new Date(now.getFullYear(), now.getMonth() - back + 1, 0).getDate();
    const cap = back === 0 ? now.getDate() : last;
    return toISO(new Date(now.getFullYear(), now.getMonth() - back, Math.max(1, Math.min(day, cap, last))));
  };
  const template: [number, number, ExpenseCategory, PaymentMethod, string][] = [
    [2, 450, 'Food', 'UPI', 'Groceries'],
    [3, 1200, 'Bills', 'UPI', 'Electricity bill'],
    [4, 799, 'Bills', 'Card', 'Broadband'],
    [6, 320, 'Food', 'UPI', 'Dinner out'],
    [8, 1800, 'Travel', 'Card', 'Cab rides'],
    [10, 2499, 'Shopping', 'Card', 'Shoes'],
    [12, 650, 'Health', 'Cash', 'Pharmacy'],
    [14, 1500, 'Education', 'UPI', 'Online course'],
    [17, 540, 'Food', 'UPI', 'Lunch with friends'],
    [20, 899, 'Bills', 'UPI', 'Mobile recharge'],
    [23, 3200, 'Shopping', 'Card', 'Clothes'],
    [26, 700, 'Food', 'Cash', 'Groceries'],
  ];
  const factor = [1, 0.92, 1.1, 0.95, 1.05, 0.9];
  const expenses: Expense[] = [];
  for (let back = 0; back < 6; back++) {
    for (const [day, amount, category, method, description] of template) {
      expenses.push({
        id: uid(),
        date: dayIn(back, day),
        amount: Math.round(amount * factor[back]),
        category,
        method,
        description,
      });
    }
  }

  const incomes: Income[] = [];
  for (let back = 0; back < 6; back++) {
    incomes.push({ id: uid(), date: dayIn(back, 1), amount: 60000, source: 'Salary' });
  }
  incomes.push({ id: uid(), date: dayIn(2, 15), amount: 8000, source: 'Freelance project', note: 'Website work' });

  // ----- Budgets -----
  const budgets = (
    [
      ['Food', 8000],
      ['Travel', 4000],
      ['Shopping', 5000],
      ['Bills', 6000],
      ['Education', 3000],
      ['Health', 800],
    ] as [ExpenseCategory, number][]
  ).map(([category, limit]) => ({ id: uid(), category, limit }));

  // ----- Savings -----
  const emergency = { id: uid(), name: 'Emergency fund', target: 100000, deadline: addMonthsISO(t, 10) };
  const laptop = { id: uid(), name: 'New laptop', target: 80000, deadline: addMonthsISO(t, 5) };
  const trip = { id: uid(), name: 'Goa trip', target: 30000, deadline: addMonthsISO(t, 3) };
  const goals = [emergency, laptop, trip];
  const entry = (
    goalId: string,
    date: string,
    amount: number,
    type: SavingEntry['type'],
    note?: string,
  ): SavingEntry => ({ id: uid(), goalId, date, amount, type, note });
  const savingEntries = [
    entry(emergency.id, addMonthsISO(t, -4), 10000, 'contribution'),
    entry(emergency.id, addMonthsISO(t, -3), 10000, 'contribution'),
    entry(emergency.id, addMonthsISO(t, -2), 10000, 'contribution'),
    entry(emergency.id, addMonthsISO(t, -1), 10000, 'contribution'),
    entry(emergency.id, ago(12), 5000, 'withdrawal', 'Medical bill'),
    entry(laptop.id, addMonthsISO(t, -2), 15000, 'contribution'),
    entry(laptop.id, addMonthsISO(t, -1), 15000, 'contribution'),
    entry(laptop.id, ago(8), 10000, 'contribution'),
    entry(trip.id, addMonthsISO(t, -1), 8000, 'contribution'),
    entry(trip.id, ago(5), 4000, 'contribution'),
  ];

  return migrateLegacyData({
    loans,
    payments,
    expenses,
    incomes,
    budgets,
    goals,
    savingEntries,
    settings: { theme: 'dark', name: 'Guest' },
  });
}
