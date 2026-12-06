import { describe, expect, it } from 'vitest';
import { paiseStringSchema, phase1BackupSchema, transactionRecordSchema } from '@endorfin/shared';

describe('shared schemas', () => {
  it('accepts safe PostgreSQL paise strings and rejects overflow', () => {
    expect(paiseStringSchema.safeParse('9007199254740991').success).toBe(true);
    expect(paiseStringSchema.safeParse('9223372036854775808').success).toBe(false);
    expect(paiseStringSchema.safeParse('1.5').success).toBe(false);
  });

  it('validates income and expense transaction variants', () => {
    expect(
      transactionRecordSchema.safeParse({
        kind: 'expense',
        date: '2026-01-15',
        amountPaise: '1250',
        category: 'Food',
        method: 'UPI',
        description: 'Lunch',
      }).success,
    ).toBe(true);
    expect(
      transactionRecordSchema.safeParse({
        kind: 'income',
        date: '2026-02-30',
        amountPaise: '1250',
        source: 'Salary',
      }).success,
    ).toBe(false);
  });

  it('validates a versioned Phase 1 backup envelope', () => {
    const emptyBackup = {
      version: 2,
      data: {
        loans: [],
        payments: [],
        expenses: [],
        incomes: [],
        budgets: [],
        goals: [],
        savingEntries: [],
        settings: { theme: 'dark', name: 'Demo' },
      },
    };
    expect(phase1BackupSchema.safeParse(emptyBackup).success).toBe(true);
    expect(phase1BackupSchema.safeParse({ version: 1, data: emptyBackup.data }).success).toBe(false);
  });
});
