import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@endorfin/shared';
export { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@endorfin/shared';

export type ID = string;
export type Paise = number;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type Direction = 'lent' | 'borrowed';
export type InterestType = 'none' | 'simple';
/** The period the interest rate is quoted for, e.g. 2% per month or 12% per year. */
export type RatePeriod = 'monthly' | 'quarterly' | 'yearly';
export type PaymentKind = 'principal' | 'interest';

export interface Loan {
  id: ID;
  direction: Direction;
  /** Borrower (lent) or lender (borrowed). */
  person: string;
  principal: Paise;
  startDate: string;
  interestType: InterestType;
  rate: number;
  ratePeriod: RatePeriod;
  /** Date by which the principal should be settled. */
  dueDate?: string;
  /** Repayment terms / notes. */
  notes?: string;
}

/** A single repayment. Principal and interest are always separate records. */
export interface Payment {
  id: ID;
  loanId: ID;
  date: string;
  kind: PaymentKind;
  amount: Paise;
  note?: string;
}

export interface Expense {
  id: ID;
  date: string;
  amount: Paise;
  category: ExpenseCategory;
  method: PaymentMethod;
  description: string;
  importId?: string;
  importFingerprint?: string;
}

export interface Income {
  id: ID;
  date: string;
  amount: Paise;
  source: string;
  note?: string;
  importId?: string;
  importFingerprint?: string;
}

export interface Budget {
  id: ID;
  category: ExpenseCategory;
  /** Monthly spending limit. */
  limit: Paise;
}

export interface Goal {
  id: ID;
  name: string;
  target: Paise;
  deadline: string;
}

export interface SavingEntry {
  id: ID;
  goalId: ID;
  date: string;
  amount: Paise;
  type: 'contribution' | 'withdrawal';
  note?: string;
}

export interface Settings {
  theme: 'dark' | 'light';
  name: string;
}

export interface AppData {
  loans: Loan[];
  payments: Payment[];
  expenses: Expense[];
  incomes: Income[];
  budgets: Budget[];
  goals: Goal[];
  savingEntries: SavingEntry[];
  settings: Settings;
}

export type TxnType =
  | 'expense'
  | 'income'
  | 'lent'
  | 'borrowed'
  | 'principal_received'
  | 'interest_received'
  | 'principal_paid'
  | 'interest_paid'
  | 'savings_deposit'
  | 'savings_withdrawal';

/** A row in the unified transaction history, derived from the underlying records. */
export interface Txn {
  id: string;
  date: string;
  type: TxnType;
  category: string;
  title: string;
  detail: string;
  amount: Paise;
  direction: 'in' | 'out';
  source: { kind: 'expense' | 'income' | 'loan' | 'payment' | 'saving'; id: ID };
  importId?: string;
}
