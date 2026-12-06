import { parseISO, toISO, today } from '@endorfin/shared/date';

export {
  addDaysISO,
  addMonths,
  addMonthsISO,
  diffDays,
  isValidISO,
  monthsBetween,
  parseISO,
  toISO,
  today,
} from '@endorfin/shared/date';

export const currentMonth = () => today().slice(0, 7);

/** 'YYYY-MM' keys for the last n months, oldest first, ending with the current month. */
export function lastNMonths(count: number): string[] {
  const now = new Date();
  const output: string[] = [];
  for (let index = count - 1; index >= 0; index--) {
    output.push(toISO(new Date(now.getFullYear(), now.getMonth() - index, 1)).slice(0, 7));
  }
  return output;
}

export const monthLabel = (key: string) =>
  parseISO(`${key}-01`).toLocaleDateString(
    typeof document !== 'undefined' && document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN',
    { month: 'long', year: 'numeric' },
  );

export const monthShort = (key: string) =>
  parseISO(`${key}-01`).toLocaleDateString(
    typeof document !== 'undefined' && document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN',
    { month: 'short' },
  );
