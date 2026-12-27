import { BalanceLoading } from './BalanceLoading';

export function EndorfinLoading({ label, compact = false }: { label: string; compact?: boolean }) {
  if (!compact) {
    return <BalanceLoading label={label} />;
  }
  return (
    <div
      role="status"
      aria-label={label}
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-[18rem] items-center justify-center px-4 text-center"
    >
      <div className="flex flex-col items-center">
        <div className="relative mb-5 flex h-16 w-16 items-center justify-center" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border-2 border-pink-100 dark:border-pink-500/20" />
          <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-pink-600 motion-reduce:animate-none" />
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-50 text-lg font-semibold text-pink-700 dark:bg-pink-500/10 dark:text-pink-300">
            E
          </span>
        </div>
        <p className="text-base font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
          Endor<span className="text-pink-600 dark:text-pink-400">Fin</span>
        </p>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{label}</p>
      </div>
    </div>
  );
}
