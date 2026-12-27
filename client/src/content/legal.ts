export type LegalOperator = {
  name: string;
  location: string;
  contactEmail: string;
  governingPlace: string;
};

export type LegalSection = {
  id: string;
  title: string;
  paragraphs: string[];
};

export type LegalDocument = {
  title: string;
  summary: string;
  shortVersion: string[];
  sections: LegalSection[];
};

export const operator: LegalOperator = {
  name: 'Anurag Mishra (individual developer)',
  location: 'India',
  contactEmail: 'anuragnibhamishra@gmail.com',
  governingPlace: 'Mumbai, Maharashtra, India',
};

export const legalMetadata = {
  lastUpdated: '2026-12-27',
  effectiveDate: '2026-12-27',
  version: '1.0',
};

export const privacyPolicy: LegalDocument = {
  title: 'Privacy Policy',
  summary: 'How EndorFin collects, uses and protects information in a personal finance tracker.',
  shortVersion: [
    'We use your account and finance data to provide EndorFin, not to advertise to you.',
    'We do not sell your personal or financial information.',
    'We use essential cookies and browser storage, with no advertising or analytics cookies.',
    'Shared loan statements are visible to anyone who has the valid link.',
    'You can export or erase your records, and you can request account deletion by email.',
  ],
  sections: [
    {
      id: 'who-we-are',
      title: 'Who we are',
      paragraphs: [
        'EndorFin is a personal and portfolio finance tracker operated by Anurag Mishra (individual developer), India.',
        'Contact us at ' + operator.contactEmail + ' for privacy or account requests.',
      ],
    },
    {
      id: 'what-we-collect',
      title: 'What we collect and why',
      paragraphs: [
        'We collect and store only information needed to operate the features you use. We use this information to provide the service, protect accounts and respond to requests.',
        'For email and password accounts, we store your email, display name and an Argon2id password hash. Google sign-in stores your email, display name and Google subject identity.',
        'What you enter may include transactions, loans and repayments, names of people involved in loans, budgets, savings goals and reminder preferences.',
      ],
    },
    {
      id: 'cookies-storage',
      title: 'Cookies and local storage',
      paragraphs: [
        'We use essential HttpOnly authentication cookies for access and refresh sessions. We do not use advertising or analytics cookies.',
        'Your browser stores theme and language choices, sidebar preferences and an offline queue for pending changes. Browser local storage may also hold account data used by the app.',
        'Refresh-session records store a hashed session token, family and expiry details, revocation status and last-used time. The app data model does not store refresh-session IP addresses or device details.',
      ],
    },
    {
      id: 'sharing',
      title: 'Who we share it with',
      paragraphs: [
        'We use Vercel for web hosting and request proxying, Render for API hosting, Supabase for PostgreSQL storage, Sentry for error monitoring, Google for optional sign-in, and Resend for optional reminder email.',
        'Sentry may receive error details, the page URL and browser or device information. Server logs use request IDs and do not record your financial entries.',
        'Your records are visible to the EndorFin account associated with them. Anyone with a valid public loan statement link can see the statement contents, including the counterparty name, amounts and repayments, until it expires or is revoked.',
        'We may share information if applicable law or a valid legal process requires it.',
      ],
    },
    {
      id: 'processing',
      title: 'Where information is processed',
      paragraphs: [
        'Provider data centres may be outside India. Your account and financial records may be processed in systems operated by our hosting and database providers.',
        'The Supabase database is configured in Singapore. Other providers may process information in the regions configured for their services.',
      ],
    },
    {
      id: 'retention',
      title: 'How long we keep it and how to delete it',
      paragraphs: [
        'We keep account records while your account is active. Demo accounts are temporary sample accounts; they expire after about 24 hours and an hourly cleanup job deletes them.',
        'You can edit or delete records in the app and download a JSON copy in Settings. Email ' +
          operator.contactEmail +
          ' to request account deletion. We aim to handle verified requests within about 30 days.',
        'Some deleted information may remain briefly in provider backups according to their backup schedules. Refresh-session records are removed or revoked according to session expiry and logout operations.',
      ],
    },
    {
      id: 'choices-rights',
      title: 'Your choices and rights',
      paragraphs: [
        'You may access, correct or export your records and erase supported in-app data. You may withdraw optional consent, such as email reminders, through Settings.',
        'Where applicable Indian data protection law applies, including the Digital Personal Data Protection Act, 2023, you may request access, correction or erasure and withdraw consent. You may complain to the relevant authority where applicable law provides that right.',
      ],
    },
    {
      id: 'security',
      title: 'Security',
      paragraphs: [
        'We use HTTPS, Argon2id password hashing, HttpOnly cookies and verified TLS for the database connection. Records are separated per account.',
        'No system is perfectly secure. Please use a unique password and protect access to your email and devices.',
      ],
    },
    {
      id: 'children',
      title: 'Children',
      paragraphs: [
        'EndorFin is for people aged 18 or older. We do not intend to collect information from children under 18.',
      ],
    },
    {
      id: 'changes',
      title: 'Changes',
      paragraphs: [
        'We may update this policy when our features or practices change. We will update the version and date at the top and, where appropriate, provide notice in the app.',
      ],
    },
    {
      id: 'contact',
      title: 'Contact and grievance',
      paragraphs: ['Contact: ' + operator.contactEmail, 'Grievance & governing authority: ' + operator.governingPlace],
    },
  ],
};

export const termsOfService: LegalDocument = {
  title: 'Terms of Service',
  summary: 'The basic rules for using EndorFin and for the information and calculations you enter.',
  shortVersion: [
    'You must be 18 or older and keep your account details safe.',
    'You own your data and are responsible for information you enter, including other people’s names.',
    'EndorFin is a tracker, not a bank or financial adviser.',
    'The service is provided as a free personal project and may be slow or interrupted.',
    'Export important data regularly and use the app only for lawful, appropriate purposes.',
  ],
  sections: [
    {
      id: 'who-may-use',
      title: 'Who can use EndorFin and account rules',
      paragraphs: [
        'You must be at least 18 years old to use EndorFin. You are responsible for keeping your password and device access safe.',
      ],
    },
    {
      id: 'your-information',
      title: 'Your information',
      paragraphs: [
        'You own the data you enter. You are responsible for it, including names and financial information about people you lend to or borrow from. Export important data regularly from Settings.',
      ],
    },
    {
      id: 'not-advice',
      title: 'What EndorFin is not',
      paragraphs: [
        'EndorFin is not a bank, lender, financial adviser, legal adviser or tax adviser. It does not provide financial, legal or tax advice and does not process payments or connect to bank accounts.',
        'Interest figures are calculations for your own tracking and may be wrong. Loan statements are created by users. EndorFin does not verify them and is not a party to any loan.',
      ],
    },
    {
      id: 'acceptable-use',
      title: 'Acceptable use',
      paragraphs: [
        'Use EndorFin lawfully and only for appropriate personal tracking. Do not misuse accounts, access another person’s data, interfere with the service or upload harmful content.',
      ],
    },
    {
      id: 'demo-accounts',
      title: 'Demo accounts',
      paragraphs: [
        'Demo accounts contain temporary sample data. They expire after about 24 hours. Do not enter real personal or financial information into a demo account.',
      ],
    },
    {
      id: 'availability',
      title: 'Availability',
      paragraphs: [
        'EndorFin is free and runs on hosting that may be slow, paused or changed. The service may be unavailable because of maintenance, hosting limits or outages.',
        'The service is provided “as is.” Export your data and keep independent records; we do not promise uninterrupted availability or that every calculation or statement will be complete or accurate.',
      ],
    },
    {
      id: 'ending-use',
      title: 'Suspension and ending use',
      paragraphs: [
        'We may restrict or end access if use materially threatens the service, another person or applicable law. You may stop using EndorFin at any time and may ask for account deletion by email.',
      ],
    },
    {
      id: 'liability',
      title: 'Liability',
      paragraphs: [
        'To the extent permitted by law, our liability arising from use of EndorFin is limited. This does not remove rights or protections that cannot be waived under applicable law.',
      ],
    },
    {
      id: 'governing-law',
      title: 'Governing law',
      paragraphs: [
        'Indian law governs these terms. Subject to applicable law, disputes are subject to the courts in ' +
          operator.governingPlace +
          '.',
      ],
    },
    {
      id: 'changes-notice',
      title: 'Changes and notice',
      paragraphs: [
        'We may update these terms when the service or rules change. We will update the version and date and may provide notice in the app where appropriate.',
      ],
    },
    { id: 'terms-contact', title: 'Contact', paragraphs: ['Contact: ' + operator.contactEmail] },
  ],
};
