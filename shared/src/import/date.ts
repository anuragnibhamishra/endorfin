export type ImportDateFormat = 'dd/mm/yyyy' | 'dd-mm-yyyy' | 'dd/mm/yy' | 'dd MMM yyyy' | 'yyyy-mm-dd' | 'mm/dd/yyyy';

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function validCalendarDate(year: number, month: number, day: number): string | null {
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function expandYear(value: string): number {
  const year = Number(value);
  if (value.length === 4) return year;
  return year <= 49 ? 2000 + year : 1900 + year;
}

export function parseDate(input: string, format: ImportDateFormat): string | null {
  const value = input.trim();
  let match: RegExpMatchArray | null;
  let year: number;
  let month: number;
  let day: number;

  switch (format) {
    case 'dd/mm/yyyy':
    case 'mm/dd/yyyy':
    case 'dd/mm/yy':
    case 'dd-mm-yyyy': {
      const separator = format === 'dd-mm-yyyy' ? '-' : '/';
      const yearDigits = format === 'dd/mm/yy' ? 2 : 4;
      match = value.match(new RegExp(`^(\\d{1,2})\\${separator}(\\d{1,2})\\${separator}(\\d{${yearDigits}})$`));
      if (!match) return null;
      day = Number(match[1]);
      month = Number(match[2]);
      if (format === 'mm/dd/yyyy') [day, month] = [month, day];
      year = expandYear(match[3]);
      break;
    }
    case 'yyyy-mm-dd':
      match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      if (!match) return null;
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);
      break;
    case 'dd MMM yyyy': {
      match = value.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
      if (!match) return null;
      day = Number(match[1]);
      month = MONTHS[match[2].toLowerCase()];
      year = Number(match[3]);
      if (!month) return null;
      break;
    }
  }
  return validCalendarDate(year, month, day);
}
