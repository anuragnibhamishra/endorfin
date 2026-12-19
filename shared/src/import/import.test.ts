import { describe, expect, it } from 'vitest';
import { parseAmountToPaise } from './amount.js';
import {
  detectDelimiter,
  detectEncoding,
  detectHeaderRow,
  sniffColumnMapping,
  sniffDateFormat,
  stripBom,
  suggestColumnMapping,
} from './csv.js';
import { parseDate } from './date.js';
import { buildDuplicateKey, normalizeDescription, normalizeMerchant, suggestCategory } from './normalize.js';

describe('parseAmountToPaise', () => {
  it.each([
    ['0', 0],
    ['1', 100],
    ['1.2', 120],
    ['1.23', 123],
    ['₹1,234.56', 123456],
    ['Rs. 1,234.56', 123456],
    ['INR 1,234.56', 123456],
    ['1,23,456.78', 12345678],
    ['12,34,567.89', 123456789],
    ['(1,234.56)', -123456],
    ['-1,234.56', -123456],
    ['1,234.56-', -123456],
    ['1,234.56 Dr', -123456],
    ['1,234.56 Cr', 123456],
    ['  1 234.56  ', 123456],
    ['1234', 123400],
    ['0012.34', 1234],
    ['1.00', 100],
    ['0.01', 1],
    ['.50', 50],
    ['1.234', null],
    ['1.2.3', null],
    ['abc', null],
    ['', null],
    ['--1', null],
    ['1,23,456.78', 12345678],
    ['1.234,56', 123456],
    ['1,234', 123400],
    ['1,23', 123],
    ['1,23,456', 12345600],
    ['90071992547409.92', null],
  ])('%s parses without floating point', (input, expected) => {
    expect(parseAmountToPaise(input)).toBe(expected);
  });

  it('uses configured separators', () => {
    expect(parseAmountToPaise('1.234,56', { decimalSeparator: ',', thousandsSeparator: '.' })).toBe(123456);
    expect(parseAmountToPaise('1,234.56', { decimalSeparator: '.', thousandsSeparator: ',' })).toBe(123456);
  });
});

describe('parseDate', () => {
  it.each([
    ['31/12/2024', 'dd/mm/yyyy', '2024-12-31'],
    ['31-12-2024', 'dd-mm-yyyy', '2024-12-31'],
    ['31/12/24', 'dd/mm/yy', '2024-12-31'],
    ['01 Jan 2024', 'dd MMM yyyy', '2024-01-01'],
    ['2024-02-29', 'yyyy-mm-dd', '2024-02-29'],
    ['02/29/2024', 'mm/dd/yyyy', '2024-02-29'],
    ['31/02/2024', 'dd/mm/yyyy', null],
    ['29/02/2023', 'dd/mm/yyyy', null],
    ['29/02/2000', 'dd/mm/yyyy', '2000-02-29'],
    ['29/02/1900', 'dd/mm/yyyy', null],
    ['31 Apr 2024', 'dd MMM yyyy', null],
    ['01 Foo 2024', 'dd MMM yyyy', null],
    ['1/1/49', 'dd/mm/yy', '2049-01-01'],
    ['1/1/50', 'dd/mm/yy', '1950-01-01'],
    ['2024-13-01', 'yyyy-mm-dd', null],
    ['01/13/2024', 'dd/mm/yyyy', null],
    ['1/2/2024', 'dd/mm/yyyy', '2024-02-01'],
    ['2024-2-3', 'yyyy-mm-dd', '2024-02-03'],
  ])('%s with %s becomes %s', (input, format, expected) => {
    expect(parseDate(input, format as Parameters<typeof parseDate>[1])).toBe(expected);
  });
});

describe('CSV helpers', () => {
  it('detects delimiters, BOM, encoding and a header after preamble rows', () => {
    expect(detectDelimiter('Account,Summary\nDate,Description,Amount\n01/01/2024,Tea,20')).toBe(',');
    expect(detectDelimiter('Date;Narration;Debit\n01/01/2024;Tea;20')).toBe(';');
    expect(detectDelimiter('Date\tNarration\tCredit\n01/01/2024\tTea\t20')).toBe('\t');
    expect(detectDelimiter('Date|Narration|Amount\n01/01/2024|Tea|20')).toBe('|');
    expect(stripBom('\uFEFFDate,Amount')).toBe('Date,Amount');
    expect(detectEncoding(new Uint8Array([0xef, 0xbb, 0xbf, 0x44, 0x61]))).toBe('utf-8');
    expect(detectEncoding(new Uint8Array([0x44, 0x61, 0x74, 0x65, 0x20, 0x80]))).toBe('windows-1252');
    const rows = [
      ['Account information', '', ''],
      ['Generated on', '2024-01-01', ''],
      ['Date', 'Narration', 'Debit', 'Credit'],
      ['01/01/2024', 'Tea', '20', ''],
    ];
    expect(detectHeaderRow(rows)).toBe(2);
  });

  it('suggests mappings for separate debit/credit and signed amount exports', () => {
    expect(suggestColumnMapping(['Txn Date', 'Particulars', 'Withdrawal', 'Deposit', 'UTR No'])).toEqual({
      date: 0,
      description: 1,
      amount: undefined,
      debit: 2,
      credit: 3,
      type: undefined,
      reference: 4,
      category: undefined,
      paymentMethod: undefined,
    });
    expect(suggestColumnMapping(['Value Date', 'Narration', 'Amount', 'Dr/Cr'])).toMatchObject({
      date: 0,
      description: 1,
      amount: 2,
      type: 3,
    });
  });

  it('sniffs date and amount columns when bank headers are not recognizable', () => {
    const rows = [
      ['Column A', 'Column B', 'Column C'],
      ['15/03/2024', 'Synthetic cafe', '1,234.50'],
      ['16/03/2024', 'Synthetic shop', '2,000.00'],
    ];
    expect(sniffDateFormat(['15/03/2024', '16/03/2024'])).toBe('dd/mm/yyyy');
    expect(sniffColumnMapping(rows, 0)).toMatchObject({ date: 0, description: 1, amount: 2 });
  });
});

describe('normalization and categories', () => {
  it('cleans control characters and extracts a stable merchant key', () => {
    expect(normalizeDescription('  UPI\u0000  SWIGGY   123456789  ')).toBe('UPI SWIGGY 123456789');
    expect(normalizeMerchant('UPI/SWIGGY 123456789')).toBe('swiggy');
  });

  it('uses history first and then deterministic keyword rules', () => {
    expect(suggestCategory('Coffee shop', [{ description: 'Coffee shop', category: 'Food' }])).toBe('Food');
    expect(suggestCategory('UPI/Zomato 12345678')).toBe('Food');
    expect(suggestCategory('Uber trip')).toBe('Travel');
    expect(suggestCategory('Unknown merchant')).toBeUndefined();
  });

  it('includes occurrence in duplicate keys and prefers a reference when present', () => {
    const row = { date: '2024-01-01', amountPaise: 2000, description: 'Tea shop' };
    expect(buildDuplicateKey(row, 1)).toBe(buildDuplicateKey(row, 1));
    expect(buildDuplicateKey(row, 1)).not.toBe(buildDuplicateKey(row, 2));
    expect(buildDuplicateKey({ ...row, externalRef: 'UTR-42' }, 1)).toBe('ref:utr-42|1');
  });
});
