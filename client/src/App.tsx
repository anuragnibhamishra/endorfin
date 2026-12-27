import { lazy, Suspense, useEffect, useState, type ReactElement } from 'react';
import { Button } from './components/ui/Button';
import { Card } from './components/ui/Card';
import { EndorfinLoading } from './components/ui/EndorfinLoading';
import { BalanceLoading } from './components/ui/BalanceLoading';
import { RouteChunkErrorBoundary } from './components/ui/RouteChunkErrorBoundary';
import { RouteTransition } from './components/layout/RouteTransition';
import { useAuth } from './context/AuthContext';
import { navigateTo, useBrowserLocation } from './hooks/useBrowserRoute';
import { AuthPage } from './pages/AuthPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPolicyPage, TermsOfServicePage } from './pages/LegalPages';
import { useLanguage } from './context/LanguageContext';
import { loadAuthenticatedApp, loadShareStatementPage, prefetchRouteChunks } from './routeChunks';

const AuthenticatedApp = lazy(() => loadAuthenticatedApp().then((module) => ({ default: module.AuthenticatedApp })));
const ShareStatementPage = lazy(() =>
  loadShareStatementPage().then((module) => ({ default: module.ShareStatementPage })),
);

function SentryTestError(): ReactElement {
  throw new Error('Deliberate client-side Sentry test error');
}

export default function App() {
  const { route, navigationKey, isPending } = useBrowserLocation();
  const auth = useAuth();
  const { hasLanguagePreference, setLanguage, t } = useLanguage();
  const [sessionLoaderVisible, setSessionLoaderVisible] = useState(true);
  const [sessionLoaderSettled, setSessionLoaderSettled] = useState(false);
  const isAuthRoute = route === 'login' || route === 'register';
  const isPublicRoute =
    isAuthRoute ||
    route === 'statement' ||
    route === 'not-found' ||
    route === 'privacy-policy' ||
    route === 'terms-of-service';

  useEffect(() => {
    if (auth.user) document.documentElement.classList.toggle('dark', auth.user.theme === 'dark');
  }, [auth.user]);

  useEffect(() => {
    if (auth.user && !hasLanguagePreference) setLanguage('en');
  }, [auth.user, hasLanguagePreference, setLanguage]);

  useEffect(() => {
    if (!auth.user) return;
    const prefetch = () => {
      void prefetchRouteChunks().catch((error: unknown) => {
        console.error('Could not prepare route chunks for offline use.', error);
      });
    };

    if (typeof window.requestIdleCallback === 'function') {
      const idleHandle = window.requestIdleCallback(prefetch, { timeout: 2_000 });
      return () => window.cancelIdleCallback(idleHandle);
    }

    const timeoutHandle = window.setTimeout(prefetch, 0);
    return () => window.clearTimeout(timeoutHandle);
  }, [auth.user]);

  useEffect(() => {
    if (auth.isLoading || auth.error) return;
    const startTimer = window.setTimeout(() => {
      setSessionLoaderSettled(false);
      setSessionLoaderVisible(true);
    }, 0);
    const settleTimer = window.setTimeout(() => setSessionLoaderSettled(true), 500);
    const hideTimer = window.setTimeout(() => setSessionLoaderVisible(false), 880);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(settleTimer);
      window.clearTimeout(hideTimer);
    };
  }, [auth.isLoading, auth.error]);

  useEffect(() => {
    if (auth.isLoading || auth.error) return;
    if (!auth.user && !isPublicRoute) navigateTo('login', true);
    if (auth.user && (route === 'login' || route === 'register')) navigateTo('dashboard', true);
  }, [auth.isLoading, auth.error, auth.user, isPublicRoute, route]);

  if (import.meta.env.VITE_SENTRY_TEST_ENABLED === 'true' && window.location.pathname === '/__sentry-test') {
    return <SentryTestError />;
  }

  if (route === 'statement') {
    const token = window.location.pathname.split('/').filter(Boolean)[1] ?? '';
    return (
      <RouteChunkErrorBoundary resetKey={`statement:${token}`}>
        <RouteTransition navigationKey={navigationKey} isPending={isPending}>
          <Suspense fallback={<EndorfinLoading label={t('Loading your shared statement…')} compact />}>
            <ShareStatementPage token={token} />
          </Suspense>
        </RouteTransition>
      </RouteChunkErrorBoundary>
    );
  }

  if (route === 'privacy-policy') {
    return (
      <RouteTransition navigationKey={navigationKey} isPending={isPending}>
        <PrivacyPolicyPage />
      </RouteTransition>
    );
  }
  if (route === 'terms-of-service') {
    return (
      <RouteTransition navigationKey={navigationKey} isPending={isPending}>
        <TermsOfServicePage />
      </RouteTransition>
    );
  }
  if (route === 'not-found') {
    return (
      <RouteTransition navigationKey={navigationKey} isPending={isPending}>
        <NotFoundPage homePath={auth.user ? '/dashboard' : '/login'} />
      </RouteTransition>
    );
  }

  if (!isPublicRoute && (auth.isLoading || sessionLoaderVisible)) {
    return (
      <BalanceLoading
        ready={sessionLoaderSettled && !auth.isLoading}
        error={auth.error}
        onRetry={() => void auth.retry()}
        label={t('Checking your session…')}
      />
    );
  }

  if (!isAuthRoute && auth.error) {
    return (
      <RouteTransition navigationKey={navigationKey} isPending={isPending}>
        <main className="flex min-h-[100dvh] items-center justify-center bg-neutral-50 px-4 dark:bg-neutral-950">
          <Card className="w-full max-w-md p-6">
            <h1 className="font-semibold">{t('Could not verify your session')}</h1>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t(auth.error.message)}</p>
            <Button className="mt-4" variant="primary" onClick={() => void auth.retry()}>
              Try again
            </Button>
          </Card>
        </main>
      </RouteTransition>
    );
  }

  if (auth.user && isAuthRoute && !auth.error) return null;

  if (!auth.user || (isAuthRoute && auth.error)) {
    return (
      <RouteTransition navigationKey={navigationKey} isPending={isPending}>
        <AuthPage mode={route === 'register' ? 'register' : 'login'} />
      </RouteTransition>
    );
  }

  return (
    <RouteChunkErrorBoundary resetKey={route}>
      <Suspense fallback={<EndorfinLoading label={t('Loading your page…')} compact />}>
        <AuthenticatedApp route={route} navigationKey={navigationKey} isPending={isPending} />
      </Suspense>
    </RouteChunkErrorBoundary>
  );
}
