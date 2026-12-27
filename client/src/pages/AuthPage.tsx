import { useEffect, useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Field, Input } from '../components/ui/Field';
import { useAuth } from '../context/AuthContext';
import { navigateTo } from '../hooks/useBrowserRoute';
import { loginFormSchema, registerFormSchema, zodFieldErrors } from '../schemas';
import { useLanguage } from '../context/LanguageContext';
import { Moon, Sun } from 'lucide-react';
import { transitionThemeAtPoint } from '../lib/themeTransition';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const auth = useAuth();
  const { t, setLanguage, hasLanguagePreference } = useLanguage();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [ageAndTermsAccepted, setAgeAndTermsAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const authError = new URLSearchParams(window.location.search).get('authError');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      window.localStorage.setItem('endorfin:theme', dark ? 'dark' : 'light');
    } catch {
      // Keep the selected appearance for this visit if storage is unavailable.
    }
  }, [dark]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitError('');
    try {
      if (mode === 'login') {
        const result = loginFormSchema.safeParse({ email, password });
        if (!result.success) {
          setErrors(zodFieldErrors(result.error));
          return;
        }
        setErrors({});
        await auth.login(result.data);
      } else {
        if (!ageAndTermsAccepted) {
          setSubmitError('Accept the age and Terms requirements before creating an account.');
          return;
        }
        const result = registerFormSchema.safeParse({ email, password, displayName });
        if (!result.success) {
          setErrors(zodFieldErrors(result.error));
          return;
        }
        setErrors({});
        await auth.register(result.data);
      }
    } catch (error) {
      setSubmitError(t(error instanceof Error ? error.message : 'Could not authenticate.'));
    }
  }

  async function tryDemo() {
    setSubmitError('');
    try {
      await auth.tryDemo();
    } catch (error) {
      setSubmitError(t(error instanceof Error ? error.message : 'Could not start the demo.'));
    }
  }

  function toggleTheme(event: MouseEvent<HTMLButtonElement>) {
    const nextDark = !dark;
    transitionThemeAtPoint({ x: event.clientX, y: event.clientY }, () => {
      flushSync(() => {
        setDark(nextDark);
        document.documentElement.classList.toggle('dark', nextDark);
      });
    });
  }

  const otherMode = mode === 'login' ? 'register' : 'login';
  return (
    <main className="relative isolate flex min-h-[100dvh] items-center justify-center bg-neutral-50 px-4 py-20 dark:bg-neutral-950">
      {dark && (
        <>
          <picture aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
            <source srcSet="/loginBG.webp" type="image/webp" />
            <img
              src="/loginBG.jpg"
              alt=""
              loading="eager"
              fetchPriority="low"
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
          </picture>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 -z-10"
            style={{ backgroundColor: 'rgba(10, 10, 16, 0.9)' }}
          />
        </>
      )}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={t(dark ? 'Switch to light mode' : 'Switch to dark mode')}
        aria-pressed={dark}
        className="absolute right-4 top-4 inline-flex h-10 items-center gap-2 rounded-full border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-700 shadow-sm transition-colors hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
      >
        {dark ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
      </button>
      {!hasLanguagePreference ? (
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="language-picker-title"
          className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-neutral-900 sm:p-8"
        >
          <p className="text-sm font-semibold tracking-tight text-pink-600 dark:text-pink-400">EndorFin</p>
          <h1 id="language-picker-title" className="mt-3 text-xl font-semibold">
            {t('Choose your language')}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {t('You can change this later in Settings.')}
          </p>
          <div className="mt-6 grid gap-3">
            <Button variant="primary" className="w-full" onClick={() => setLanguage('en')}>
              English
            </Button>
            <Button variant="secondary" className="w-full" onClick={() => setLanguage('hi')}>
              हिन्दी
            </Button>
          </div>
        </section>
      ) : (
        <Card className="w-full max-w-md bg-neutral-900/10 p-6 sm:p-8">
          {auth.error && (
            <div role="alert" className="mb-4 text-sm text-red-600 dark:text-red-400">
              <p>{t('Could not verify your existing session. You can still sign in.')}</p>
              <button type="button" className="mt-1 font-medium underline" onClick={() => void auth.retry()}>
                {t('Retry session check')}
              </button>
            </div>
          )}
          <div className="mb-6 text-center">
            <p className="text-sm font-semibold tracking-tight text-pink-600 dark:text-pink-400">EndorFin</p>
            <h1 className="mt-2 text-xl font-semibold">
              {t(mode === 'login' ? 'Welcome back' : 'Create your account')}
            </h1>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              {mode === 'login'
                ? t('Sign in to continue to your finances.')
                : t('Your financial data is private to your account.')}
            </p>
          </div>

          <form onSubmit={submit} noValidate className="space-y-4">
            {mode === 'register' && (
              <Field label="Display name" htmlFor="auth-name" error={errors.displayName}>
                <Input
                  id="auth-name"
                  autoComplete="name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  invalid={!!errors.displayName}
                  maxLength={40}
                />
              </Field>
            )}
            <Field label="Email" htmlFor="auth-email" error={errors.email}>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                invalid={!!errors.email}
                maxLength={320}
              />
            </Field>
            <Field
              label="Password"
              htmlFor="auth-password"
              error={errors.password}
              hint={mode === 'register' ? 'Use at least 12 characters, including a letter and a number.' : undefined}
            >
              <Input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                invalid={!!errors.password}
                maxLength={128}
              />
            </Field>
            {submitError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {submitError}
              </p>
            )}
            {authError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {t(
                  authError === 'google-unavailable'
                    ? 'Google sign-in is not configured for this deployment.'
                    : 'Google sign-in could not be completed. Try again or use your email and password.',
                )}
              </p>
            )}
            {mode === 'register' && (
              <label className="flex items-start gap-3 text-sm leading-5 text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={ageAndTermsAccepted}
                  onChange={(event) => setAgeAndTermsAccepted(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-pink-600"
                />
                <span>
                  I am 18 or older and agree to the{' '}
                  <a href="/terms-of-service" className="font-medium text-pink-700 hover:underline dark:text-pink-400">
                    Terms of Service
                  </a>{' '}
                  and have read the{' '}
                  <a href="/privacy-policy" className="font-medium text-pink-700 hover:underline dark:text-pink-400">
                    Privacy Policy
                  </a>
                </span>
              </label>
            )}
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={auth.isSubmitting || (mode === 'register' && !ageAndTermsAccepted)}
            >
              {auth.isSubmitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              disabled={auth.isSubmitting}
              onClick={() => void tryDemo()}
            >
              Try demo
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3 text-xs text-neutral-400">
            <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-700" />
            <span>{t('or')}</span>
            <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-700" />
          </div>
          <a
            href="/api/v1/auth/google"
            aria-disabled={mode === 'register' && !ageAndTermsAccepted}
            onClick={(event) => {
              if (mode === 'register' && !ageAndTermsAccepted) event.preventDefault();
            }}
            className={`flex min-h-10 w-full items-center justify-center rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 ${mode === 'register' && !ageAndTermsAccepted ? 'pointer-events-none opacity-50' : ''}`}
          >
            {t('Continue with Google')}
          </a>
          {mode === 'register' && (
            <p className="mt-3 text-xs leading-5 text-neutral-600 dark:text-neutral-400">
              By continuing with Google, you confirm that you are 18 or older and agree to the{' '}
              <a href="/terms-of-service" className="font-medium text-pink-700 hover:underline dark:text-pink-400">
                Terms of Service
              </a>{' '}
              and have read the{' '}
              <a href="/privacy-policy" className="font-medium text-pink-700 hover:underline dark:text-pink-400">
                Privacy Policy
              </a>
              .
            </p>
          )}

          <p className="mt-5 text-center text-sm text-neutral-600 dark:text-neutral-400">
            {t(mode === 'login' ? 'New to EndorFin?' : 'Already have an account?')}{' '}
            <a
              href={`/${otherMode}`}
              onClick={(event) => {
                event.preventDefault();
                navigateTo(otherMode);
              }}
              className="font-medium text-pink-700 hover:underline dark:text-pink-400"
            >
              {t(mode === 'login' ? 'Create an account' : 'Sign in')}
            </a>
          </p>
          <nav
            aria-label={t('Legal information')}
            className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 border-t border-neutral-200 pt-4 text-sm dark:border-neutral-700"
          >
            <a
              href="/privacy-policy"
              className="min-h-10 py-2 text-neutral-600 hover:text-pink-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-300 dark:hover:text-pink-400"
            >
              {t('Privacy Policy')}
            </a>
            <a
              href="/terms-of-service"
              className="min-h-10 py-2 text-neutral-600 hover:text-pink-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-300 dark:hover:text-pink-400"
            >
              {t('Terms of Service')}
            </a>
          </nav>
        </Card>
      )}
    </main>
  );
}
