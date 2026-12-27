import { useEffect } from 'react';
import { navigateTo } from '../hooks/useBrowserRoute';
import { closestKnownRoutes } from '../lib/routeSuggestions';

export function NotFoundPage({ homePath }: { homePath: '/dashboard' | '/login' }) {
  const signedIn = homePath === '/dashboard';
  const attemptedPath = window.location.pathname;
  const suggestions = closestKnownRoutes(attemptedPath);

  useEffect(() => {
    document.title = "This page doesn't balance · EndorFin";
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex';
    return () => {
      meta?.remove();
    };
  }, []);

  function handleNavigate() {
    navigateTo(signedIn ? 'dashboard' : 'login');
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-neutral-50 px-4 py-10 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <section className="w-full max-w-2xl" aria-labelledby="not-found-title">
        <div className="ledger-card relative overflow-hidden rounded-lg border border-neutral-300 bg-white p-5 dark:border-neutral-700 dark:bg-neutral-900 sm:p-8">
          <span className="ledger-unreconciled" aria-hidden="true">
            UNRECONCILED
          </span>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
            Entry 404
          </p>
          <div className="mt-5 border-y border-neutral-200 text-sm dark:border-neutral-800">
            <div className="grid grid-cols-[1fr_auto] gap-4 border-b border-neutral-200 px-1 py-3 dark:border-neutral-800">
              <span className="min-w-0 truncate font-mono text-xs sm:text-sm" title={attemptedPath}>
                Entry: {attemptedPath}
              </span>
              <span aria-label="404 amount" className="font-mono font-semibold">
                ₹404.00
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4 px-1 py-3">
              <span>
                Debit <strong>₹404.00</strong>
              </span>
              <span className="text-right">
                Credit <strong>₹0.00</strong>
              </span>
            </div>
            <div className="border-t border-neutral-200 px-1 py-3 text-right dark:border-neutral-800">
              Difference <strong className="text-pink-700 dark:text-pink-300">₹404.00</strong>
            </div>
          </div>
        </div>

        <div className="mt-8 text-center">
          <h1 id="not-found-title" tabIndex={-1} className="text-2xl font-semibold tracking-tight sm:text-4xl">
            This page doesn&apos;t balance
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-neutral-600 dark:text-neutral-300">
            We checked every ledger. The page you&apos;re looking for isn&apos;t in any of them.
          </p>
          {suggestions.length > 0 && (
            <p className="mt-5 text-sm text-neutral-600 dark:text-neutral-300">
              Did you mean...?{' '}
              {suggestions.map((route, index) => (
                <span key={route.path}>
                  {index > 0 ? ', ' : ''}
                  <a href={route.path} className="font-medium text-pink-700 hover:underline dark:text-pink-300">
                    {route.label}
                  </a>
                </span>
              ))}
            </p>
          )}
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <button type="button" onClick={handleNavigate} className="ledger-primary">
              {signedIn ? 'Back to dashboard' : 'Back to sign in'}
            </button>
            <button type="button" onClick={() => window.history.back()} className="ledger-secondary">
              Go back
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
