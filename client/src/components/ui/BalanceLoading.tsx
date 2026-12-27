import { useEffect, useState } from 'react';
import { LOADER_COLD_START_MS, LOADER_DELAY_MS, LOADER_RETRY_MS } from '../../lib/loadingTimings';

const STATUS_LINES = [
  'Opening your books',
  'Counting every paise',
  'Balancing receivables and payables',
  'Crunching the numbers',
  'Reconciliating your accounts',
  'Organizing your transactions',
  'Fetching your latest entries',
  'Checking your cash flow',
  'Calculating your balances',
  'Reviewing your ledger',
  'Connecting the financial dots',
  'Making sense of your numbers',
  'Keeping your books in check',
  'Tracking every rupee',
  'Sorting your debits and credits',
  'Updating your financial records',
  'Putting your finances in order',
  'Preparing your financial snapshot',
  'Almost done with the numbers',
  'Getting everything in balance',
];

export function BalanceLoading({
  ready = false,
  error,
  onRetry,
  label = 'Loading EndorFin',
}: {
  ready?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  label?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [statusIndex, setStatusIndex] = useState(0);
  const [elapsedCold, setElapsedCold] = useState(false);
  const [elapsedRetry, setElapsedRetry] = useState(false);

  useEffect(() => {
    const showTimer = window.setTimeout(() => setVisible(true), LOADER_DELAY_MS);
    const coldTimer = window.setTimeout(() => setElapsedCold(true), LOADER_COLD_START_MS);
    const retryTimer = window.setTimeout(() => setElapsedRetry(true), LOADER_RETRY_MS);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(coldTimer);
      window.clearTimeout(retryTimer);
    };
  }, []);

  useEffect(() => {
    if (!visible || ready || error) return;
    const timer = window.setInterval(() => {
      setStatusIndex((index) => (index + 1) % STATUS_LINES.length);
    }, 1200);
    return () => window.clearInterval(timer);
  }, [visible, ready, error]);

  if (!visible) return null;

  return (
    <main
      role="status"
      aria-label={error ? 'Could not load EndorFin' : label}
      aria-live="polite"
      aria-busy={!ready && !error}
      className={`balance-loading${ready ? ' balance-loading-ready' : ''}`}
    >
      <span className="sr-only">{error ? 'Could not load EndorFin' : label}</span>
      {elapsedCold && !error && (
        <span className="sr-only">
          Waking the server. Free hosting naps when idle, so the first visit can take up to a minute.
        </span>
      )}

      <div className="balance-loading-inner">
        <svg className="balance-scale" viewBox="0 0 180 140" aria-hidden="true">
          <g className="balance-beam" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
            <path d="M90 26V116M55 116H125M90 26L28 48M90 26L152 48M28 48L18 76M152 48L162 76" />
            <circle cx="90" cy="26" r="5" fill="currentColor" stroke="none" />
            <path d="M18 76H58M122 76H162M18 76Q38 90 58 76M122 76Q142 90 162 76" />
          </g>
          <g className="balance-coins" fill="#db2777" stroke="none">
            <circle cx="30" cy="64" r="4" />
            <circle cx="39" cy="64" r="4" />
            <circle cx="141" cy="64" r="4" />
            <circle cx="150" cy="64" r="4" />
          </g>
          <path
            className="balance-tick"
            d="M76 62l9 9 20-22"
            fill="none"
            stroke="#db2777"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {error ? (
          <div role="alert" className="mt-3 text-center">
            <p className="font-semibold text-neutral-900 dark:text-neutral-100">Could not load EndorFin</p>
            <p className="mt-1 max-w-sm text-sm text-neutral-600 dark:text-neutral-300">{error.message}</p>
            {onRetry && (
              <button type="button" onClick={onRetry} className="balance-retry">
                Retry
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="balance-status" key={statusIndex} aria-hidden="true">
              {STATUS_LINES[statusIndex]}
            </p>
            {elapsedCold && (
              <p
                aria-hidden="true"
                className="mt-3 max-w-md text-center text-sm leading-6 text-neutral-600 dark:text-neutral-300"
              >
                Waking the server. Free hosting naps when idle, so the first visit can take up to a minute.
              </p>
            )}
            {elapsedRetry && onRetry && (
              <button type="button" onClick={onRetry} className="balance-retry">
                Retry
              </button>
            )}
          </>
        )}
        <p className="mt-5 text-base font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
          Endor<span className="text-pink-700 dark:text-pink-400">Fin</span>
        </p>
      </div>
    </main>
  );
}
