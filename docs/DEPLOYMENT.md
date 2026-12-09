# Production deployment

## Architecture and request flow

```mermaid
flowchart LR
  Browser["Browser / installed PWA"]
  Vercel["Vercel: React SPA and /api/* rewrite"]
  Render["Render: Fastify API"]
  Supabase["Supabase PostgreSQL Session pooler :5432"]
  Worker["Render reminder worker / scheduled demo cleanup"]
  Sentry["Sentry: client and server errors"]

  Browser -->|"HTML, JS, CSS, service worker"| Vercel
  Browser -->|"same-origin /api/* with HttpOnly cookies"| Vercel
  Vercel -->|"rewrite to Render API"| Render
  Render -->|"Prisma and pg-boss over TLS"| Supabase
  Worker -->|"Prisma cleanup / pg-boss"| Supabase
  Browser -. "error events" .-> Sentry
  Render -. "error events" .-> Sentry
```

The browser uses only the Vercel origin. Vercel rewrites `/api/*` to Render, so session cookies are first-party from the browser's perspective. The API still validates the configured `WEB_ORIGIN`; set it to the exact Vercel production origin. OAuth starts and finishes through `/api/v1/auth/google` and `/api/v1/auth/google/callback` on that same origin.

## Supabase database

Create a Supabase project and use its **Session pooler** connection string on port `5432` for `DATABASE_URL`. Do not use the Transaction pooler (normally port `6543`). Use the same Session pooler URL for the Fastify application, the Render pre-deploy migration, and pg-boss.

Use `sslmode=require` to require TLS, and include Prisma's strict certificate settings so both Prisma Client and `prisma migrate deploy` verify the Supabase CA. The CA path is relative to the schema directory, `server/prisma/`:

```text
postgresql://postgres.<project-ref>:<encoded-password>@<session-pooler-host>:5432/postgres?schema=public&sslmode=require&sslaccept=strict&sslrootcert=../certs/supabase-ca.crt
```

Place the Supabase CA certificate at `server/certs/supabase-ca.crt`; Docker copies it to `/app/server/certs/supabase-ca.crt`. The Render blueprint currently uses its native Node runtime, so it sets `NODE_EXTRA_CA_CERTS` to `/opt/render/project/src/server/certs/supabase-ca.crt` (the source checkout path), not the Docker-only `/app` path. Prisma uses its own `sslaccept=strict` and `sslrootcert` URL settings because its native query engine does not use Node's extra CA store. Encode reserved characters in the password. Render runs `prisma migrate deploy` before deploying the API. Apply changes through reviewed Prisma migrations; do not run `prisma migrate dev` against production.

## Service environment

Set values in the hosting provider's environment settings; never commit production values. The `render.yaml` entries intentionally declare names without values.

| Service                     | Variable                                                          | Required value / purpose                                                                                                        |
| --------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Render API and cleanup cron | `DATABASE_URL`                                                    | Supabase Session pooler on port 5432; include `sslmode=require`.                                                                |
| Render API                  | `NODE_EXTRA_CA_CERTS`                                             | `/opt/render/project/src/server/certs/supabase-ca.crt`; Render's native Node runtime reads the CA from the source checkout.     |
| Render API and cleanup cron | `NODE_ENV`                                                        | `production`.                                                                                                                   |
| Render API and cleanup cron | `HOST`, `PORT`                                                    | `0.0.0.0`; use Render's assigned `PORT` (the app defaults to 3000 locally).                                                     |
| Render API and cleanup cron | `WEB_ORIGIN`                                                      | Exact HTTPS origin of the Vercel production site, no path or trailing slash.                                                    |
| Render API and cleanup cron | `COOKIE_SECURE`                                                   | Must be `true`; startup validation rejects production otherwise.                                                                |
| Render API and cleanup cron | `ACCESS_TOKEN_SECRET`                                             | Private random secret of at least 32 characters.                                                                                |
| Render API and cleanup cron | `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_DAYS`                          | Optional; defaults are `10m` and `14`.                                                                                          |
| Render API and cleanup cron | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Optional OAuth configuration; set the ID and secret together. The callback must be `${WEB_ORIGIN}/api/v1/auth/google/callback`. |
| Render API and cleanup cron | `EMAIL_API_KEY`, `EMAIL_FROM`                                     | Optional Resend configuration; set both or neither. Demo accounts cannot send reminders.                                        |
| Render API and cleanup cron | `REMINDERS_WORKER_ENABLED`                                        | `true` to enable the pg-boss reminder worker; otherwise `false`.                                                                |
| Render API and cleanup cron | `SENTRY_DSN`                                                      | Server-side Sentry DSN; required in production.                                                                                 |
| Render API build            | `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`               | Sentry source-map upload credentials and server project identifier.                                                             |
| Vercel production build     | `VITE_SENTRY_DSN`                                                 | Client-side Sentry DSN.                                                                                                         |
| Vercel production build     | `VITE_SENTRY_TEST_ENABLED`                                        | Optional; set to `true` temporarily to enable the `/__sentry-test` client error route, then unset it.                           |
| Vercel production build     | `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_CLIENT_PROJECT`        | Enables the Vite Sentry plugin to upload client source maps.                                                                    |
| Vercel production build     | `VITE_API_PROXY_TARGET`                                           | Not needed in production; used only by local Vite dev/preview servers.                                                          |

The Render cleanup cron uses the same production database and authentication environment group as the API. It runs hourly and removes expired demo accounts. The API's `/health` endpoint is a liveness probe; `/ready` and `/health/ready` also check database connectivity and report the reminder worker state (`disabled`, `starting`, `running`, `retrying`, or `stopped`). A worker startup error is reported to Sentry and retried with exponential backoff up to 60 seconds; it does not prevent the API from starting or make readiness fail.

For local Docker Compose, `.env.example` also defines `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `PG_PORT` for the local database; `TEST_DATABASE_URL` for isolated integration/E2E tests; `SEED_USER_EMAIL` and `SEED_USER_PASSWORD` for the manual seed; and `VITE_API_PROXY_TARGET` for the local Vite proxy. Local development uses `NODE_ENV=development`, `WEB_ORIGIN=http://localhost:5173`, and `COOKIE_SECURE=false`. Optional local OAuth, email, reminders, and Sentry values use the same names as the production table.

## Vercel and Render setup

1. Create the Render API web service from `render.yaml`, set the environment values above, and note the service's public hostname.
2. Update the API destination in [`vercel.json`](../vercel.json) to that exact Render hostname if it differs from `https://endorfin-api.onrender.com`.
3. Import the repository into Vercel with the repository root as the project root. The config builds `client/dist`, applies SPA fallback, and rewrites `/api/*` to Render.
4. Configure Vercel project variables for `VITE_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_CLIENT_PROJECT` so preview/production builds can upload maps. Keep the token secret.
5. Add `https://<your-vercel-domain>` as the production `WEB_ORIGIN` in Render.
6. If Google sign-in is enabled, register `https://<your-vercel-domain>/api/v1/auth/google/callback` as the exact authorized redirect URI in Google Cloud Console. Do not register the Render callback URL: the browser returns through Vercel's same-origin rewrite.
7. Verify `/health`, `/ready`, registration/login, cookie persistence, and Google OAuth (if enabled) on the deployed domain.

The Vercel rewrite target is the only API host the browser should use. Do not change the app back to direct browser-to-Render API calls; that would make cookie behavior cross-site.

## GitHub Actions and deployments

The `CI` workflow runs on pushes and pull requests. It uses a PostgreSQL service, runs lint, formatting, type checks, unit/integration tests, builds, Playwright flows (including axe), and Lighthouse CI budgets. CI does not need production secrets.

The `Deploy` workflow starts only after a successful `CI` workflow run on `main`. Configure these GitHub repository secrets:

| Secret                                               | Purpose                                                                          |
| ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| `RENDER_DEPLOY_HOOK_URL`                             | Triggers the Render API deployment.                                              |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Deploys the Vercel production project.                                           |
| `SENTRY_AUTH_TOKEN`, `VITE_SENTRY_DSN`               | Uploads client source maps and enables client reporting during production build. |

Configure these GitHub repository variables:

| Variable                              | Purpose                                                               |
| ------------------------------------- | --------------------------------------------------------------------- |
| `SENTRY_ORG`, `SENTRY_CLIENT_PROJECT` | Select the Sentry organization and client project for the Vite build. |

Render also needs `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` (the server project) to upload server source maps during its build. Vercel's Git integration may remain enabled for PR preview deployments, but disable automatic production deployments so production is deployed only by the gated workflow.

## Local production-like checks

Use the local Compose PostgreSQL service and provide both `DATABASE_URL` and a separate `TEST_DATABASE_URL` in `.env`. Then run:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run audit:lighthouse
```

`npm run test:e2e` and Lighthouse use the test database and start the built client preview plus API locally. The small Autocannon script is restricted to loopback targets; start the API and run `npm run loadtest` to measure its read endpoints. The report in [`PERFORMANCE.md`](./PERFORMANCE.md) must be updated from actual output, not estimates.
