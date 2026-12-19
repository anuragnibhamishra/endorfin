import { z } from 'zod';

export const EXPENSE_CATEGORIES = ['Food', 'Travel', 'Shopping', 'Bills', 'Education', 'Health', 'Others'] as const;
export const PAYMENT_METHODS = ['UPI', 'Cash', 'Card', 'Bank transfer'] as const;

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }, 'Choose a valid date.');

const idSchema = z.string().trim().min(1).max(100);
const storedMoney = z.number().int().safe().nonnegative();
const legacyMoney = z.number().finite().nonnegative();

function createAppDataSchema<T extends z.ZodTypeAny>(money: T) {
  return z.object({
    loans: z.array(
      z.object({
        id: idSchema,
        direction: z.enum(['lent', 'borrowed']),
        person: z.string().min(1),
        principal: money,
        startDate: dateSchema,
        interestType: z.enum(['none', 'simple']),
        rate: z.number().finite().nonnegative(),
        ratePeriod: z.enum(['monthly', 'quarterly', 'yearly']),
        dueDate: dateSchema.optional(),
        notes: z.string().max(300).optional(),
      }),
    ),
    payments: z.array(
      z.object({
        id: idSchema,
        loanId: idSchema,
        date: dateSchema,
        kind: z.enum(['principal', 'interest']),
        amount: money,
        note: z.string().max(120).optional(),
      }),
    ),
    expenses: z.array(
      z.object({
        id: idSchema,
        date: dateSchema,
        amount: money,
        category: z.enum(EXPENSE_CATEGORIES),
        method: z.enum(PAYMENT_METHODS),
        description: z.string().max(200),
        importId: z.string().uuid().optional(),
        importFingerprint: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
      }),
    ),
    incomes: z.array(
      z.object({
        id: idSchema,
        date: dateSchema,
        amount: money,
        source: z.string().min(1),
        note: z.string().max(120).optional(),
        importId: z.string().uuid().optional(),
        importFingerprint: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
      }),
    ),
    budgets: z.array(
      z.object({
        id: idSchema,
        category: z.enum(EXPENSE_CATEGORIES),
        limit: money,
      }),
    ),
    goals: z.array(
      z.object({
        id: idSchema,
        name: z.string().min(1),
        target: money,
        deadline: dateSchema,
      }),
    ),
    savingEntries: z.array(
      z.object({
        id: idSchema,
        goalId: idSchema,
        date: dateSchema,
        amount: money,
        type: z.enum(['contribution', 'withdrawal']),
        note: z.string().max(120).optional(),
      }),
    ),
    settings: z.object({
      theme: z.enum(['dark', 'light']),
      name: z.string().min(1).max(40),
    }),
  });
}

export const appDataSchema = createAppDataSchema(storedMoney);
export const legacyAppDataSchema = createAppDataSchema(legacyMoney);
export const phase1BackupSchema = z.object({
  version: z.literal(2),
  data: appDataSchema,
});

const maxPostgresBigint = 9223372036854775807n;
export const paiseStringSchema = z
  .string()
  .max(19, 'Amount is too large.')
  .regex(/^(0|[1-9]\d*)$/, 'Amount must be an unsigned integer paise string.')
  .refine(
    (value) => /^(0|[1-9]\d*)$/.test(value) && value.length <= 19 && BigInt(value) <= maxPostgresBigint,
    'Amount is too large.',
  );
export const positivePaiseStringSchema = paiseStringSchema.refine(
  (value) => /^(0|[1-9]\d*)$/.test(value) && value.length <= 19 && BigInt(value) > 0n,
  'Amount must be positive.',
);
export const apiAppDataSchema = createAppDataSchema(paiseStringSchema);

export const expenseRecordSchema = z
  .object({
    date: dateSchema,
    amountPaise: positivePaiseStringSchema,
    category: z.enum(EXPENSE_CATEGORIES),
    method: z.enum(PAYMENT_METHODS),
    description: z.string().max(200),
  })
  .strict();

export const incomeRecordSchema = z
  .object({
    date: dateSchema,
    amountPaise: positivePaiseStringSchema,
    source: z.string().trim().min(1).max(200),
    note: z.string().max(120).optional(),
  })
  .strict();

export const transactionRecordSchema = z.discriminatedUnion('kind', [
  expenseRecordSchema.extend({ kind: z.literal('expense') }),
  incomeRecordSchema.extend({ kind: z.literal('income') }),
]);

export const loanRecordSchema = z.object({
  direction: z.enum(['lent', 'borrowed']),
  person: z.string().trim().min(1).max(80),
  principalPaise: positivePaiseStringSchema,
  startDate: dateSchema,
  interestType: z.enum(['none', 'simple']),
  rate: z.number().finite().nonnegative(),
  ratePeriod: z.enum(['monthly', 'quarterly', 'yearly']),
  dueDate: dateSchema.optional(),
  notes: z.string().max(300).optional(),
});

export const repaymentRecordSchema = z.object({
  date: dateSchema,
  kind: z.enum(['principal', 'interest']),
  amountPaise: positivePaiseStringSchema,
  note: z.string().max(120).optional(),
});

export const budgetRecordSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  limitPaise: positivePaiseStringSchema,
});

export const savingsGoalRecordSchema = z.object({
  name: z.string().trim().min(1).max(60),
  targetPaise: positivePaiseStringSchema,
  deadline: dateSchema,
});

export const savingsEntryRecordSchema = z.object({
  date: dateSchema,
  amountPaise: positivePaiseStringSchema,
  type: z.enum(['contribution', 'withdrawal']),
  note: z.string().max(120).optional(),
});

export const userPreferencesSchema = z
  .object({
    displayName: z.string().trim().min(1).max(40).optional(),
    theme: z.enum(['dark', 'light']).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one preference is required.');

export const pageQuerySchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  type: z.string().max(40).optional(),
  category: z.string().trim().max(40).optional(),
  q: z.string().trim().max(100).optional(),
});

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
