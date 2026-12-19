export type Separator = '.' | ',' | ' ' | 'none';

export interface AmountOptions {
  decimalSeparator?: '.' | ',';
  thousandsSeparator?: Separator;
}

function validGrouping(value: string, separator: string): boolean {
  const groups = value.split(separator);
  if (groups.length < 2 || groups.some((group) => !/^\d+$/.test(group))) return false;
  if (groups[0].length < 1 || groups[0].length > 3) return false;
  return groups.slice(1).every((group, index) => group.length === (index === groups.length - 2 ? 3 : 2));
}

function splitNumber(value: string, options: AmountOptions): { whole: string; fraction: string } | null {
  const decimal = options.decimalSeparator;
  const thousands = options.thousandsSeparator;
  let decimalChar = decimal;

  if (!decimalChar) {
    const lastDot = value.lastIndexOf('.');
    const lastComma = value.lastIndexOf(',');
    const lastIndex = Math.max(lastDot, lastComma);
    if (lastIndex >= 0) {
      const candidate = value[lastIndex];
      const suffix = value.slice(lastIndex + 1);
      if (candidate === '.' && lastDot === value.indexOf('.') && lastComma === -1 && suffix.length > 2) {
        return null;
      }
      if (suffix.length > 0 && suffix.length <= 2 && /^\d+$/.test(suffix)) {
        decimalChar = candidate as '.' | ',';
      }
    }
  }

  let whole = value;
  let fraction = '';
  if (decimalChar) {
    const parts = value.split(decimalChar);
    if (parts.length > 2 || (parts.length === 2 && !/^\d{1,2}$/.test(parts[1]))) return null;
    whole = parts[0];
    fraction = parts[1] ?? '';
    if (!whole) whole = '0';
  }

  const groupingChars =
    thousands === 'none'
      ? []
      : thousands
        ? [thousands === ' ' ? ' ' : thousands]
        : decimalChar
          ? [decimalChar === '.' ? ',' : '.']
          : [',', '.'];
  let grouping: string | undefined;
  for (const candidate of groupingChars) {
    if (whole.includes(candidate)) {
      if (grouping) return null;
      grouping = candidate;
    }
  }

  if (grouping) {
    if (!validGrouping(whole, grouping) && !/^\d{1,3}(?:,\d{3})+$/.test(whole)) return null;
    whole = whole.split(grouping).join('');
  }

  if (!/^\d+$/.test(whole) || (fraction && !/^\d{1,2}$/.test(fraction))) return null;
  return { whole, fraction };
}

export function parseAmountToPaise(input: string, options: AmountOptions = {}): number | null {
  let value = input.trim().replace(/[\u00a0\s]/g, '');
  if (!value) return null;

  let negative = false;
  if (/^\(.*\)$/.test(value)) {
    negative = true;
    value = value.slice(1, -1);
  }
  const suffix = value.match(/(DR|CR)$/i)?.[1]?.toUpperCase();
  if (suffix) {
    negative = suffix === 'DR';
    value = value.slice(0, -suffix.length);
  }
  if (value.startsWith('-')) {
    negative = true;
    value = value.slice(1);
  }
  if (value.endsWith('-')) {
    negative = true;
    value = value.slice(0, -1);
  }
  value = value.replace(/^(?:₹|INR|RS\.?)/i, '').replace(/(?:₹|INR|RS\.?)$/i, '');
  if (value.startsWith('+')) value = value.slice(1);
  if (!value || /[^\d.,]/.test(value)) return null;

  const parts = splitNumber(value, options);
  if (!parts) return null;
  const magnitude = BigInt(parts.whole) * 100n + BigInt((parts.fraction || '').padEnd(2, '0'));
  const signed = negative ? -magnitude : magnitude;
  const result = Number(signed);
  return Number.isSafeInteger(result) ? result : null;
}
