import { config as loadDotEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

loadDotEnv({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../.env') });

const envSchema = z
  .object({
    DATABASE_URL: z.string().url(),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
    COOKIE_SECURE: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    ACCESS_TOKEN_SECRET: z.string().min(32),
    ACCESS_TOKEN_TTL: z.enum(['5m', '10m', '15m']).default('10m'),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(90).default(14),
    GOOGLE_CLIENT_ID: z.preprocess((value) => (value === '' ? undefined : value), z.string().min(1).optional()),
    GOOGLE_CLIENT_SECRET: z.preprocess((value) => (value === '' ? undefined : value), z.string().min(1).optional()),
    GOOGLE_REDIRECT_URI: z.string().url().default('http://localhost:3000/api/v1/auth/google/callback'),
    EMAIL_API_KEY: z.preprocess((value) => (value === '' ? undefined : value), z.string().min(1).optional()),
    EMAIL_FROM: z.preprocess((value) => (value === '' ? undefined : value), z.string().email().optional()),
    SENTRY_DSN: z.preprocess((value) => (value === '' ? undefined : value), z.string().url().optional()),
    REMINDERS_WORKER_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  })
  .superRefine((values, context) => {
    if (Boolean(values.GOOGLE_CLIENT_ID) !== Boolean(values.GOOGLE_CLIENT_SECRET)) {
      context.addIssue({
        code: 'custom',
        message: 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured together.',
        path: ['GOOGLE_CLIENT_SECRET'],
      });
    }
    if (Boolean(values.EMAIL_API_KEY) !== Boolean(values.EMAIL_FROM)) {
      context.addIssue({
        code: 'custom',
        message: 'EMAIL_API_KEY and EMAIL_FROM must be configured together.',
        path: ['EMAIL_FROM'],
      });
    }
    if (values.NODE_ENV === 'production') {
      if (!values.COOKIE_SECURE) {
        context.addIssue({
          code: 'custom',
          message: 'COOKIE_SECURE must be true in production.',
          path: ['COOKIE_SECURE'],
        });
      }

      const webOrigin = new URL(values.WEB_ORIGIN);
      if (webOrigin.protocol !== 'https:' || webOrigin.origin !== values.WEB_ORIGIN) {
        context.addIssue({
          code: 'custom',
          message: 'WEB_ORIGIN must be an HTTPS origin without a path in production.',
          path: ['WEB_ORIGIN'],
        });
      }

      const databaseUrl = new URL(values.DATABASE_URL);
      const databaseUrlIssues: string[] = [];
      if (databaseUrl.protocol !== 'postgres:' && databaseUrl.protocol !== 'postgresql:') {
        databaseUrlIssues.push('protocol must be postgres or postgresql');
      }
      if (!databaseUrl.hostname.endsWith('.pooler.supabase.com')) {
        databaseUrlIssues.push('host must be a Supabase Session pooler hostname ending in .pooler.supabase.com');
      }
      if (databaseUrl.port !== '5432') {
        databaseUrlIssues.push('port must be 5432');
      }
      if (databaseUrl.searchParams.get('sslmode') !== 'require') {
        databaseUrlIssues.push('sslmode must be require');
      }
      if (databaseUrl.searchParams.get('sslaccept') !== 'strict') {
        databaseUrlIssues.push('sslaccept must be strict for Prisma certificate verification');
      }
      if (databaseUrl.searchParams.get('sslrootcert') !== '../certs/supabase-ca.crt') {
        databaseUrlIssues.push('sslrootcert must be ../certs/supabase-ca.crt');
      }
      if (databaseUrlIssues.length > 0) {
        context.addIssue({
          code: 'custom',
          message: `Production DATABASE_URL is invalid: ${databaseUrlIssues.join('; ')}.`,
          path: ['DATABASE_URL'],
        });
      }
      if (!values.SENTRY_DSN) {
        context.addIssue({
          code: 'custom',
          message: 'SENTRY_DSN is required in production.',
          path: ['SENTRY_DSN'],
        });
      }
      if (values.GOOGLE_CLIENT_ID) {
        const expectedRedirect = `${values.WEB_ORIGIN}/api/v1/auth/google/callback`;
        if (values.GOOGLE_REDIRECT_URI !== expectedRedirect) {
          context.addIssue({
            code: 'custom',
            message: `GOOGLE_REDIRECT_URI must be ${expectedRedirect} in production.`,
            path: ['GOOGLE_REDIRECT_URI'],
          });
        }
      }
    }
  });

const source = {
  ...process.env,
  ...(process.env.NODE_ENV === 'test' && process.env.TEST_DATABASE_URL
    ? { DATABASE_URL: process.env.TEST_DATABASE_URL }
    : {}),
};
export const env = envSchema.parse(source);
