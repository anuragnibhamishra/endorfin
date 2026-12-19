import { z } from 'zod';
import type { ColumnMapping } from './transform';

const storageSchema = z.object({
  date: z.number().int().nonnegative().nullable(),
  description: z.number().int().nonnegative().nullable(),
  amountMode: z.enum(['signed', 'debit-credit', 'amount-type']),
  amount: z.number().int().nonnegative().nullable(),
  debit: z.number().int().nonnegative().nullable(),
  credit: z.number().int().nonnegative().nullable(),
  transactionType: z.number().int().nonnegative().nullable(),
  reference: z.number().int().nonnegative().nullable(),
  category: z.number().int().nonnegative().nullable(),
  paymentMethod: z.number().int().nonnegative().nullable(),
});

async function headerHash(headers: readonly string[]): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(headers)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function storageKey(userId: string, headers: readonly string[]): Promise<string> {
  return `endorfin:csv-mapping:v1:${userId}:${await headerHash(headers)}`;
}

export async function readSavedMapping(userId: string, headers: readonly string[]): Promise<ColumnMapping | null> {
  const key = await storageKey(userId, headers);
  const value = window.localStorage.getItem(key);
  if (value === null) return null;
  const parsed = storageSchema.safeParse(JSON.parse(value));
  if (!parsed.success) throw new Error('The saved CSV column mapping is invalid. You can map the columns again.');
  return parsed.data;
}

export async function writeSavedMapping(
  userId: string,
  headers: readonly string[],
  mapping: ColumnMapping,
): Promise<void> {
  const key = await storageKey(userId, headers);
  window.localStorage.setItem(key, JSON.stringify(storageSchema.parse(mapping)));
}
