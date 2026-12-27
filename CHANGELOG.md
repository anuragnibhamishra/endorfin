# Changelog

## Public experience and legal pages

- Removed the route-change scramble animation and added a reduced-motion-aware ledger-rule transition with staggered main-content posts.
- Replaced the bootstrap and session loaders with a shared inline-SVG balance-scale screen, cold-start guidance and retry states.
- Replaced the 404 page with a ledger-card design and pure edit-distance route suggestions.
- Added a neutral unavailable state for expired, revoked or invalid public statement links.
- Published typed Privacy Policy and Terms of Service content from a verified fact inventory and added public navigation links.
- Added the required registration checkbox and matching Google sign-in agreement text.
- Bumped the service worker cache to `endorfin-v2`.

## Phase 2 backend foundation

- Split the project into `client/`, `server/`, and `shared/` workspaces and added a Fastify/Prisma/PostgreSQL API.
- Added PostgreSQL migrations, `BIGINT` paise storage, user-scoped resource APIs, cursor-paginated transaction feeds, and consistent API errors.
- Added Argon2id email/password auth, HttpOnly access and rotating refresh cookies, session revocation, origin checks, auth rate limits, Helmet, CORS, and Swagger UI.
- Added API-backed repositories, protected login/register routes, automatic refresh handling, and empty-account-only transactional Phase 1 backup import.
- Added realistic opt-in seed data, Docker Compose startup, database-backed auth/isolation/import tests, and CI PostgreSQL service.
- Kept the custom History API router rather than introducing a second router; removed the unused React Router dependency.
- Updated Vite and Vitest to patched releases; Prisma CLI transitive advisories remain isolated to development tooling, while the production dependency audit is clean.
- Added optional Google OAuth with state, nonce, PKCE, verified-email account linking, and a Google sign-in option on the login/register page.
- Added a repository npm configuration so clean installs use the peer-dependency resolution mode already verified for this lockfile.

## Dashboard theme and routing

- Made the dashboard chart tooltip, axes, grid, values, bars, and hover states adapt to light and dark themes.
- Replaced hash URLs with History API paths, including back/forward support, direct nested-route fallback, and a not-found page.

## Phase 1 hardening

- Migrated stored money to integer paise with validated one-time legacy migration and paise-aware UI formatting.
- Extracted pure financial calculations and added focused tests for interest, repayments, budgets, net position, and migration.
- Added repository contracts, a LocalStorage adapter, TanStack Query fetching/mutations, and visible load/error states.
- Added Zod validation for forms, stored records, and backup import; improved the income/expense chart with axes, tooltips, and labels.
- Added JSON backup envelopes, ESLint, Prettier, and GitHub Actions CI.
