import { EXPENSE_CATEGORIES } from '../schemas.js';

export function normalizeDescription(value: string): string {
  return value
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

export function normalizeMerchant(value: string): string {
  return normalizeDescription(value)
    .replace(/^(?:UPI|NEFT|IMPS|RTGS|POS|ACH|NACH)[\s/:*-]*/i, '')
    .replace(/\b\d{6,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export type ImportCategory = (typeof EXPENSE_CATEGORIES)[number];

const CATEGORY_RULES: readonly [RegExp, ImportCategory][] = [
  [/\b(swiggy|zomato|blinkit|zepto|restaurant|grocery|groceries|cafe)\b/i, 'Food'],
  [/\b(uber|ola|rapido|irctc|metro|flight|railway|taxi)\b/i, 'Travel'],
  [/\b(amazon|flipkart|myntra|ajio)\b/i, 'Shopping'],
  [/\b(airtel|jio|electricity|broadband|internet|water bill)\b/i, 'Bills'],
  [/\b(udemy|coursera|tuition|school fee|education)\b/i, 'Education'],
  [/\b(pharmacy|apollo|1mg|hospital|clinic|medical)\b/i, 'Health'],
];

export function suggestCategory(
  description: string,
  history: readonly { description: string; category: ImportCategory }[] = [],
): ImportCategory | undefined {
  const merchant = normalizeMerchant(description);
  if (merchant) {
    const frequency = new Map<ImportCategory, number>();
    for (const item of history) {
      if (normalizeMerchant(item.description) === merchant) {
        frequency.set(item.category, (frequency.get(item.category) ?? 0) + 1);
      }
    }
    const frequent = [...frequency.entries()].sort(
      ([aCategory, aCount], [bCategory, bCount]) =>
        bCount - aCount || EXPENSE_CATEGORIES.indexOf(aCategory) - EXPENSE_CATEGORIES.indexOf(bCategory),
    )[0]?.[0];
    if (frequent) return frequent;
  }
  return CATEGORY_RULES.find(([pattern]) => pattern.test(description))?.[1];
}

export function buildDuplicateKey(
  row: { date: string; amountPaise: number | string; description: string; externalRef?: string },
  occurrence: number,
): string {
  const identity = row.externalRef?.trim()
    ? `ref:${row.externalRef.trim().toLowerCase()}`
    : `${row.date}|${row.amountPaise}|${normalizeMerchant(row.description)}`;
  return `${identity}|${occurrence}`;
}
