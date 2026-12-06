import { describe, expect, it } from 'vitest';
import { readData, STORAGE_KEY } from './storage';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length() {
    return this.values.size;
  }
  clear() {
    this.values.clear();
  }
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.values.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

describe('LocalStorage data migration', () => {
  it('migrates existing rupee values once and keeps them as paise on subsequent reads', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        loans: [],
        payments: [],
        expenses: [],
        incomes: [{ id: 'income-1', date: '2025-01-01', amount: 125.75, source: 'Salary' }],
        budgets: [],
        goals: [],
        savingEntries: [],
        settings: { theme: 'dark', name: 'Guest' },
      }),
    );

    expect(readData(storage).incomes[0]?.amount).toBe(12_575);
    expect(readData(storage).incomes[0]?.amount).toBe(12_575);
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').version).toBe(2);
  });

  it('rejects malformed stored data instead of silently replacing it', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{bad json');
    expect(() => readData(storage)).toThrow('not valid JSON');
  });
});
