import {
  buildDuplicateKey,
  normalizeDescription,
  parseAmountToPaise,
  parseDate,
  suggestCategory,
} from '@endorfin/shared/import';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@endorfin/shared';
import type { ImportDateFormat, ImportRow } from '@endorfin/shared/import';
import type { AmountOptions, ImportCategory } from '@endorfin/shared/import';

export type AmountMode = 'signed' | 'debit-credit' | 'amount-type';
export type SignConvention = 'negative-expense' | 'positive-expense';
export type ReviewStatus = 'ready' | 'warning' | 'error' | 'already imported' | 'possible duplicate';

export interface ColumnMapping {
  date: number | null;
  description: number | null;
  amountMode: AmountMode;
  amount: number | null;
  debit: number | null;
  credit: number | null;
  transactionType: number | null;
  reference: number | null;
  category: number | null;
  paymentMethod: number | null;
}

export interface ImportFormatOptions extends AmountOptions {
  dateFormat: ImportDateFormat;
  signConvention: SignConvention;
  defaultCategory: ImportCategory;
  defaultPaymentMethod: (typeof PAYMENT_METHODS)[number];
}

export interface ExistingTransaction {
  date: string;
  amountPaise: string | number;
  type: 'income' | 'expense';
}

export interface ReviewRow {
  id: number;
  raw: string[];
  date: string;
  type: 'income' | 'expense';
  amountPaise: number | null;
  description: string;
  category: ImportCategory;
  paymentMethod: (typeof PAYMENT_METHODS)[number];
  externalRef?: string;
  fingerprint?: string;
  status: ReviewStatus;
  errors: string[];
  warnings: string[];
  categorySuggested: boolean;
  needsCategoryReview: boolean;
  selected: boolean;
}

const categoryByName = new Map(EXPENSE_CATEGORIES.map((category) => [category.toLowerCase(), category]));
const paymentByName = new Map(PAYMENT_METHODS.map((method) => [method.toLowerCase(), method]));

function cell(row: readonly string[], index: number | null): string {
  return index === null ? '' : (row[index] ?? '');
}

function parsePaymentMethod(value: string) {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes('bank') || normalized.includes('neft') || normalized.includes('imps')) {
    return 'Bank transfer' as const;
  }
  return paymentByName.get(normalized);
}

function parseTransactionType(value: string): 'income' | 'expense' | undefined {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (['dr', 'debit', 'withdrawal', 'expense'].includes(normalized)) return 'expense';
  if (['cr', 'credit', 'deposit', 'income'].includes(normalized)) return 'income';
  return undefined;
}

function dateDistanceInDays(first: string, second: string): number {
  return Math.abs(Date.parse(`${first}T00:00:00.000Z`) - Date.parse(`${second}T00:00:00.000Z`)) / 86_400_000;
}

function pickAmount(
  raw: readonly string[],
  mapping: ColumnMapping,
  options: ImportFormatOptions,
): { type?: 'income' | 'expense'; amountPaise: number | null } {
  const amountOptions = {
    decimalSeparator: options.decimalSeparator,
    thousandsSeparator: options.thousandsSeparator,
  };
  if (mapping.amountMode === 'debit-credit') {
    const debit = parseAmountToPaise(cell(raw, mapping.debit), amountOptions);
    const credit = parseAmountToPaise(cell(raw, mapping.credit), amountOptions);
    if (debit !== null && debit !== 0 && credit !== null && credit !== 0) return { amountPaise: null };
    if (debit !== null && debit !== 0) return { type: 'expense', amountPaise: Math.abs(debit) };
    if (credit !== null && credit !== 0) return { type: 'income', amountPaise: Math.abs(credit) };
    if (debit === null || credit === null) return { amountPaise: null };
    return { type: 'expense', amountPaise: 0 };
  }

  const amount = parseAmountToPaise(cell(raw, mapping.amount), amountOptions);
  if (amount === null) return { amountPaise: null };
  if (mapping.amountMode === 'amount-type') {
    return {
      type: parseTransactionType(cell(raw, mapping.transactionType)),
      amountPaise: Math.abs(amount),
    };
  }
  const expense = options.signConvention === 'negative-expense' ? amount < 0 : amount > 0;
  return { type: expense ? 'expense' : 'income', amountPaise: Math.abs(amount) };
}

function createBaseRows(
  rows: readonly (readonly string[])[],
  mapping: ColumnMapping,
  options: ImportFormatOptions,
  history: readonly { description: string; category: ImportCategory }[],
  today: string,
): ReviewRow[] {
  return rows.map((raw, id) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const dateText = cell(raw, mapping.date);
    const parsedDate = parseDate(dateText, options.dateFormat);
    const description = normalizeDescription(cell(raw, mapping.description));
    const amount = pickAmount(raw, mapping, options);
    const paymentMethod = parsePaymentMethod(cell(raw, mapping.paymentMethod)) ?? options.defaultPaymentMethod;
    const rawCategory = categoryByName.get(cell(raw, mapping.category).trim().toLowerCase());
    const suggestion = suggestCategory(description, history);
    const category = rawCategory ?? suggestion ?? options.defaultCategory;
    const needsCategoryReview = !rawCategory && !suggestion;
    if (!parsedDate) errors.push('Unparseable date');
    if (amount.amountPaise === null) errors.push('Unparseable amount');
    else if (amount.amountPaise === 0) errors.push('Zero amount');
    if (!description) errors.push('Empty description');
    if (!amount.type) errors.push('Unknown transaction type');
    if (parsedDate && parsedDate > today) warnings.push('Future date');
    if (amount.amountPaise !== null && amount.amountPaise >= 100_000_000) warnings.push('Unusually large amount');
    if (amount.type === 'expense' && needsCategoryReview) warnings.push('Missing category');

    return {
      id,
      raw: [...raw],
      date: parsedDate ?? dateText,
      type: amount.type ?? 'expense',
      amountPaise: amount.amountPaise,
      description,
      category,
      paymentMethod,
      ...(cell(raw, mapping.reference).trim()
        ? { externalRef: normalizeDescription(cell(raw, mapping.reference)).slice(0, 120) }
        : {}),
      status: errors.length ? 'error' : warnings.length ? 'warning' : 'ready',
      errors,
      warnings,
      categorySuggested: !rawCategory && !!suggestion,
      needsCategoryReview: amount.type === 'expense' && needsCategoryReview,
      selected: errors.length === 0,
    };
  });
}

export async function buildReviewRows(
  rows: readonly (readonly string[])[],
  mapping: ColumnMapping,
  options: ImportFormatOptions,
  history: readonly { description: string; category: ImportCategory }[],
  knownFingerprints: ReadonlySet<string>,
  existingTransactions: readonly ExistingTransaction[],
  today: string,
): Promise<ReviewRow[]> {
  const reviewRows = createBaseRows(rows, mapping, options, history, today);
  return refreshReviewStatuses(reviewRows, knownFingerprints, existingTransactions);
}

export async function refreshReviewStatuses(
  reviewRows: readonly ReviewRow[],
  knownFingerprints: ReadonlySet<string>,
  existingTransactions: readonly ExistingTransaction[],
): Promise<ReviewRow[]> {
  const occurrences = new Map<string, number>();
  const fingerprintEntries = await Promise.all(
    reviewRows.map(async (row) => {
      if (row.errors.length) return undefined;
      const base = buildDuplicateKey(
        {
          date: row.date,
          amountPaise: row.amountPaise!,
          description: row.description,
          ...(row.externalRef ? { externalRef: row.externalRef } : {}),
        },
        0,
      );
      const occurrence = (occurrences.get(base) ?? 0) + 1;
      occurrences.set(base, occurrence);
      const canonical = buildDuplicateKey(
        {
          date: row.date,
          amountPaise: row.amountPaise!,
          description: row.description,
          ...(row.externalRef ? { externalRef: row.externalRef } : {}),
        },
        occurrence,
      );
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
      const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      return { id: row.id, fingerprint };
    }),
  );
  const fingerprintById = new Map(
    fingerprintEntries
      .filter((entry): entry is { id: number; fingerprint: string } => !!entry)
      .map((entry) => [entry.id, entry.fingerprint]),
  );

  return reviewRows.map((row) => {
    const fingerprint = fingerprintById.get(row.id);
    const alreadyImported = !!fingerprint && knownFingerprints.has(fingerprint);
    const possibleDuplicate =
      !alreadyImported &&
      row.amountPaise !== null &&
      existingTransactions.some(
        (existing) =>
          existing.type === row.type &&
          Number(existing.amountPaise) === row.amountPaise &&
          dateDistanceInDays(existing.date, row.date) <= 1,
      );
    const status: ReviewStatus = row.errors.length
      ? 'error'
      : alreadyImported
        ? 'already imported'
        : possibleDuplicate
          ? 'possible duplicate'
          : row.warnings.length
            ? 'warning'
            : 'ready';
    const selected =
      status === 'already imported' || status === 'possible duplicate' || status === 'error'
        ? false
        : row.status === 'already imported' || row.status === 'possible duplicate' || row.status === 'error'
          ? true
          : row.selected;
    return {
      ...row,
      ...(fingerprint ? { fingerprint } : {}),
      status,
      selected,
    };
  });
}

export function toImportRow(row: ReviewRow): ImportRow {
  if (!row.amountPaise || row.amountPaise <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
    throw new Error('Only validated transaction rows can be imported.');
  }
  return {
    date: row.date,
    type: row.type,
    amountPaise: String(row.amountPaise),
    description: normalizeDescription(row.description),
    ...(row.type === 'expense' ? { category: row.category, paymentMethod: row.paymentMethod } : {}),
    ...(row.externalRef ? { externalRef: row.externalRef } : {}),
  };
}

export function displayCell(value: string): string {
  return value.replace(/\p{Cc}/gu, ' ').slice(0, 200);
}
