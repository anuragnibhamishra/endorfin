import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { Button } from './components/ui/Button';
import { Card } from './components/ui/Card';
import { FinanceLoadingSkeleton } from './components/ui/FinanceLoadingSkeleton';
import { RouteChunkErrorBoundary } from './components/ui/RouteChunkErrorBoundary';
import { Sidebar } from './components/layout/Sidebar';
import { StoreProvider, useStore } from './context/StoreContext';
import type { AppRoute } from './hooks/useBrowserRoute';
import { navigateTo } from './hooks/useBrowserRoute';
import { uiPreferencesRepository } from './repositories';
import { useLanguage } from './context/LanguageContext';
import {
  loadBudgetsPage,
  loadDashboardPage,
  loadExpensesPage,
  loadLoansPage,
  loadSavingsPage,
  loadSettingsPage,
  loadTransactionsPage,
} from './routeChunks';

const DashboardPage = lazy(() => loadDashboardPage().then((module) => ({ default: module.DashboardPage })));
const LoansPage = lazy(() => loadLoansPage().then((module) => ({ default: module.LoansPage })));
const ExpensesPage = lazy(() => loadExpensesPage().then((module) => ({ default: module.ExpensesPage })));
const BudgetsPage = lazy(() => loadBudgetsPage().then((module) => ({ default: module.BudgetsPage })));
const SavingsPage = lazy(() => loadSavingsPage().then((module) => ({ default: module.SavingsPage })));
const TransactionsPage = lazy(() => loadTransactionsPage().then((module) => ({ default: module.TransactionsPage })));
const SettingsPage = lazy(() => loadSettingsPage().then((module) => ({ default: module.SettingsPage })));

function NotFoundPage() {
  const { t } = useLanguage();
  return (
    <Card className="p-6">
      <h1 className="text-xl font-semibold">{t('Page not found')}</h1>
      <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
        {t('The page you requested does not exist.')}
      </p>
      <Button className="mt-4" variant="primary" onClick={() => navigateTo('dashboard')}>
        Go to dashboard
      </Button>
    </Card>
  );
}

function AuthenticatedShell({ route }: { route: AppRoute }) {
  const { data, isLoading, error, retry } = useStore();
  const { t } = useLanguage();
  const [navOpen, setNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => uiPreferencesRepository.getSidebarCollapsed());
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isLoading) document.documentElement.classList.toggle('dark', data.settings.theme === 'dark');
  }, [data.settings.theme, isLoading]);

  useEffect(() => uiPreferencesRepository.setSidebarCollapsed(sidebarCollapsed), [sidebarCollapsed]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setNavOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const closeNavigation = useCallback(() => {
    setNavOpen(false);
    window.requestAnimationFrame(() => menuButtonRef.current?.focus());
  }, []);

  return (
    <div className="min-h-[100dvh] overflow-x-clip">
      <Sidebar
        route={route}
        open={navOpen}
        onNavigate={closeNavigation}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((value) => !value)}
      />

      <div
        className={`min-w-0 transition-[padding] duration-150 motion-reduce:transition-none ${sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-60'}`}
      >
        <header className="sticky top-0 z-20 flex min-h-[calc(3.5rem+env(safe-area-inset-top))] justify-between items-center gap-3 border-b border-neutral-200 bg-white pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-0 pt-[env(safe-area-inset-top)] dark:border-neutral-800 dark:bg-neutral-900 lg:hidden">
          <div className="flex items-center gap-2">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="icon icon-tabler icons-tabler-outline icon-tabler-currency-rupee"
            >
              <path stroke="none" d="M0 0h24v24H0z" fill="none" />
              <path d="M18 5h-11h3a4 4 0 0 1 0 8h-3l6 6" />
              <path d="M7 9l11 0" />
            </svg>
            <span className="font-semibold tracking-tight">EndorFin</span>
          </div>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label={t('Open navigation')}
            aria-expanded={navOpen}
            aria-controls="primary-sidebar"
            title={t('Open navigation')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Menu size={20} />
          </button>
        </header>

        <main className="mx-auto min-w-0 w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
          {isLoading ? (
            <p role="status" className="py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
              {t('Loading your finance data…')}
            </p>
          ) : error ? (
            <div role="alert">
              <Card className="p-6">
                <h1 className="font-semibold">{t('Could not load your data')}</h1>
                <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t(error.message)}</p>
                <Button className="mt-4" variant="primary" onClick={() => void retry()}>
                  Try again
                </Button>
              </Card>
            </div>
          ) : (
            <RouteChunkErrorBoundary resetKey={route}>
              <Suspense fallback={<FinanceLoadingSkeleton />}>
                <>
                  {route === 'dashboard' && <DashboardPage />}
                  {route === 'lent' && <LoansPage direction="lent" />}
                  {route === 'borrowed' && <LoansPage direction="borrowed" />}
                  {route === 'expenses' && <ExpensesPage />}
                  {route === 'budgets' && <BudgetsPage />}
                  {route === 'savings' && <SavingsPage />}
                  {route === 'transactions' && <TransactionsPage />}
                  {route === 'settings' && <SettingsPage />}
                  {route === 'not-found' && <NotFoundPage />}
                </>
              </Suspense>
            </RouteChunkErrorBoundary>
          )}
        </main>
      </div>
    </div>
  );
}

export function AuthenticatedApp({ route }: { route: AppRoute }) {
  return (
    <StoreProvider>
      <AuthenticatedShell route={route} />
    </StoreProvider>
  );
}
