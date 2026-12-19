import { parseAmountToPaise } from './amount.js';
import { parseDate, type ImportDateFormat } from './date.js';

export type CsvDelimiter = ',' | ';' | '\t' | '|';
export type CsvEncoding = 'utf-8' | 'windows-1252';

const DELIMITERS: CsvDelimiter[] = [',', ';', '\t', '|'];

function delimiterCounts(text: string, delimiter: CsvDelimiter): number[] {
  const counts: number[] = [];
  let count = 0;
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && text[index + 1] === '"' && quoted) {
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && char === delimiter) {
      count += 1;
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (count > 0) counts.push(count);
      count = 0;
      if (char === '\r' && text[index + 1] === '\n') index += 1;
    }
  }
  if (count > 0) counts.push(count);
  return counts;
}

export function detectDelimiter(text: string): CsvDelimiter {
  let best: CsvDelimiter = ',';
  let bestScore = 0;
  for (const delimiter of DELIMITERS) {
    const counts = delimiterCounts(text.slice(0, 32_768), delimiter);
    if (!counts.length) continue;
    const sorted = [...counts].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const consistency = counts.filter((count) => count === median).length / counts.length;
    const score = median * consistency;
    if (score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
}

const HEADER_TERMS: Record<string, RegExp> = {
  date: /\b(date|txn date|transaction date|value date)\b/i,
  description: /\b(description|narration|particulars|remarks|details)\b/i,
  amount: /\b(amount|transaction amount)\b/i,
  debit: /\b(debit|withdrawal|dr)\b/i,
  credit: /\b(credit|deposit|cr)\b/i,
};

export function detectHeaderRow(rows: readonly (readonly string[])[]): number {
  let bestIndex = 0;
  let bestScore = -1;
  for (let index = 0; index < Math.min(rows.length, 20); index += 1) {
    const cells = rows[index].map((cell) => cell.trim());
    const matched = new Set<string>();
    for (const cell of cells) {
      for (const [field, pattern] of Object.entries(HEADER_TERMS)) {
        if (pattern.test(cell)) matched.add(field);
      }
    }
    const amountMode = matched.has('amount') || (matched.has('debit') && matched.has('credit'));
    const score = Number(matched.has('date')) + Number(matched.has('description')) + Number(amountMode);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  }
  return bestIndex;
}

export function detectEncoding(bytes: Uint8Array): CsvEncoding {
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  for (let index = start; index < bytes.length;) {
    const first = bytes[index];
    if (first < 0x80) {
      index += 1;
      continue;
    }
    let length: number;
    let minimum: number;
    if (first >= 0xc2 && first <= 0xdf) {
      length = 2;
      minimum = 0x80;
    } else if (first >= 0xe0 && first <= 0xef) {
      length = 3;
      minimum = 0x800;
    } else if (first >= 0xf0 && first <= 0xf4) {
      length = 4;
      minimum = 0x10000;
    } else {
      return 'windows-1252';
    }
    if (index + length > bytes.length) return 'windows-1252';
    let codePoint = first & (0x7f >> length);
    for (let offset = 1; offset < length; offset += 1) {
      const next = bytes[index + offset];
      if ((next & 0xc0) !== 0x80) return 'windows-1252';
      codePoint = (codePoint << 6) | (next & 0x3f);
    }
    if (codePoint < minimum || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      return 'windows-1252';
    }
    index += length;
  }
  return 'utf-8';
}

export function stripBom(value: string): string {
  return value.charCodeAt(0) === 0xfeff ? value.slice(1) : value;
}

export function suggestColumnMapping(headers: readonly string[]): Record<string, number | undefined> {
  const normalized = headers.map((header) =>
    header
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim(),
  );
  const find = (...synonyms: string[]) =>
    normalized.findIndex((header) => synonyms.includes(header)) >= 0
      ? normalized.findIndex((header) => synonyms.includes(header))
      : undefined;
  return {
    date: find('date', 'txn date', 'transaction date', 'value date', 'posting date'),
    description: find('narration', 'description', 'particulars', 'remarks', 'details', 'transaction details'),
    amount: find('amount', 'transaction amount'),
    debit: find('debit', 'withdrawal', 'dr'),
    credit: find('credit', 'deposit', 'cr'),
    type: find('dr cr', 'type', 'transaction type'),
    reference: find('reference', 'reference number', 'ref no', 'utr', 'utr no', 'utr number', 'transaction id'),
    category: find('category'),
    paymentMethod: find('payment method', 'mode', 'channel'),
  };
}

export function sniffDateFormat(values: readonly string[]): ImportDateFormat | undefined {
  const formats: ImportDateFormat[] = [
    'dd/mm/yyyy',
    'dd-mm-yyyy',
    'dd/mm/yy',
    'dd MMM yyyy',
    'yyyy-mm-dd',
    'mm/dd/yyyy',
  ];
  return formats.find((format) => values.filter((value) => parseDate(value, format) !== null).length >= 2);
}

export function sniffColumnMapping(
  rows: readonly (readonly string[])[],
  headerRow: number,
): Record<string, number | undefined> {
  const headers = rows[headerRow] ?? [];
  const mapping = suggestColumnMapping(headers);
  const samples = rows.slice(headerRow + 1, headerRow + 7);
  const columnValues = headers.map((_, column) =>
    samples.map((row) => row[column] ?? '').filter((value) => value.trim()),
  );

  if (mapping.date === undefined) {
    mapping.date = columnValues.findIndex((values) => sniffDateFormat(values) !== undefined);
    if (mapping.date < 0) mapping.date = undefined;
  }
  if (mapping.description === undefined) {
    let bestIndex = -1;
    let bestScore = 0;
    for (let column = 0; column < columnValues.length; column += 1) {
      if (column === mapping.date || columnValues[column].length < 2) continue;
      const score = columnValues[column].filter(
        (value) => value.length > 2 && parseAmountToPaise(value) === null,
      ).length;
      if (score > bestScore) {
        bestIndex = column;
        bestScore = score;
      }
    }
    if (bestIndex >= 0) mapping.description = bestIndex;
  }
  if (mapping.amount === undefined && mapping.debit === undefined && mapping.credit === undefined) {
    const candidates = columnValues
      .map((values, index) => ({
        index,
        score: values.filter((value) => parseAmountToPaise(value) !== null).length,
      }))
      .filter(({ index, score }) => index !== mapping.date && index !== mapping.description && score >= 2)
      .sort((a, b) => b.score - a.score);
    if (candidates.length) mapping.amount = candidates[0].index;
  }
  return mapping;
}
