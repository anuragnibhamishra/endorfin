export function FinanceLoadingSkeleton({ shell = false }: { shell?: boolean }) {
  const content = (
    <div role="status" aria-label="Loading your finance data">
      <span className="sr-only">Loading your finance data…</span>
      <div aria-hidden="true" className="animate-pulse">
        <div className="mb-6 space-y-2">
          <div className="h-6 w-40 rounded bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-4 w-64 max-w-full rounded bg-neutral-100 dark:bg-neutral-900" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <div
              key={index}
              className="h-24 rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
            >
              <div className="h-4 w-2/3 rounded bg-neutral-100 dark:bg-neutral-800" />
              <div className="mt-3 h-6 w-1/2 rounded bg-neutral-200 dark:bg-neutral-700" />
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <div className="h-72 rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 lg:col-span-2" />
          <div className="h-72 rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900" />
        </div>
      </div>
    </div>
  );

  if (!shell) return content;

  return (
    <div className="min-h-[100dvh] overflow-x-clip">
      <aside
        aria-hidden="true"
        className="fixed inset-y-0 left-0 hidden w-60 border-r border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 lg:block"
      >
        <div className="h-14 border-b border-neutral-100 dark:border-neutral-800" />
        <div className="space-y-3 p-4">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="h-9 rounded-md bg-neutral-100 dark:bg-neutral-800" />
          ))}
        </div>
      </aside>
      <div className="lg:pl-60">
        <header
          aria-hidden="true"
          className="h-14 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 lg:hidden"
        />
        <main className="mx-auto min-w-0 w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-8">{content}</main>
      </div>
    </div>
  );
}
