import { describe, expect, it } from 'vitest';
import { buildReminderCandidates } from '@endorfin/shared/reminder-candidates';
import type { FinanceLoan } from '@endorfin/shared/finance';
import { dateInTimeZone, isValidTimeZone } from '@endorfin/shared/timezone';

const principalLoan: FinanceLoan = {
  id: 'loan-principal',
  direction: 'lent',
  person: 'Alex',
  principal: 100_000,
  startDate: '2025-01-01',
  interestType: 'none',
  rate: 0,
  ratePeriod: 'monthly',
  dueDate: '2025-03-08',
};

describe('reminder candidates', () => {
  it('creates principal reminders only on selected lead days', () => {
    expect(buildReminderCandidates([principalLoan], [], '2025-03-05', [0, 3])).toEqual([
      {
        loanId: principalLoan.id,
        type: 'principal',
        dueDate: '2025-03-08',
        leadDays: 3,
        amountPaise: 100_000,
      },
    ]);
    expect(buildReminderCandidates([principalLoan], [], '2025-03-08', [0, 3])[0]?.leadDays).toBe(0);
  });

  it('uses the existing interest schedule for monthly interest reminders', () => {
    const loan: FinanceLoan = {
      ...principalLoan,
      id: 'loan-interest',
      interestType: 'simple',
      rate: 1,
      dueDate: undefined,
      startDate: '2025-02-01',
    };

    expect(buildReminderCandidates([loan], [], '2025-02-26', [3])).toEqual([
      {
        loanId: loan.id,
        type: 'interest',
        dueDate: '2025-03-01',
        leadDays: 3,
        amountPaise: 1_000,
      },
    ]);
  });

  it('computes calendar dates in the user timezone across a DST boundary', () => {
    expect(dateInTimeZone('America/Los_Angeles', new Date('2026-03-08T07:30:00.000Z'))).toBe('2026-03-07');
    expect(dateInTimeZone('America/Los_Angeles', new Date('2026-03-08T08:30:00.000Z'))).toBe('2026-03-08');
    expect(dateInTimeZone('Asia/Kolkata', new Date('2026-03-08T18:45:00.000Z'))).toBe('2026-03-09');
  });

  it('rejects invalid IANA timezone identifiers', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('Not/A-Timezone')).toBe(false);
  });
});
