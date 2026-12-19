import { describe, expect, it } from 'vitest';
import { buildReviewRows, toImportRow } from './transform';
import type { ColumnMapping, ImportFormatOptions } from './transform';

const signedMapping: ColumnMapping = {
  date: 0,
  description: 1,
  amountMode: 'signed',
  amount: 2,
  debit: null,
  credit: null,
  transactionType: null,
  reference: 3,
  category: null,
  paymentMethod: null,
};
const defaults: ImportFormatOptions = {
  dateFormat: 'dd/mm/yyyy',
  decimalSeparator: '.',
  thousandsSeparator: ',',
  signConvention: 'negative-expense',
  defaultCategory: 'Others',
  defaultPaymentMethod: 'UPI',
};

describe('CSV import row normalization', () => {
  it('normalizes signed amounts, uses deterministic suggestions and emits paise strings', async () => {
    const rows = await buildReviewRows(
      [
        ['14/03/2026', 'UPI/SWIGGY 12345678', '-1,234.50', 'REF-1'],
        ['15/03/2026', 'Synthetic client payment', '25,000.00', 'REF-2'],
      ],
      signedMapping,
      defaults,
      [],
      new Set(),
      [],
      '2026-03-16',
    );

    expect(rows.map(({ type, amountPaise, category, status }) => ({ type, amountPaise, category, status }))).toEqual([
      { type: 'expense', amountPaise: 123450, category: 'Food', status: 'ready' },
      { type: 'income', amountPaise: 2500000, category: 'Others', status: 'ready' },
    ]);
    expect(toImportRow(rows[0])).toMatchObject({
      date: '2026-03-14',
      type: 'expense',
      amountPaise: '123450',
      description: 'UPI/SWIGGY 12345678',
      category: 'Food',
      paymentMethod: 'UPI',
      externalRef: 'REF-1',
    });
  });

  it('supports separate debit and credit columns and amount plus Dr/Cr classification', async () => {
    const debitCredit: ColumnMapping = {
      ...signedMapping,
      amountMode: 'debit-credit',
      amount: null,
      debit: 2,
      credit: 3,
    };
    const creditRows = await buildReviewRows(
      [['14/03/2026', 'Synthetic deposit', '', '500.00']],
      debitCredit,
      defaults,
      [],
      new Set(),
      [],
      '2026-03-16',
    );
    expect(creditRows[0]).toMatchObject({ type: 'income', amountPaise: 50000, status: 'ready' });

    const amountType: ColumnMapping = {
      ...signedMapping,
      amountMode: 'amount-type',
      transactionType: 4,
    };
    const drRows = await buildReviewRows(
      [['14/03/2026', 'Synthetic payment', '500.00', '', 'Dr']],
      amountType,
      defaults,
      [],
      new Set(),
      [],
      '2026-03-16',
    );
    expect(drRows[0]).toMatchObject({ type: 'expense', amountPaise: 50000 });
  });

  it('flags invalid rows, warnings, exact imports and possible duplicates', async () => {
    const rows = [
      ['31/02/2026', '', '-0.00', ''],
      ['20/03/2026', 'Unknown merchant', '-20.00', ''],
      ['14/03/2026', 'Synthetic cafe', '-25.00', ''],
    ];
    const possibleExisting = [{ date: '2026-03-13', amountPaise: '2500', type: 'expense' as const }];
    const initial = await buildReviewRows(rows, signedMapping, defaults, [], new Set(), possibleExisting, '2026-03-16');
    expect(initial[0].status).toBe('error');
    expect(initial[1]).toMatchObject({ status: 'warning', needsCategoryReview: true, selected: true });
    expect(initial[2].status).toBe('possible duplicate');

    const exact = await buildReviewRows(
      [rows[2]],
      signedMapping,
      defaults,
      [],
      new Set([initial[2].fingerprint!]),
      [],
      '2026-03-16',
    );
    expect(exact[0]).toMatchObject({ status: 'already imported', selected: false });
  });

  it('keeps duplicate occurrences distinct', async () => {
    const duplicateRows = [
      ['14/03/2026', 'Synthetic tea', '-20.00', ''],
      ['14/03/2026', 'Synthetic tea', '-20.00', ''],
    ];
    const normalized = await buildReviewRows(duplicateRows, signedMapping, defaults, [], new Set(), [], '2026-03-16');
    expect(normalized[0].fingerprint).not.toBe(normalized[1].fingerprint);
    expect(normalized.map((row) => row.selected)).toEqual([true, true]);
  });
});
