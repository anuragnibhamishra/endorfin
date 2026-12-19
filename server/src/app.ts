import { randomUUID } from 'node:crypto';
import * as Sentry from '@sentry/node';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { jsonSchemaTransform, serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { assertSameOrigin, registerAuthRoutes } from './auth.js';
import { env } from './env.js';
import { errorHandler } from './errors.js';
import type { GoogleOAuthProvider } from './google-oauth.js';
import { prisma } from './prisma.js';
import { getReminderWorkerStatus } from './reminder-worker.js';
import { registerReminderRoutes } from './reminders.js';
import { registerResourceRoutes } from './resources.js';
import { registerTransactionRoutes } from './transactions.js';
import { registerImportRoutes } from './imports.js';
import { registerLoanStatementRoutes } from './loan-statements.js';

export async function createApp(options: { googleOAuthProvider?: GoogleOAuthProvider } = {}) {
  const app = Fastify({
    logger: { level: env.NODE_ENV === 'test' ? 'error' : 'info', base: { service: 'endorfin-api' } },
    genReqId: () => randomUUID(),
    bodyLimit: 2 * 1024 * 1024,
    trustProxy: env.NODE_ENV === 'production' || env.NODE_ENV === 'test',
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(errorHandler);

  await app.register(helmet, {
    strictTransportSecurity: env.NODE_ENV === 'production' ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        fontSrc: ["'self'", 'https:', 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
      },
    },
  });
  await app.register(cors, { origin: env.WEB_ORIGIN, credentials: true });
  await app.register(cookie);
  await app.register(jwt, {
    secret: env.ACCESS_TOKEN_SECRET,
    cookie: { cookieName: 'endorfin_access', signed: false },
  });
  await app.register(rateLimit, { global: false });
  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    return payload;
  });
  app.addHook('onError', async (request, _reply, error) => {
    if (!request.url.startsWith('/api/v1/imports') && (error.statusCode ?? 500) >= 500) {
      Sentry.captureException(error);
    }
  });
  app.addHook('onRequest', async (request) => {
    if (request.url.startsWith('/api/v1/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      assertSameOrigin(request);
    }
  });
  await app.register(swagger, {
    openapi: {
      info: { title: 'EndorFin API', version: '1.0.0' },
      servers: [{ url: '/api/v1' }],
      components: {
        securitySchemes: {
          accessCookie: { type: 'apiKey', in: 'cookie', name: 'endorfin_access' },
        },
      },
    },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });

  app.get('/health', async () => ({ status: 'ok' }));
  app.get('/ready', async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'ready', reminderWorker: { status: getReminderWorkerStatus() } };
  });
  app.get('/health/live', async () => ({ status: 'ok' }));
  app.get('/health/ready', async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'ready', reminderWorker: { status: getReminderWorkerStatus() } };
  });
  await app.register(
    async (authApp) => registerAuthRoutes(authApp, { googleOAuthProvider: options.googleOAuthProvider }),
    { prefix: '/api/v1/auth' },
  );
  await app.register(registerResourceRoutes, { prefix: '/api/v1' });
  await app.register(registerTransactionRoutes, { prefix: '/api/v1' });
  await app.register(registerImportRoutes, { prefix: '/api/v1' });
  await app.register(registerReminderRoutes, { prefix: '/api/v1' });
  await app.register(registerLoanStatementRoutes, { prefix: '/api/v1' });

  return app;
}
