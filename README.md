# EndorFin

[![CI](https://github.com/OWNER/REPOSITORY/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/REPOSITORY/actions/workflows/ci.yml)
[![Deploy](https://github.com/OWNER/REPOSITORY/actions/workflows/deploy.yml/badge.svg)](https://github.com/OWNER/REPOSITORY/actions/workflows/deploy.yml)

A personal finance tracker for loans, repayments, expenses, budgets, savings goals and transactions. The React client talks to a user-scoped Fastify API backed by PostgreSQL.

Stack: React 18 · TypeScript · Vite · Tailwind CSS 3 · TanStack Query · Zod · Recharts · Fastify · Prisma · PostgreSQL.

Replace `OWNER/REPOSITORY` in the badges with the GitHub repository coordinates.

## Screenshots

| Dashboard                                                  | Loans                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------ |
| _Screenshot placeholder: `docs/screenshots/dashboard.png`_ | _Screenshot placeholder: `docs/screenshots/loans.png`_ |

| Expenses and budgets                                     | Mobile PWA                                              |
| -------------------------------------------------------- | ------------------------------------------------------- |
| _Screenshot placeholder: `docs/screenshots/budgets.png`_ | _Screenshot placeholder: `docs/screenshots/mobile.png`_ |

## Architecture

```mermaid
flowchart LR
  Browser["Browser / PWA"]
  Vercel["Vercel: React SPA and /api/* rewrite"]
  Render["Render: Fastify API"]
  Database["Supabase PostgreSQL Session pooler"]
  Jobs["pg-boss reminders and demo cleanup"]

  Browser -->|"SPA, service worker"| Vercel
  Browser -->|"/api/* with first-party session cookies"| Vercel
  Vercel -->|rewrite| Render
  Render -->|Prisma over TLS| Database
  Jobs -->|PostgreSQL| Database
```

In production the browser uses the Vercel origin for both the app and API requests. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for request flow, environment variables, OAuth redirects, provider setup, CI, and production deployment.

## Setup

Requires Node.js 22 and Docker Compose.

```bash
npm ci
Copy-Item .env.example .env
```

Before starting, replace `ACCESS_TOKEN_SECRET` with a private random value of at least 32 characters and set a private `SEED_USER_PASSWORD` of at least 12 characters in `.env`. Then start the database, API and web client with one command:

```bash
docker compose up --build
```

Google sign-in is optional. To enable it, create a Google OAuth 2.0 Web application credential, add its client ID and secret to `.env`, and register the exact redirect URI in Google Cloud Console (locally: `http://localhost:3000/api/v1/auth/google/callback`). A verified Google email matching an existing account links that Google identity to the existing account; otherwise a Google-only account is created.

The client is at `http://localhost:5173`, the API at `http://localhost:3000`, Swagger UI at `http://localhost:3000/docs`, and PostgreSQL at `localhost:55432`. After startup, load the configured demo account and realistic sample records with:

```bash
docker compose exec server npm run db:seed --workspace @endorfin/server
```

Scripts:

```bash
npm run build          # production client and server builds
npm run typecheck       # strict TypeScript checks
npm test                # client tests plus server integration tests
npm run test:client     # frontend-only tests
npm run test:server     # migrates and tests TEST_DATABASE_URL
npm run test:e2e        # Playwright against the local built client and API
npm run audit:lighthouse # Lighthouse budgets and report
npm run loadtest        # small local-only read endpoint load test
npm run metrics         # actual test, endpoint, and domain-line counts
npm run lint            # ESLint
npm run format          # Prettier
npm run format:check
```

Server integration tests require the Compose PostgreSQL service and its separate `endorfin_test` database. A fresh Compose database creates both application and test databases.

## Reminders

In-app reminders are stored per user and use the `Asia/Kolkata` timezone by default. The PostgreSQL-backed pg-boss worker is disabled by default; set `REMINDERS_WORKER_ENABLED=true` in `.env` and restart the server to enable scheduled scans. Scans run hourly so each user's due date is evaluated on their local calendar day; reminder and delivery uniqueness prevents duplicate notifications.

Email delivery is optional. Configure both `EMAIL_API_KEY` (Resend API key) and `EMAIL_FROM` in `.env`; the Settings page then enables the per-user email toggle. To run a scan manually:

```bash
docker compose exec server npm run reminders:run --workspace @endorfin/server
```

Routes use clean browser paths (`/dashboard`, `/lent`, `/borrowed`, `/expenses`, `/budgets`, `/savings`, `/transactions`, `/settings`). Vite development and preview servers use SPA fallback for direct nested-route loads; configure the same `index.html` fallback when deploying to another static host.

## Features

| Page                        | What it does                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dashboard                   | Totals lent/borrowed, receivables/payables, spending this month, savings, net interest, net position, income vs expenses (6 months), category breakdown, recent transactions, upcoming reminders |
| Money Lent / Money Borrowed | Add people, principal, date, interest rate and period; record principal and interest payments separately; per-loan details with payment history and a month-by-month interest ledger             |
| Expenses                    | Add/edit/delete, filter by category, date range and text                                                                                                                                         |
| Budgets                     | Monthly limit per category for any of the last 12 months, with On track / Near limit (80%+) / Over budget states                                                                                 |
| Savings                     | Goals with target and deadline, contributions and withdrawals, progress and suggested monthly amount                                                                                             |
| Transactions                | One history of everything, filter by type, category, date and search; edit or delete any row                                                                                                     |
| Settings                    | Display name, theme, JSON export/import, sample data, erase all                                                                                                                                  |

## How the numbers work

Nothing is stored as a running total. Balances, interest and status are recalculated from the records every time.

- Monetary values are stored as integer paise. Forms accept rupees and formatting converts paise back to rupees at the UI boundary.
- **Principal and interest are separate records.** A payment is either `principal` or `interest`. Principal payments reduce what is owed; interest payments never do.
- **Simple interest** accrues on the principal outstanding. When a principal payment is made, interest from that date runs on the smaller balance.
- **Interest period.** Enter the rate per month, quarter or year; it is converted to a monthly rate internally (12% per year = 1% per month).
- **Months** are calendar months from the start date (1 Jan → 1 Feb is one month). Leftover days count as a fraction of a 30-day month.
- **Monthly interest ledger.** Each month shows interest due; interest payments are applied to the oldest unpaid month first. The month in progress shows its full-month amount as the next payment.
- **Status.** _Paid_: no principal outstanding and interest settled (within 50 paise). _Overdue_: a completed month's interest is unpaid, or the principal due date has passed. _Partially paid_: some payments recorded. _Pending_: nothing recorded yet.
- **Receivables / payables** = outstanding principal + interest accrued but not yet paid.
- **Net position** = savings + receivables − payables.
- **Income vs expenses chart** includes interest received as income and interest paid as spending. The Expenses and Budgets pages only use expense entries.
- Income is recorded from **Transactions → Add income**.

## Data and privacy

User data is stored in PostgreSQL and every data query is scoped to the authenticated user. Monetary values are integer paise in the database; the API serializes PostgreSQL `BIGINT` paise as decimal strings, and the client validates and converts safe-range values at its API boundary. Use **Settings → Export** for a versioned JSON backup. A Phase 1 backup can be imported transactionally only into an empty account; relationships are checked and record IDs are remapped by the server.

The web manifest and service worker remain for the client shell; authenticated data operations require the API connection.

## Project structure

```
client/
  src/
    domain/                pure integer-paise financial calculations
    repositories.ts        repository contracts and API adapters
    schemas.ts             form and API response validation
    context/, hooks/       app state, auth, browser routing, delete flows
    components/, pages/    existing UI
shared/
  src/schemas.ts           shared backup, API and record Zod schemas
server/
  prisma/                  PostgreSQL schema, migrations and seed
  src/                     Fastify API and integration tests
  scripts/                 database-backed test runner
.github/workflows/ci.yml   lint, format, typecheck, test, and build
```

## Phase 4 documents

- [Deployment guide](docs/DEPLOYMENT.md)
- [Key decisions](docs/DECISIONS.md) (headings reserved for project-owner notes)
- [Case study skeleton](docs/CASE_STUDY.md)
- [Measured performance](docs/PERFORMANCE.md)
