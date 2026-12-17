
import { ArrowRight } from 'lucide-react'
import { navigateTo } from '../hooks/useBrowserRoute'

export function NotFoundPage({
  homePath,
}: {
  homePath: '/dashboard' | '/login'
}) {
  const signedIn = homePath === '/dashboard'

  function handleNavigate() {
    navigateTo(signedIn ? 'dashboard' : 'login')
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center overflow-hidden bg-bg px-5 py-12 text-text">
      <section
        className="mx-auto flex w-full max-w-2xl flex-col items-center text-center"
        aria-labelledby="not-found-title"
      >
        {/* 404 Typography */}
        <div
          aria-label="404"
          className="flex items-center justify-center gap-1 sm:gap-3"
        >
          <span
            aria-hidden="true"
            className="text-[clamp(7rem,24vw,13rem)] font-bold leading-[0.85] tracking-[-0.09em] text-text"
          >
            4
          </span>

          <span
            aria-hidden="true"
            className="text-[clamp(7rem,24vw,13rem)] font-bold leading-[0.85] tracking-[-0.09em] text-brand"
          >
            0
          </span>

          <span
            aria-hidden="true"
            className="text-[clamp(7rem,24vw,13rem)] font-bold leading-[0.85] tracking-[-0.09em] text-text"
          >
            4
          </span>
        </div>

        {/* Heading */}
        <h1
          id="not-found-title"
          className="mt-9 text-2xl font-semibold tracking-tight sm:text-4xl"
        >
          Oops!{' '}
          <span className="font-normal italic text-brand">
            Page not Found
          </span>
        </h1>

        {/* Description */}
        <p className="mt-4 max-w-md text-sm leading-7 text-muted sm:text-base">
          The page you're looking for cannot be found.
          Take a break before trying again.
        </p>

        {/* Navigation */}
        <button
          type="button"
          onClick={handleNavigate}
          className="mt-8 inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-brand px-7 text-sm font-semibold text-on-brand shadow-lg shadow-brand/15 transition-all duration-200 hover:brightness-110 hover:shadow-xl hover:shadow-brand/20 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand motion-reduce:transition-none"
        >
          {signedIn ? 'Go to Dashboard' : 'Go to Sign In'}

          <ArrowRight
            size={18}
            strokeWidth={2}
            aria-hidden="true"
          />
        </button>
      </section>
    </main>
  )
}
