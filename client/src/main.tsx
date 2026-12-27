import React from 'react';
import ReactDOM from 'react-dom/client';
import * as Sentry from '@sentry/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { LanguageProvider } from './context/LanguageContext';
import './index.css';

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    ...(import.meta.env.VITE_SENTRY_RELEASE ? { release: import.meta.env.VITE_SENTRY_RELEASE } : {}),
  });
}

type ErrorBoundaryState = {
  hasError: boolean;
  referenceId: string | null;
};

class AppErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, referenceId: null };

  static getDerivedStateFromError(): Pick<ErrorBoundaryState, 'hasError'> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    const eventId = Sentry.captureException(error, {
      contexts: { react: { componentStack: errorInfo.componentStack } },
    });
    this.setState({ referenceId: eventId.slice(0, 8) });
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          className="flex min-h-[100dvh] items-center justify-center bg-neutral-50 px-4 dark:bg-neutral-950"
        >
          <section className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 text-center shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">Please reload the page to try again.</p>
            {this.state.referenceId && (
              <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                Reference: <code>{this.state.referenceId}</code>
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-10 items-center justify-center rounded-md bg-pink-600 px-4 text-sm font-medium text-white hover:bg-pink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500"
            >
              Reload
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}

try {
  const savedLanguage = window.localStorage.getItem('endorfin:language');
  if (savedLanguage === 'en' || savedLanguage === 'hi') document.documentElement.lang = savedLanguage;
  const savedTheme = window.localStorage.getItem('endorfin:theme');
  if (savedTheme === 'light') document.documentElement.classList.remove('dark');
  if (savedTheme === 'dark') document.documentElement.classList.add('dark');
} catch {
  // Keep the default language and theme when local storage is unavailable.
}

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <LanguageProvider>
          <ToastProvider>
            <ConfirmProvider>
              <AuthProvider>
                <App />
              </AuthProvider>
            </ConfirmProvider>
          </ToastProvider>
        </LanguageProvider>
      </QueryClientProvider>
    </AppErrorBoundary>
  </React.StrictMode>,
);

window.requestAnimationFrame(() => {
  document.getElementById('boot-splash')?.remove();
});

const googleFonts = document.getElementById('google-fonts');
if (googleFonts instanceof HTMLLinkElement) {
  const activateGoogleFonts = () => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        googleFonts.rel = 'stylesheet';
        googleFonts.removeAttribute('as');
      });
    });
  };
  if (document.readyState === 'complete') activateGoogleFonts();
  else window.addEventListener('load', activateGoogleFonts, { once: true });
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => {
      Sentry.captureException(error, { tags: { component: 'service-worker' } });
    });
  });
}
