import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { Button } from './components/ui/Button';
import { Card } from './components/ui/Card';
import { Sidebar } from './components/layout/Sidebar';
import { useAuth } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { navigateTo, useBrowserRoute } from './hooks/useBrowserRoute';
import type { AppRoute } from './hooks/useBrowserRoute';
import { uiPreferencesRepository } from './repositories';
import { AuthPage } from './pages/AuthPage';
import { useLanguage } from './context/LanguageContext';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const LoansPage = lazy(() => import('./pages/LoansPage').then((module) => ({ default: module.LoansPage })));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage').then((module) => ({ default: module.ExpensesPage })));
const BudgetsPage = lazy(() => import('./pages/BudgetsPage').then((module) => ({ default: module.BudgetsPage })));
const SavingsPage = lazy(() => import('./pages/SavingsPage').then((module) => ({ default: module.SavingsPage })));
const TransactionsPage = lazy(() =>
  import('./pages/TransactionsPage').then((module) => ({ default: module.TransactionsPage })),
);
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const ShareStatementPage = lazy(() =>
  import('./pages/ShareStatementPage').then((module) => ({ default: module.ShareStatementPage })),
);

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

function AuthenticatedApp({ route }: { route: AppRoute }) {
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
            <Suspense
              fallback={
                <p role="status" className="py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  {t('Loading your finance data…')}
                </p>
              }
            >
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
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const route = useBrowserRoute();
  const auth = useAuth();
  const { hasLanguagePreference, setLanguage, t } = useLanguage();

  useEffect(() => {
    if (auth.user) document.documentElement.classList.toggle('dark', auth.user.theme === 'dark');
  }, [auth.user]);

  useEffect(() => {
    if (auth.user && !hasLanguagePreference) setLanguage('en');
  }, [auth.user, hasLanguagePreference, setLanguage]);

  useEffect(() => {
    if (auth.isLoading || auth.error) return;
    if (!auth.user && route !== 'login' && route !== 'register' && route !== 'statement') navigateTo('login', true);
    if (auth.user && (route === 'login' || route === 'register')) navigateTo('dashboard', true);
  }, [auth.isLoading, auth.error, auth.user, route]);

  if (route === 'statement') {
    const token = window.location.pathname.split('/').filter(Boolean)[1] ?? '';
    return (
      <Suspense fallback={<p role="status">{t('Loading your finance data…')}</p>}>
        <ShareStatementPage token={token} />
      </Suspense>
    );
  }

  if (auth.isLoading) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-neutral-50 dark:bg-neutral-950">
        <p role="status" className="text-sm text-neutral-500 dark:text-neutral-400">
          {t('Checking your session…')}
        </p>
      </main>
    );
  }

  if (auth.error) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-neutral-50 px-4 dark:bg-neutral-950">
        <Card className="w-full max-w-md p-6">
          <h1 className="font-semibold">{t('Could not verify your session')}</h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t(auth.error.message)}</p>
          <Button className="mt-4" variant="primary" onClick={() => void auth.retry()}>
            Try again
          </Button>
        </Card>
      </main>
    );
  }

  if (!auth.user) {
    return <AuthPage mode={route === 'register' ? 'register' : 'login'} />;
  }

  if (route === 'login' || route === 'register') return null;
  return (
    <StoreProvider>
      <AuthenticatedApp route={route} />
    </StoreProvider>
  );
}
