# EndorFin

> Personal finance tracker for the money people actually owe each other: lending, borrowing, interest, budgets and savings, built as an offline-first PWA.

![CI](https://github.com/anuragnibhamishra/endorfin/actions/workflows/ci.yml/badge.svg)

**[Live demo](https://endorfin-blue.vercel.app)** · **[Case study](docs/CASE_STUDY.md)** · **[Key decisions](docs/DECISIONS.md)** · **[2-min video](VIDEO_URL)**

![Dashboard](docs/images/dashboard.png)

## Why I built it

[2-3 honest sentences about your own accountability problem and why existing apps didn't fit.]

## Try it

Click **Try demo** for a pre-filled account. The free server may need up to a minute to wake on the first visit. Demo data is deleted after 24 hours; please don't enter real information.

## Features

- Money lent and borrowed with simple or compound interest and partial repayments
- Budgets with on-track / near-limit / over-budget states
- Savings goals with progress and deposit history
- Shareable, expiring loan statements (read-only link + PDF)
- Offline-first: add data without a connection, it syncs when you're back
- Reminders (in-app and email) for upcoming dues
- Email/password and Google sign-in, installable PWA
- [languages supported]

## Screenshots

| Dashboard                      | Budgets                      | Offline sync                 |
| ------------------------------ | ---------------------------- | ---------------------------- |
| ![](docs/images/dashboard.png) | ![](docs/images/budgets.png) | ![](docs/images/offline.png) |

## Architecture

```mermaid
flowchart LR
  U[Browser: React PWA, service worker, offline outbox] -->|HTTPS| V[Vercel: static app + /api rewrite]
  V -->|/api/*| R[Render: Fastify API + job worker]
  R -->|Prisma over verified TLS| S[(Supabase Postgres)]
  R --> E[Email provider]
  R --> G[Google OAuth]
  U -.errors.-> T[Sentry]
  R -.errors.-> T
```

## Tech stack

| Area     | Tools                                                                  |
| -------- | ---------------------------------------------------------------------- |
| Frontend | React, TypeScript, Vite, Tailwind, TanStack Query                      |
| Backend  | Fastify, Prisma, PostgreSQL, Zod, pg-boss                              |
| Auth     | Argon2id, rotating refresh sessions, Google OAuth                      |
| Quality  | Vitest, Supertest, Playwright, axe-core, Lighthouse CI, GitHub Actions |
| Ops      | Docker, Vercel, Render, Supabase, Sentry                               |

## Engineering highlights

- **Money as integer paise** (BIGINT): no floating-point drift.
- **Interest computed from events** by tested pure functions, never stored as derived totals.
- **User-scoped queries everywhere**, with an integration suite proving one user can't read, edit or delete another's data.
- **Idempotent offline outbox**: client-generated IDs and version checks prevent duplicates and silent overwrites.
- **Fail-fast config**: environment validated at startup; production refuses unsafe settings.
- **Verified TLS** to the database, with a pinned CA instead of disabling certificate checks.

## Testing & quality

| Check                    | Result                                                             |
| ------------------------ | ------------------------------------------------------------------ |
| Unit + integration tests | [N] passing                                                        |
| End-to-end (Playwright)  | [N] flows                                                          |
| Accessibility (axe)      | no serious/critical violations                                     |
| Lighthouse (mobile)      | Performance [x] · Accessibility [x] · Best Practices [x] · SEO [x] |

## Run locally

```bash
git clone https://github.com/anuragnibhamishra/endorfin.git && cd endorfin
cp .env.example .env        # fill in values, see table below
docker compose up -d        # PostgreSQL
npm ci
npm run db:deploy --workspace @endorfin/server
npm run dev
```

[Match every command to your real scripts.]

## Environment variables

| Variable                                                         | Purpose |
| ---------------------------------------------------------------- | ------- |
| [copy each row from `.env.example`, with a one-line description] |         |

## Deployment

Vercel (frontend, `/api` rewrite) → Render (Docker API) → Supabase (Postgres, session pooler). See `docs/DEPLOYMENT.md`.

## Known limitations

- Free-tier hosting: first request after idle can be slow.
- Reminder emails reach verified recipients only until a sending domain is configured.
- [anything else that's true]

## Roadmap

[3-4 honest next steps.]

## Author

[Anurag Mishra] · [LinkedIn] · [Email]
