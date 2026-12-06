import { z } from 'zod';

const OUTBOX_PREFIX = 'endorfin:outbox:v1:';
export const OFFLINE_SYNCED_EVENT = 'endorfin:offline-synced';

const pendingExpenseSchema = z.object({
  id: z.string().uuid(),
  body: z.unknown(),
});

export type PendingExpense = z.infer<typeof pendingExpenseSchema>;

let activeOfflineUserId: string | null = null;

function getStorage(storage?: Storage): Storage {
  if (storage) return storage;
  if (typeof window === 'undefined') throw new Error('Offline storage is unavailable outside a browser.');
  return window.localStorage;
}

function outboxKey(userId: string) {
  return `${OUTBOX_PREFIX}${encodeURIComponent(userId)}`;
}

export function setActiveOfflineUser(userId: string | null) {
  activeOfflineUserId = userId;
}

export function getActiveOfflineUser() {
  return activeOfflineUserId;
}

export function readPendingExpenses(userId: string, storage?: Storage): PendingExpense[] {
  const raw = getStorage(storage).getItem(outboxKey(userId));
  if (raw === null) return [];
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw new Error('The offline outbox contains invalid JSON.');
  }
  return z.array(pendingExpenseSchema).parse(decoded);
}

export function enqueuePendingExpense(userId: string, expense: PendingExpense, storage?: Storage) {
  const validated = pendingExpenseSchema.parse(expense);
  const current = readPendingExpenses(userId, storage);
  if (current.some((item) => item.id === validated.id)) return;
  getStorage(storage).setItem(outboxKey(userId), JSON.stringify([...current, validated]));
}

export function removePendingExpense(userId: string, id: string, storage?: Storage) {
  const current = readPendingExpenses(userId, storage);
  const remaining = current.filter((item) => item.id !== id);
  if (remaining.length === current.length) return;
  const target = getStorage(storage);
  if (remaining.length) target.setItem(outboxKey(userId), JSON.stringify(remaining));
  else target.removeItem(outboxKey(userId));
}
