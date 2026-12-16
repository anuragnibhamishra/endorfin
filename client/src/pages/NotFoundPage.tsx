import { ArrowRight, Compass } from 'lucide-react';

export function NotFoundPage({ homePath }: { homePath: '/dashboard' | '/login' }) {
  const signedIn = homePath === '/dashboard';
  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-neutral-50 px-4 py-12 dark:bg-neutral-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full bg-pink-200/40 blur-3xl dark:bg-pink-500/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -left-24 h-80 w-80 rounded-full bg-neutral-200/70 blur-3xl dark:bg-neutral-800/50"
      />
      <section className="relative mx-auto w-full max-w-xl text-center">
        <a
          href={homePath}
          className="text-lg font-semibold tracking-tight text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-100"
        >
          Endor<span className="text-pink-600 dark:text-pink-400">Fin</span>
        </a>
        <div className="mx-auto mt-12 flex h-20 w-20 items-center justify-center rounded-2xl border border-pink-100 bg-white text-pink-600 shadow-sm dark:border-pink-500/20 dark:bg-neutral-900 dark:text-pink-400">
          <Compass size={36} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <p className="mt-8 text-sm font-semibold tracking-[0.2em] text-pink-700 dark:text-pink-400">404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100 sm:text-4xl">
          We can’t find that page
        </h1>
        <p className="mx-auto mt-4 max-w-md text-base leading-7 text-neutral-600 dark:text-neutral-300">
          The link may be outdated, or the page may have moved. Let’s get you back to your finances.
        </p>
        <a
          href={homePath}
          className="mt-8 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-pink-600 px-5 text-sm font-medium text-white transition-colors hover:bg-pink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500 motion-reduce:transition-none"
        >
          {signedIn ? 'Go to dashboard' : 'Go to sign in'}
          <ArrowRight size={16} aria-hidden="true" />
        </a>
      </section>
    </main>
  );
}
