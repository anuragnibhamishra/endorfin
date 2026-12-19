import { z } from 'zod';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, positivePaiseStringSchema } from '../schemas.js';
import { parseDate, type ImportDateFormat } from './date.js';
import { normalizeDescription } from './normalize.js';

export const importRowSchema = z
  .object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((value) => parseDate(value, 'yyyy-mm-dd' satisfies ImportDateFormat) !== null),
    type: z.enum(['income', 'expense']),
    amountPaise: positivePaiseStringSchema,
    description: z.string().transform(normalizeDescription).pipe(z.string().min(1).max(200)),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
    externalRef: z.string().transform(normalizeDescription).pipe(z.string().min(1).max(120)).optional(),
  })
  .strict()
  .superRefine((row, context) => {
    if (row.type === 'expense' && (!row.category || !row.paymentMethod)) {
      context.addIssue({ code: 'custom', message: 'Expense rows require a category and payment method.' });
    }
    if (row.type === 'income' && row.category) {
      context.addIssue({ code: 'custom', message: 'Income rows cannot have an expense category.' });
    }
  });

export const createImportRequestSchema = z
  .object({
    importId: z.string().uuid(),
    rows: z.array(importRowSchema).min(1).max(5_000),
  })
  .strict();

export const existingImportsQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((value) => value.from <= value.to);

export type ImportRow = z.infer<typeof importRowSchema>;
