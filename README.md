# EndorFin

> Know who owes you, who you owe, and where your money goes. A personal finance tracker for informal loans, budgets and savings goals, built as an offline-first PWA.

[![CI](https://github.com/anuragnibhamishra/endorfin/actions/workflows/ci.yml/badge.svg)](https://github.com/anuragnibhamishra/endorfin/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-d6247a)](https://endorfin-blue.vercel.app)

**[Live demo](https://endorfin-blue.vercel.app)** · **[Case study](docs/CASE_STUDY.md)** · **[Key decisions](docs/DECISIONS.md)** · **[Report an issue](https://github.com/anuragnibhamishra/endorfin/issues)**

<p align="center">
  <img src="docs/images/dashboardPageDark.png" alt="EndorFin dashboard in dark mode showing net position, receivables, payables, income vs expenses and spending by category" width="100%">
</p>

## Why I built it

Most expense apps track spending and stop there. My real finances also include money I have lent to friends, money I have borrowed from family, interest that quietly accumulates, and savings goals I keep forgetting about.

I built EndorFin to put all of that in one place so I can hold myself accountable: what I owe, what I am owed, whether I am sticking to my budgets, and how close I am to my goals. I use it for my own money.

## Try it

1. Open the **[live demo](https://endorfin-blue.vercel.app)** and click **Try demo**. You get a temporary account filled with sample data, no signup needed. Please do not enter real personal or financial information in a demo account.
2. Or create an account with email and password, or continue with Google.
3. On a phone, use your browser's **Add to Home Screen** option to install it as an app.

The app runs on free hosting tiers, so the first request after a quiet period can take up to a minute while the server wakes up.

## Features

**Lending and borrowing**

- Record money lent and money borrowed per person, with optional simple or compound interest
- Partial repayments, with principal and interest tracked separately
- Outstanding balance, accrued interest and status (for example "Partially paid") for every loan
- Per-person details page with the full repayment history
- Shareable loan statements: read-only links that can expire and be revoked

**Budgets and savings**

- Monthly budget per category with on-track, near-limit and over-budget states
- Savings goals with target dates, progress, monthly amount needed, deposits, withdrawals and history

**Transactions and dashboard**

- One transaction list for expenses, income, loans, repayments and savings, with search, type, category and date filters
- Import income and expense transactions from CSV, TSV or text statements with a browser-only three-step review wizard, duplicate checks and undo
- Dashboard with net position, receivables, payables, net interest, income vs expenses and spending by category
- Upcoming reminders for dues

**Offline-first PWA**

- Installable, with an app shell that loads without a connection
- Changes made offline are queued locally and replayed in order when the connection returns
- Light and dark themes

**Accounts and security**

- Email and password sign-in (Argon2id), plus optional Google sign-in
- Sessions with short-lived access cookies and rotating refresh cookies, revocable on logout
- Every record belongs to one user and is only ever returned to that user

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/loginPage.png" alt="Login page with email, password, demo and Google options"><br><sub><b>Sign in</b>: email, Google, or one-click demo</sub></td>
    <td width="50%"><img src="docs/images/dashboardPageLight.png" alt="Dashboard in light mode"><br><sub><b>Dashboard</b> in light mode</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/lentPage.png" alt="Money lent page listing borrowers, principal, interest and status"><br><sub><b>Money lent</b>: principal, interest, outstanding and status per person</sub></td>
    <td width="50%"><img src="docs/images/counterPartyDetails.png" alt="Counterparty details page with loan and repayment history"><br><sub><b>Counterparty details</b>: every loan and repayment with one person</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/borrowPage.png" alt="Money borrowed page listing lenders, interest due and repayments"><br><sub><b>Money borrowed</b>: what you owe, interest due and repayments</sub></td>
    <td width="50%"><img src="docs/images/loanStatement.png" alt="Shareable read-only loan statement"><br><sub><b>Loan statement</b>: shareable, read-only, expiring link</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/savingsPage.png" alt="Savings goals with progress bars and deposit history"><br><sub><b>Savings goals</b>: progress, pace and history</sub></td>
    <td width="50%"><img src="docs/images/transactionPage.png" alt="Transactions list with search and filters"><br><sub><b>Transactions</b>: everything in one filterable list</sub></td>
  </tr>
</table>

## How it works

```mermaid
flowchart LR
  B["Browser<br/>React PWA, service worker, offline outbox"] -->|HTTPS| V["Vercel<br/>static app + /api rewrite"]
  V -->|"/api/*"| R["Render<br/>Fastify API + reminder worker"]
  R -->|"Prisma, verified TLS"| S[("Supabase<br/>PostgreSQL")]
  R --> G["Google OAuth"]
  R --> M["Email provider"]
  B -.errors.-> T["Sentry"]
  R -.errors.-> T
```

The browser only ever talks to one origin. Vercel serves the static app and proxies `/api/*` to the API on Render, which keeps the auth cookies first-party and avoids cross-site cookie problems.

**Offline sync**

```mermaid
sequenceDiagram
  participant U as User
  participant A as App
  participant O as Local outbox
  participant S as API
  U->>A: Add an expense while offline
  A->>O: Queue the change with a client-generated ID
  A-->>U: Show it immediately
  Note over A,S: Connection returns
  A->>S: Replay queued changes in order
  S-->>A: Confirm each change
  A->>O: Clear synced items
```

## Tech stack

| Area                    | Tools                                                                  |
| ----------------------- | ---------------------------------------------------------------------- |
| Frontend                | React, TypeScript, Vite, Tailwind CSS, TanStack Query, Recharts        |
| Backend                 | Node.js, Fastify, Prisma, PostgreSQL, Zod, pg-boss (job scheduling)    |
| Auth                    | Argon2id, HttpOnly access and rotating refresh cookies, Google OAuth   |
| Testing and quality     | Vitest, Supertest, Playwright, axe-core, Lighthouse CI, GitHub Actions |
| Delivery and operations | Docker, Vercel, Render, Supabase, Sentry, structured JSON logging      |

The repository is an npm workspaces monorepo: `client/`, `server/` and `shared/` (types and schemas used by both sides).

## Engineering highlights

- **Money is stored as integer paise** (`BIGINT`), never floating point, so totals never drift.
- **Interest is computed, not stored.** Balances and accrued interest come from tested pure functions over loan and repayment events.
- **User isolation is tested.** An integration test proves that another user's records are hidden from reads, updates, deletes, feeds and app data.
- **Offline writes are replayed safely.** A local outbox with client-generated IDs lets the app queue changes without creating duplicates when it reconnects.
- **The server refuses to start with unsafe configuration.** Environment variables are validated at startup, and production rejects an insecure origin, cookie or database setting.
- **The database connection is verified, not trusted blindly.** Production pins Supabase's CA certificate instead of switching certificate checks off.
- **Defence in depth.** Origin checks, rate limiting on auth routes, Helmet, a strict Content-Security-Policy, and revocable sessions.
- **Observable in production.** Sentry on client and server, request IDs in structured logs, and health and readiness endpoints.

The reasoning behind the main choices is written up in [docs/DECISIONS.md](docs/DECISIONS.md), and the story of building and deploying it is in [docs/CASE_STUDY.md](docs/CASE_STUDY.md).

## Testing and quality

Everything below runs in GitHub Actions on every push.

| Check                          | What it covers                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck                      | Strict TypeScript across client, server and shared code                                                                                        |
| Unit and integration tests     | Domain logic (interest, balances, budgets) and the API against a real PostgreSQL test database, including authentication and cross-user access |
| End-to-end tests (Playwright)  | Sign up and log in, record a loan and a repayment, budget over-limit state, demo mode, offline queue and sync, installable PWA                 |
| Accessibility                  | axe-core checks for serious and critical violations                                                                                            |
| Performance and best practices | Lighthouse CI against a production build                                                                                                       |

```bash
npm run typecheck        # client and server
npm run test:server      # migrates the test database and runs integration tests
npm run test:e2e         # server tests, then Playwright end-to-end tests
npm run audit:lighthouse # Lighthouse CI
```

## Run locally

**Requirements:** Node.js 22 and Docker.

```bash
git clone https://github.com/anuragnibhamishra/endorfin.git
cd endorfin

cp .env.example .env     # Windows PowerShell: Copy-Item .env.example .env
docker compose up -d     # local PostgreSQL
npm ci
npm run db:deploy --workspace @endorfin/server
```

Then start the API and the web app in two terminals:

```bash
npm run dev --workspace @endorfin/server   # API on http://localhost:3000
npm run dev --workspace @endorfin/client   # app on http://localhost:5173
```

Google sign-in, email reminders and Sentry are optional locally: leave their variables empty and the rest of the app works. A seed script (`server/prisma/seed.ts`) can fill an account with realistic sample data.

<details>
<summary><b>Environment variables</b> (<code>.env.example</code> is the source of truth)</summary>

| Variable                                                                     | Purpose                                                                                                                                   |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `PG_PORT`               | Settings for the local Docker Compose PostgreSQL                                                                                          |
| `DATABASE_URL`                                                               | PostgreSQL connection string used by Prisma and the job worker. In production: the Supabase Session pooler on port 5432 with verified TLS |
| `TEST_DATABASE_URL`                                                          | Separate database used by the integration tests                                                                                           |
| `PORT`, `HOST`                                                               | Where the API listens                                                                                                                     |
| `WEB_ORIGIN`                                                                 | The browser origin allowed to call the API. In production it must be an HTTPS origin without a path                                       |
| `COOKIE_SECURE`                                                              | `true` in production so auth cookies are only sent over HTTPS                                                                             |
| `ACCESS_TOKEN_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_DAYS`              | Signing secret (at least 32 characters) and lifetimes for session tokens                                                                  |
| `VITE_API_PROXY_TARGET`                                                      | Where the dev and preview servers proxy `/api`                                                                                            |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`            | Optional Google sign-in                                                                                                                   |
| `EMAIL_API_KEY`, `EMAIL_FROM`                                                | Optional email delivery for reminders                                                                                                     |
| `REMINDERS_WORKER_ENABLED`                                                   | Turns the reminder job worker on or off                                                                                                   |
| `SENTRY_DSN`                                                                 | Error reporting (required in production)                                                                                                  |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_CLIENT_PROJECT`, `SENTRY_RELEASE` | Optional build-time source map upload                                                                                                     |
| `SEED_USER_EMAIL`, `SEED_USER_PASSWORD`                                      | Used by the seed script                                                                                                                   |
| `NODE_EXTRA_CA_CERTS`                                                        | Path to the database CA certificate in production                                                                                         |

Never commit a real `.env` file. Production secrets live only in the hosting dashboards.

</details>

## Project structure

```text
.
├── client/          React PWA (Vite), service worker, Playwright tests
├── server/          Fastify API, Prisma schema and migrations, integration tests
├── shared/          Types and Zod schemas shared by client and server
├── scripts/         Test stack launcher and tooling
├── docs/            Case study, key decisions and screenshots
├── .github/workflows/   CI pipeline
├── Dockerfile       Multi-stage image for the API
└── vercel.json      SPA fallback, /api rewrite and security headers
```

## Deployment

| Piece      | Where               | Notes                                                                                                                 |
| ---------- | ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Frontend   | Vercel              | Static build; `vercel.json` proxies `/api/*` to the API and sets security headers including a Content-Security-Policy |
| API        | Render (Docker)     | Multi-stage image; health check at `/health`; configuration validated at startup                                      |
| Database   | Supabase PostgreSQL | Session pooler connection with certificate verification; migrations applied with `prisma migrate deploy`              |
| Monitoring | Sentry              | Errors from both client and server                                                                                    |

## Known limitations

- Free hosting: the API sleeps when idle, so the first request after a quiet period is slow.
- Email reminders use a provider test sender, so emails reach verified recipients only until a sending domain is configured. In-app notifications always work.
- Demo accounts are temporary and meant only for trying the app.

## Ideas for what's next

- Recurring transactions
- CSV and bank statement import
- Natural-language expense entry, for example "lunch 540 upi yesterday"
- A custom sending domain for reminder emails

## Author

Built by **[Anurag Mishra](https://github.com/anuragnibhamishra)**. Feedback, bug reports and ideas are welcome through [GitHub Issues](https://github.com/anuragnibhamishra/endorfin/issues).
