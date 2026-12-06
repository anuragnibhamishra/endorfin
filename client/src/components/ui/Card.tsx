import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLanguage } from '../../context/LanguageContext';

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, action }: { title: string; action?: ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3.5 dark:border-neutral-800 sm:px-5">
      <h2 className="min-w-0 break-words text-sm font-semibold">{t(title)}</h2>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'good' | 'bad';
}) {
  const { t } = useLanguage();
  return (
    <Card className="p-4">
      <p className="text-sm text-neutral-500 dark:text-neutral-400">{t(label)}</p>
      <p
        className={cn(
          'mt-1 min-w-0 break-words text-xl font-semibold tabular-nums tracking-tight sm:text-2xl',
          tone === 'good' && 'text-emerald-600 dark:text-emerald-400',
          tone === 'bad' && 'text-red-600 dark:text-red-400',
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-1 break-words text-xs text-neutral-500 dark:text-neutral-400">{t(sub)}</p>}
    </Card>
  );
}

export function ProgressBar({
  value,
  max,
  tone = 'pink',
  label,
}: {
  value: number;
  max: number;
  tone?: 'pink' | 'green' | 'amber' | 'red';
  label: string;
}) {
  const { t } = useLanguage();
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const fill = { pink: 'bg-pink-500', green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500' }[tone];
  return (
    <div
      role="progressbar"
      aria-label={t(label)}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"
    >
      <div className={cn('h-full rounded-full', fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-pink-50 p-3 text-pink-600 dark:bg-pink-500/10 dark:text-pink-400">
        <Icon size={20} />
      </div>
      <h3 className="text-sm font-semibold">{t(title)}</h3>
      <p className="mt-1 max-w-sm text-sm text-neutral-500 dark:text-neutral-400">{t(description)}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <div className="mb-6 flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight">{t(title)}</h1>
        {description && <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t(description)}</p>}
      </div>
      {actions && <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">{actions}</div>}
    </div>
  );
}
