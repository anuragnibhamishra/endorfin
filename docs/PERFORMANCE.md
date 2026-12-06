# Performance results

## Local API load test

Measured 2026-12-06 on Node v22.16.0, Windows x64, 8 logical CPUs. The API used the local E2E PostgreSQL database; Autocannon ran 5 concurrent connections for 10 seconds per endpoint. These are local development measurements, not production capacity claims.

| Read endpoint                     | Requests/s | Avg latency (ms) | p99 latency (ms) | Avg response (bytes) |
| --------------------------------- | ---------: | ---------------: | ---------------: | -------------------: |
| GET /api/v1/expenses              |     647.21 |             7.20 |            22.00 |                1,404 |
| GET /api/v1/transactions?limit=50 |     758.20 |             6.08 |            15.00 |                2,880 |
| GET /api/v1/app-data              |     259.61 |            18.77 |            35.00 |                2,415 |

## Lighthouse

Three Lighthouse runs against the local production preview on 2026-12-06 returned the same category scores:

| Performance | Accessibility | Best Practices | SEO |
| ----------: | ------------: | -------------: | --: |
|          94 |           100 |             96 |  91 |

The configured minimum is 90 for each category. Local Lighthouse reports are written to `.lighthouseci/` and are not uploaded to public storage.
