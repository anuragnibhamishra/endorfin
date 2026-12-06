import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { useLanguage } from '../../context/LanguageContext';

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
    </div>
  );
}

export function MobileRowCard({
  primary,
  amount,
  badge,
  secondary,
  actions,
}: {
  primary: ReactNode;
  amount: ReactNode;
  badge?: ReactNode;
  secondary?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-md border border-neutral-200 p-3 dark:border-neutral-800">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{primary}</div>
          {badge && <div className="mt-1">{badge}</div>}
          {secondary && (
            <div className="mt-1 break-words text-xs text-neutral-500 dark:text-neutral-400">{secondary}</div>
          )}
        </div>
        <div className="max-w-[48%] shrink-0 break-words text-right text-sm font-semibold tabular-nums">{amount}</div>
      </div>
      {actions && (
        <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-neutral-100 pt-2 dark:border-neutral-800">
          {actions}
        </div>
      )}
    </div>
  );
}

export function Th({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  const { t } = useLanguage();
  return (
    <th
      scope="col"
      className={cn(
        'whitespace-nowrap border-b border-neutral-200 px-4 py-2.5 text-xs font-medium text-neutral-500 dark:border-neutral-800 dark:text-neutral-400',
        right && 'text-right',
        className,
      )}
    >
      {typeof children === 'string' ? t(children) : children}
    </th>
  );
}

export function Td({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  return (
    <td
      className={cn(
        'border-b border-neutral-100 px-4 py-3 align-middle dark:border-neutral-800/70',
        right && 'text-right tabular-nums',
        className,
      )}
    >
      {children}
    </td>
  );
}
