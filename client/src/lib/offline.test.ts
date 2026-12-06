import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { enqueuePendingExpense, readPendingExpenses, removePendingExpense } from './offline';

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

describe('offline expense outbox', () => {
  it('keeps queued records isolated by user and removes only acknowledged records', () => {
    const storage = new MemoryStorage();
    const firstUser = randomUUID();
    const secondUser = randomUUID();
    const id = randomUUID();
    const body = { date: '2026-06-01', amountPaise: '12500', category: 'Food', method: 'UPI', description: 'Lunch' };

    enqueuePendingExpense(firstUser, { id, body }, storage);
    expect(readPendingExpenses(firstUser, storage)).toEqual([{ id, body }]);
    expect(readPendingExpenses(secondUser, storage)).toEqual([]);

    removePendingExpense(firstUser, id, storage);
    expect(readPendingExpenses(firstUser, storage)).toEqual([]);
  });

  it('reports corrupt stored outbox data rather than silently discarding it', () => {
    const storage = new MemoryStorage();
    const userId = randomUUID();
    storage.setItem(`endorfin:outbox:v1:${userId}`, '{invalid');
    expect(() => readPendingExpenses(userId, storage)).toThrow('The offline outbox contains invalid JSON.');
  });
});
