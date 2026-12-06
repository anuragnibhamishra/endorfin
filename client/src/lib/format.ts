import { parseISO } from './dates';
import { paiseToRupees, roundPaise } from '../domain/money';

/** ₹ with Indian digit grouping (₹1,20,000). Decimals only appear when needed. */
export function formatINR(n: number): string {
  let v = paiseToRupees(roundPaise(n));
  if (Object.is(v, -0)) v = 0;
  const locale = typeof document !== 'undefined' && document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
    maximumFractionDigits: Number.isInteger(v) ? 0 : 2,
  }).format(v);
}

export const formatDate = (iso: string) =>
  parseISO(iso).toLocaleDateString(
    typeof document !== 'undefined' && document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN',
    { day: '2-digit', month: 'short', year: 'numeric' },
  );
