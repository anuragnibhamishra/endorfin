import { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { legalMetadata, operator, privacyPolicy, termsOfService, type LegalDocument } from '../content/legal';

function LegalPage({ legalDocument }: { legalDocument: LegalDocument }) {
  useEffect(() => {
    window.document.title = `${legalDocument.title} · EndorFin`;
  }, [legalDocument.title]);
  const document = legalDocument;
  const otherPath = document.title === 'Privacy Policy' ? '/terms-of-service' : '/privacy-policy';
  const otherLabel = document.title === 'Privacy Policy' ? 'Read the Terms of Service' : 'Read the Privacy Policy';

  return (
    <main className="min-h-[100dvh] bg-neutral-50 px-4 py-8 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <a
            href="/login"
            className="text-lg font-semibold tracking-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500"
          >
            Endor<span className="text-pink-600 dark:text-pink-400">Fin</span>
          </a>
          <nav aria-label="Legal pages" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <a
              href="/privacy-policy"
              className="min-h-10 py-2 text-neutral-600 hover:text-pink-700 hover:underline dark:text-neutral-300"
            >
              Privacy Policy
            </a>
            <a
              href="/terms-of-service"
              className="min-h-10 py-2 text-neutral-600 hover:text-pink-700 hover:underline dark:text-neutral-300"
            >
              Terms of Service
            </a>
          </nav>
        </header>

        <div className="grid items-start gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <aside className="hidden lg:block lg:sticky lg:top-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400">
              On this page
            </p>
            <nav aria-label="Table of contents" className="mt-3 space-y-2 text-sm">
              {document.sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block py-1 text-neutral-600 hover:text-pink-700 hover:underline dark:text-neutral-300"
                >
                  {section.title}
                </a>
              ))}
            </nav>
          </aside>

          <article className="rounded-lg border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900 sm:p-9">
            <h1 tabIndex={-1} className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {document.title}
            </h1>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">{document.summary}</p>
            <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
              Operated by {operator.name}, {operator.location}. Governing place: {operator.governingPlace}.
            </p>
            <p className="mt-4 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Last updated: {legalMetadata.lastUpdated} · Version {legalMetadata.version}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Effective date: {legalMetadata.effectiveDate}
            </p>

            <aside
              className="mt-7 rounded-md border border-pink-200 bg-pink-50 p-5 dark:border-pink-500/30 dark:bg-pink-500/10"
              aria-labelledby="short-version"
            >
              <h2 id="short-version" className="font-semibold text-pink-800 dark:text-pink-200">
                The short version
              </h2>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-neutral-700 dark:text-neutral-200">
                {document.shortVersion.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </aside>

            {document.title === 'Privacy Policy' && (
              <section className="mt-8" aria-labelledby="data-table">
                <h2 id="data-table" className="text-xl font-semibold">
                  Information we collect
                </h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-neutral-700">
                        <th className="py-3 pr-4 font-semibold">Data</th>
                        <th className="py-3 pr-4 font-semibold">Why we use it</th>
                        <th className="py-3 font-semibold">Where stored</th>
                      </tr>
                    </thead>
                    <tbody className="text-neutral-600 dark:text-neutral-300">
                      <tr className="border-b border-neutral-100 dark:border-neutral-800">
                        <td className="py-3 pr-4">Email and display name</td>
                        <td className="py-3 pr-4">Account access and identification</td>
                        <td className="py-3">Supabase PostgreSQL</td>
                      </tr>
                      <tr className="border-b border-neutral-100 dark:border-neutral-800">
                        <td className="py-3 pr-4">Password hash or Google identity</td>
                        <td className="py-3 pr-4">Sign-in</td>
                        <td className="py-3">Supabase PostgreSQL</td>
                      </tr>
                      <tr className="border-b border-neutral-100 dark:border-neutral-800">
                        <td className="py-3 pr-4">Transactions, loans, repayments, budgets and savings</td>
                        <td className="py-3 pr-4">Provide and export your finance tools</td>
                        <td className="py-3">Supabase PostgreSQL and optional browser queue</td>
                      </tr>
                      <tr className="border-b border-neutral-100 dark:border-neutral-800">
                        <td className="py-3 pr-4">Reminder preferences and delivery records</td>
                        <td className="py-3 pr-4">In-app and email reminders you enable</td>
                        <td className="py-3">Supabase PostgreSQL and Resend for email delivery</td>
                      </tr>
                      <tr>
                        <td className="py-3 pr-4">Shared statement details</td>
                        <td className="py-3 pr-4">Read-only statement links</td>
                        <td className="py-3">Supabase PostgreSQL until expiry or revocation</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <div className="mt-8 divide-y divide-neutral-200 dark:divide-neutral-800">
              {document.sections.map((section) => (
                <section id={section.id} key={section.id} className="scroll-mt-8 py-6">
                  <h2 className="text-xl font-semibold">{section.title}</h2>
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph} className="mt-3 text-sm leading-7 text-neutral-600 dark:text-neutral-300">
                      {paragraph}
                    </p>
                  ))}
                </section>
              ))}
            </div>
          </article>
        </div>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
          <a
            href="/login"
            className="inline-flex min-h-10 items-center gap-2 font-medium text-pink-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-pink-400"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back to sign in
          </a>
          <a
            href={otherPath}
            className="min-h-10 py-2 text-neutral-600 hover:text-pink-700 hover:underline dark:text-neutral-300"
          >
            {otherLabel}
          </a>
        </footer>
      </div>
    </main>
  );
}

export function PrivacyPolicyPage() {
  return <LegalPage legalDocument={privacyPolicy} />;
}

export function TermsOfServicePage() {
  return <LegalPage legalDocument={termsOfService} />;
}
