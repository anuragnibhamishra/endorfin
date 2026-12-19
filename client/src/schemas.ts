import { z } from 'zod';
import type { ZodError } from 'zod';
import { appDataSchema, legacyAppDataSchema } from '@endorfin/shared';
export { appDataSchema, legacyAppDataSchema } from '@endorfin/shared';
import { isValidISO } from './lib/dates';
import { rupeesToPaise } from './domain/money';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from './types';
import type { AppData, Paise } from './types';

const dateSchema = z.string().refine(isValidISO, 'Choose a valid date.');
const interestTypeSchema = z.enum(['none', 'simple']);
const ratePeriodSchema = z.enum(['monthly', 'quarterly', 'yearly']);
const paymentKindSchema = z.enum(['principal', 'interest']);
const expenseCategorySchema = z.enum(EXPENSE_CATEGORIES);
const paymentMethodSchema = z.enum(PAYMENT_METHODS);

const rupeeAmount = z
  .string()
  .trim()
  .min(1, 'Enter an amount greater than 0.')
  .regex(/^\d+(?:\.\d{1,2})?$/, 'Enter an amount with no more than 2 decimal places.')
  .transform((value) => rupeesToPaise(value))
  .refine((value) => Number.isSafeInteger(value) && value > 0, 'Enter an amount greater than 0.');
const optionalRate = z
  .string()
  .trim()
  .regex(/^(?:\d+(?:\.\d{1,2})?)?$/, 'Enter a valid rate.')
  .transform((value) => (value === '' ? 0 : Number(value)));
const text = (max: number, label: string) =>
  z.string().trim().min(1, `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`);

export const loanFormSchema = z.object({
  person: text(80, 'Enter a name'),
  principal: rupeeAmount,
  startDate: dateSchema,
  interestType: interestTypeSchema,
  rate: optionalRate,
  ratePeriod: ratePeriodSchema,
  dueDate: z.union([z.literal(''), dateSchema]),
  notes: z.string().max(300),
});

export const paymentFormSchema = z.object({
  amount: rupeeAmount,
  date: dateSchema,
  note: z.string().max(120),
  kind: paymentKindSchema,
});

export const expenseFormSchema = z.object({
  amount: rupeeAmount,
  date: dateSchema,
  category: expenseCategorySchema,
  method: paymentMethodSchema,
  description: z.string().max(200),
});

export const incomeFormSchema = z.object({
  source: text(200, 'Enter an income source'),
  amount: rupeeAmount,
  date: dateSchema,
  note: z.string().max(120),
});

export const budgetFormSchema = z.object({
  category: expenseCategorySchema,
  limit: rupeeAmount,
});

export const goalFormSchema = z.object({
  name: text(60, 'Enter a goal name'),
  target: rupeeAmount,
  deadline: dateSchema,
});

export const savingEntryFormSchema = z.object({
  amount: rupeeAmount,
  date: dateSchema,
  note: z.string().max(120),
  type: z.enum(['contribution', 'withdrawal']),
});

export const settingsFormSchema = z.object({ name: text(40, 'Enter a name') });
export const loginFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(320),
  password: z.string().min(1, 'Enter your password.').max(128),
});
export const registerFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(320),
  password: z
    .string()
    .min(12, 'Use at least 12 characters.')
    .max(128, 'Password must be 128 characters or fewer.')
    .regex(/[a-z]/i, 'Include at least one letter.')
    .regex(/\d/, 'Include at least one number.'),
  displayName: text(40, 'Enter a display name'),
});

export type ParsedAppData = z.infer<typeof appDataSchema>;

export function zodFieldErrors(error: ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export function migrateLegacyData(raw: unknown): AppData {
  const legacy = legacyAppDataSchema.parse(raw);
  const toPaise = (amount: number): Paise => rupeesToPaise(amount);
  const migrated: AppData = {
    ...legacy,
    loans: legacy.loans.map((loan) => ({ ...loan, principal: toPaise(loan.principal) })),
    payments: legacy.payments.map((payment) => ({ ...payment, amount: toPaise(payment.amount) })),
    expenses: legacy.expenses.map((expense) => ({ ...expense, amount: toPaise(expense.amount) })),
    incomes: legacy.incomes.map((income) => ({ ...income, amount: toPaise(income.amount) })),
    budgets: legacy.budgets.map((budget) => ({ ...budget, limit: toPaise(budget.limit) })),
    goals: legacy.goals.map((goal) => ({ ...goal, target: toPaise(goal.target) })),
    savingEntries: legacy.savingEntries.map((entry) => ({ ...entry, amount: toPaise(entry.amount) })),
  };
  return appDataSchema.parse(migrated);
}

export function parseBackup(raw: unknown): AppData {
  if (typeof raw === 'object' && raw !== null && 'version' in raw && 'data' in raw) {
    const envelope = z.object({ version: z.literal(2), data: appDataSchema }).parse(raw);
    return envelope.data;
  }
  return migrateLegacyData(raw);
}
