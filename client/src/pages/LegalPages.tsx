import { ArrowLeft } from 'lucide-react';

type LegalSection = {
  title: string;
  content: string;
};

const privacySections: LegalSection[] = [
  {
    title: 'Who operates EndorFin',
    content:
      'Before publication, identify the legal entity responsible for EndorFin, its registered address, and a monitored privacy contact. Confirm the applicable jurisdictions.',
  },
  {
    title: 'Information involved',
    content:
      'Document the information the service actually processes, how it is obtained, which fields are optional, and whether any sensitive or financial information is involved. Verify this inventory against the production service.',
  },
  {
    title: 'CSV statement imports',
    content:
      'CSV, TSV, and text statements are parsed entirely in your browser. The original file and its file name are never uploaded or stored. Statement row contents stay on your device until you confirm Import; then only the selected, normalized income and expense rows are sent to EndorFin. The service stores the resulting transactions and import metadata needed for duplicate protection and undo, not the original file. Optional saved column mappings contain column choices only and remain in this browser’s local storage.',
  },
  {
    title: 'Purposes and legal basis',
    content:
      'For each verified use of information, state its purpose and the applicable legal basis where required. Do not publish purposes or legal bases that have not been confirmed.',
  },
  {
    title: 'Service providers and sharing',
    content:
      'List the hosting, authentication, analytics, communication, and other providers that receive information, if any. Confirm their roles, locations, and the safeguards that apply.',
  },
  {
    title: 'Retention and deletion',
    content:
      'Specify retention periods or the criteria used to set them, including what happens to backups and records when an account is closed. Confirm that the stated process matches actual operations.',
  },
  {
    title: 'Choices and privacy requests',
    content:
      'Describe the privacy choices and rights available in each relevant jurisdiction, how people can submit a request, and how to contact the appropriate privacy representative.',
  },
  {
    title: 'Security and policy updates',
    content:
      'Have the operator and counsel review any description of security practices. Add the policy version, effective date, and a process for notifying people about material changes.',
  },
];

const termsSections: LegalSection[] = [
  {
    title: 'Provider and applicability',
    content:
      'Identify the legal entity providing EndorFin, the people and locations these terms cover, the effective date, and any mandatory consumer protections that apply.',
  },
  {
    title: 'Accounts and access',
    content:
      'Document verified eligibility requirements, account creation and security responsibilities, and the process for recovering or closing an account.',
  },
  {
    title: 'Your information and records',
    content:
      'Explain how people may enter, access, export, correct, and delete their records. Confirm any limits and align this section with the final Privacy Policy and the service’s real capabilities.',
  },
  {
    title: 'Permitted use and external services',
    content:
      'Define permitted and prohibited uses based on the product, and identify any external services or terms that genuinely apply. Do not include restrictions or integrations that have not been verified.',
  },
  {
    title: 'Availability and changes',
    content:
      'Have the operator specify how service changes, interruptions, account restrictions, and termination are handled, including any notice or transition commitments.',
  },
  {
    title: 'Disclaimers, liability, and disputes',
    content:
      'Qualified counsel must draft and review any service disclaimers, liability provisions, dispute process, governing law, and venue for the applicable jurisdictions.',
  },
  {
    title: 'Contact and updates',
    content:
      'Provide a monitored contact for questions about these terms. Record the version and effective date and explain how updates will be communicated.',
  },
];

function LegalPage({
  title,
  summary,
  sections,
  otherPath,
  otherLabel,
}: {
  title: string;
  summary: string;
  sections: LegalSection[];
  otherPath: string;
  otherLabel: string;
}) {
  return (
    <main className="min-h-[100dvh] bg-neutral-50 px-4 py-8 dark:bg-neutral-950 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <a
            href="/login"
            className="text-lg font-semibold tracking-tight text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-100"
          >
            Endor<span className="text-pink-600 dark:text-pink-400">Fin</span>
          </a>
          <nav aria-label="Legal pages" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <a
              href="/privacy-policy"
              className="text-neutral-600 hover:text-pink-700 hover:underline dark:text-neutral-300"
            >
              Privacy Policy
            </a>
            <a
              href="/terms-of-service"
              className="text-neutral-600 hover:text-pink-700 hover:underline dark:text-neutral-300"
            >
              Terms of Service
            </a>
          </nav>
        </header>

        <article className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 sm:p-9">
          <p className="inline-flex rounded-full bg-pink-50 px-3 py-1 text-xs font-semibold text-pink-700 dark:bg-pink-500/10 dark:text-pink-300">
            Draft — requires legal review
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100 sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600 dark:text-neutral-300 sm:text-base">{summary}</p>
          <div
            role="note"
            className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950 dark:border-amber-700/60 dark:bg-amber-500/10 dark:text-amber-100"
          >
            This is a working draft, not an operative policy or agreement. The prompts below must be completed and
            checked against EndorFin’s actual practices by the service operator and qualified counsel before
            publication.
          </div>

          <div className="mt-8 divide-y divide-neutral-200 dark:divide-neutral-800">
            {sections.map((section) => (
              <section key={section.title} className="py-5 first:pt-0 last:pb-0">
                <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">{section.title}</h2>
                <p className="mt-2 text-sm leading-6 text-neutral-600 dark:text-neutral-300">{section.content}</p>
              </section>
            ))}
          </div>
        </article>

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
            className="min-h-10 py-2 text-neutral-600 hover:text-pink-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-300"
          >
            {otherLabel}
          </a>
        </footer>
      </div>
    </main>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      summary="A review draft outlining the information and operational details the EndorFin operator must verify before publishing a privacy policy."
      sections={privacySections}
      otherPath="/terms-of-service"
      otherLabel="Read the Terms of Service"
    />
  );
}

export function TermsOfServicePage() {
  return (
    <LegalPage
      title="Terms of Service"
      summary="A review draft outlining the service and legal details the EndorFin operator must confirm before publishing terms."
      sections={termsSections}
      otherPath="/privacy-policy"
      otherLabel="Read the Privacy Policy"
    />
  );
}
