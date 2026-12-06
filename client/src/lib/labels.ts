import type { TxnType } from '../types';
import type { Tone } from '../components/ui/Badge';

export const TXN_LABELS: Record<TxnType, string> = {
  expense: 'Expense',
  income: 'Income',
  lent: 'Money lent',
  borrowed: 'Money borrowed',
  principal_received: 'Principal received',
  interest_received: 'Interest received',
  principal_paid: 'Principal paid',
  interest_paid: 'Interest paid',
  savings_deposit: 'Savings deposit',
  savings_withdrawal: 'Savings withdrawal',
};

export const TXN_TONES: Record<TxnType, Tone> = {
  expense: 'neutral',
  income: 'green',
  lent: 'pink',
  borrowed: 'pink',
  principal_received: 'green',
  interest_received: 'green',
  principal_paid: 'amber',
  interest_paid: 'amber',
  savings_deposit: 'blue',
  savings_withdrawal: 'blue',
};

export const TXN_TYPES = Object.keys(TXN_LABELS) as TxnType[];
