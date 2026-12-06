import { describe, expect, it } from 'vitest';
import { expenseFormSchema, appDataSchema, parseBackup } from './schemas';
import { emptyData } from './lib/storage';

describe('Zod form and backup schemas', () => {
  it('converts an entered decimal rupee amount into exact integer paise', () => {
    const parsed = expenseFormSchema.safeParse({
      amount: '123.45',
      date: '2025-01-31',
      category: 'Food',
      method: 'UPI',
      description: 'Lunch',
    });
    expect(parsed.success && parsed.data.amount).toBe(12_345);
  });

  it('rejects fractional paise and invalid dates in stored data', () => {
    const data = emptyData();
    data.incomes.push({ id: 'income-1', date: '2025-02-29', amount: 12.5, source: 'Salary' });
    expect(appDataSchema.safeParse(data).success).toBe(false);
  });

  it('validates versioned JSON backups before accepting them', () => {
    const data = emptyData();
    expect(parseBackup({ version: 2, data })).toEqual(data);
    expect(() => parseBackup({ version: 2, data: { incomes: [{ amount: 1.5 }] } })).toThrow();
  });
});
