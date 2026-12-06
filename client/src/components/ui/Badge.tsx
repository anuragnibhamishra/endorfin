import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import type { LoanStatus } from '../../lib/finance';
import { useLanguage } from '../../context/LanguageContext';

export type Tone = 'neutral' | 'green' | 'amber' | 'red' | 'pink' | 'blue';

const tones: Record<Tone, string> = {
  neutral: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400',
  red: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400',
  pink: 'bg-pink-50 text-pink-700 dark:bg-pink-500/10 dark:text-pink-400',
  blue: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-400',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const { t } = useLanguage();
  return (
    <span
      className={cn('inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium', tones[tone])}
    >
      {typeof children === 'string' ? t(children) : children}
    </span>
  );
}

const STATUS: Record<LoanStatus, { tone: Tone; label: string }> = {
  paid: { tone: 'green', label: 'Paid' },
  partial: { tone: 'blue', label: 'Partially paid' },
  overdue: { tone: 'red', label: 'Overdue' },
  pending: { tone: 'amber', label: 'Pending' },
};

export function StatusBadge({ status }: { status: LoanStatus }) {
  const s = STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
