export const toISO = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function parseISO(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export const today = () => toISO(new Date());

export function isValidISO(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toISO(parseISO(value)) === value;
}

export function addMonths(date: Date, amount: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth() + amount, 1);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(date.getDate(), lastDay));
  return result;
}

export const addMonthsISO = (iso: string, amount: number) => toISO(addMonths(parseISO(iso), amount));

export function addDaysISO(iso: string, amount: number): string {
  const date = parseISO(iso);
  date.setDate(date.getDate() + amount);
  return toISO(date);
}

export const diffDays = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);

export function monthsBetween(from: string, to: string): number {
  if (to <= from) return 0;
  const start = parseISO(from);
  const end = parseISO(to);
  let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  let anchor = addMonths(start, months);
  if (anchor > end) {
    months -= 1;
    anchor = addMonths(start, months);
  }
  return months + diffDays(anchor, end) / 30;
}
