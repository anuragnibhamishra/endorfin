import { useEffect, useState } from 'react';
import { formatDate, formatINR } from '../lib/format';

interface Statement {
  counterpartyFirstName: string;
  principal: string;
  interestTerms: string;
  repaymentHistory: Array<{ date: string; kind: 'principal' | 'interest'; amount: string }>;
  outstanding: string;
  asOf: string;
}

export function ShareStatementPage({ token }: { token: string }) {
  const [statement, setStatement] = useState<Statement | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/v1/public/loan-statements/${encodeURIComponent(token)}`, { credentials: 'omit' })
      .then(async (response) => {
        if (!response.ok) throw new Error('not found');
        return (await response.json()) as Statement;
      })
      .then((value) => {
        if (!cancelled) setStatement(value);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    document.querySelector('meta[name="robots"]')?.remove();
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    document.title = error ? "This link isn't available · EndorFin" : 'Loan statement · EndorFin';
  }, [error]);

  if (error) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-neutral-50 px-4 py-12 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
        <section className="w-full max-w-md text-center">
          <div className="mx-auto h-px w-20 bg-pink-600" aria-hidden="true" />
          <h1 tabIndex={-1} className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">
            This link isn&apos;t available
          </h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600 dark:text-neutral-300">
            This statement may no longer be available. Ask the person who shared it for a new link.
          </p>
          <a
            href="/login"
            className="mt-7 inline-flex min-h-11 items-center justify-center rounded-md border border-pink-600 px-5 text-sm font-semibold text-pink-700 hover:bg-pink-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-pink-300 dark:hover:bg-pink-500/10"
          >
            Back to sign in
          </a>
        </section>
      </main>
    );
  }
  if (!statement) {
    return <main className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-neutral-500">Loading statement…</main>;
  }

  return (
    <main className="mx-auto min-h-[100dvh] max-w-3xl px-4 py-8 sm:px-8 print:max-w-none print:px-0 print:py-0">
      <style>{`
        @media print {
          @page { margin: 16mm; }
          body { background: white !important; color: black !important; }
          .statement-actions { display: none !important; }
        }
      `}</style>
      <article className="rounded-lg border border-neutral-200 bg-white p-5 text-neutral-900 sm:p-8 print:border-0 print:p-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Loan statement</p>
            <h1 className="mt-1 text-2xl font-semibold">{statement.counterpartyFirstName}</h1>
          </div>
          <div className="statement-actions flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm"
            >
              Print
            </button>
            <a
              href={`/api/v1/public/loan-statements/${encodeURIComponent(token)}/pdf`}
              className="rounded-md bg-pink-600 px-3 py-2 text-sm text-white"
            >
              Download PDF
            </a>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-neutral-200 p-3">
            <p className="text-xs text-neutral-500">Principal</p>
            <p className="mt-1 font-semibold">{formatINR(Number(statement.principal))}</p>
          </div>
          <div className="rounded-md border border-neutral-200 p-3">
            <p className="text-xs text-neutral-500">Interest terms</p>
            <p className="mt-1 font-semibold">{statement.interestTerms}</p>
          </div>
          <div className="rounded-md border border-neutral-200 p-3">
            <p className="text-xs text-neutral-500">Outstanding as of {formatDate(statement.asOf)}</p>
            <p className="mt-1 font-semibold">{formatINR(Number(statement.outstanding))}</p>
          </div>
        </div>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Repayment history</h2>
          {statement.repaymentHistory.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-500">No repayments</p>
          ) : (
            <table className="mt-3 w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="py-2 text-left font-medium">Date</th>
                  <th className="py-2 text-left font-medium">Type</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {statement.repaymentHistory.map((payment, index) => (
                  <tr key={`${payment.date}-${payment.kind}-${index}`} className="border-b border-neutral-100">
                    <td className="py-2">{formatDate(payment.date)}</td>
                    <td className="py-2">{payment.kind === 'principal' ? 'Principal' : 'Interest'}</td>
                    <td className="py-2 text-right">{formatINR(Number(payment.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </article>
    </main>
  );
}
