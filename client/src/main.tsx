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
    <Sentry.ErrorBoundary fallback={<main role="alert">Something went wrong. Please reload the page.</main>}>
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
    </Sentry.ErrorBoundary>
  </React.StrictMode>,
);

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
