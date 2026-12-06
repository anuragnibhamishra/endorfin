import argon2 from 'argon2';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { HttpError } from './errors.js';
import { env } from './env.js';
import { seedDemoData } from './demo-data.js';
import { createGoogleOAuthProvider } from './google-oauth.js';
import type { GoogleIdentity, GoogleOAuthProvider } from './google-oauth.js';
import { prisma } from './prisma.js';

const ACCESS_COOKIE = 'endorfin_access';
const REFRESH_COOKIE = 'endorfin_refresh';
const GOOGLE_STATE_COOKIE = 'endorfin_google_state';
const GOOGLE_NONCE_COOKIE = 'endorfin_google_nonce';
const GOOGLE_VERIFIER_COOKIE = 'endorfin_google_verifier';
const GOOGLE_COOKIE_PATH = '/api/v1/auth/google';
const secondsByTtl = { '5m': 300, '10m': 600, '15m': 900 } as const;
const refreshSeconds = env.REFRESH_TOKEN_DAYS * 24 * 60 * 60;
const googleOAuthProvider =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? createGoogleOAuthProvider({
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        redirectUri: env.GOOGLE_REDIRECT_URI,
      })
    : undefined;

const registerSchema = z
  .object({
    email: z.string().trim().email().max(320),
    password: z
      .string()
      .min(12, 'Use at least 12 characters.')
      .max(128, 'Password must be 128 characters or fewer.')
      .regex(/[a-z]/i, 'Include at least one letter.')
      .regex(/\d/, 'Include at least one number.'),
    displayName: z.string().trim().min(1).max(40).optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().email().max(320),
    password: z.string().min(1).max(128),
  })
  .strict();

const googleCallbackSchema = z.object({
  code: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  error: z.string().optional(),
});

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sessionId: string };
    user: { sub: string; sessionId: string; iat: number; exp: number };
  }
}

const dummyHashPromise = argon2.hash('not-a-real-user-password', { type: argon2.argon2id });

function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function setSessionCookies(reply: FastifyReply, accessToken: string, refreshToken: string) {
  const common = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax' as const,
  };
  reply
    .setCookie(ACCESS_COOKIE, accessToken, { ...common, path: '/api', maxAge: secondsByTtl[env.ACCESS_TOKEN_TTL] })
    .setCookie(REFRESH_COOKIE, refreshToken, { ...common, path: '/api/v1/auth', maxAge: refreshSeconds });
}

function clearSessionCookies(reply: FastifyReply) {
  const common = { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'lax' as const };
  reply.clearCookie(ACCESS_COOKIE, { ...common, path: '/api' });
  reply.clearCookie(REFRESH_COOKIE, { ...common, path: '/api/v1/auth' });
}

function setGoogleCookies(reply: FastifyReply, state: string, nonce: string, codeVerifier: string) {
  const options = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax' as const,
    path: GOOGLE_COOKIE_PATH,
    maxAge: 600,
  };
  reply
    .setCookie(GOOGLE_STATE_COOKIE, state, options)
    .setCookie(GOOGLE_NONCE_COOKIE, nonce, options)
    .setCookie(GOOGLE_VERIFIER_COOKIE, codeVerifier, options);
}

function clearGoogleCookies(reply: FastifyReply) {
  const options = { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'lax' as const, path: GOOGLE_COOKIE_PATH };
  reply.clearCookie(GOOGLE_STATE_COOKIE, options);
  reply.clearCookie(GOOGLE_NONCE_COOKIE, options);
  reply.clearCookie(GOOGLE_VERIFIER_COOKIE, options);
}

function matchesSecret(expected: string | undefined, actual: string | undefined) {
  if (!expected || !actual) return false;
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

async function findOrCreateGoogleUser(identity: GoogleIdentity) {
  const emailNormalized = identity.email.trim().toLowerCase();
  const existingBySubject = await prisma.user.findUnique({ where: { googleSubject: identity.subject } });
  if (existingBySubject) return existingBySubject;

  const existingByEmail = await prisma.user.findUnique({ where: { emailNormalized } });
  if (existingByEmail) {
    if (existingByEmail.googleSubject && existingByEmail.googleSubject !== identity.subject) {
      throw new HttpError(409, 'GOOGLE_ACCOUNT_LINKED', 'This email is linked to a different Google account.');
    }
    return prisma.user.update({
      where: { id: existingByEmail.id },
      data: { googleSubject: identity.subject },
    });
  }

  const displayName = identity.displayName?.trim().slice(0, 40) || 'Guest';
  try {
    return await prisma.user.create({
      data: {
        email: identity.email,
        emailNormalized,
        displayName,
        googleSubject: identity.subject,
      },
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      const concurrentLogin = await prisma.user.findUnique({ where: { googleSubject: identity.subject } });
      if (concurrentLogin) return concurrentLogin;
      throw new HttpError(409, 'GOOGLE_ACCOUNT_LINKED', 'This email is linked to a different Google account.');
    }
    throw error;
  }
}

function googleErrorRedirect(code: 'google-unavailable' | 'google-sign-in-failed') {
  return `${env.WEB_ORIGIN}/login?authError=${code}`;
}

export function assertSameOrigin(request: FastifyRequest) {
  const origin = request.headers.origin;
  if (origin && origin !== env.WEB_ORIGIN) {
    throw new HttpError(403, 'ORIGIN_FORBIDDEN', 'The request origin is not allowed.');
  }
}

async function createSession(app: FastifyInstance, userId: string, familyId = randomUUID()) {
  const refreshToken = randomBytes(32).toString('base64url');
  const sessionId = randomUUID();
  await prisma.refreshSession.create({
    data: {
      id: sessionId,
      userId,
      tokenHash: hashRefreshToken(refreshToken),
      familyId,
      expiresAt: new Date(Date.now() + refreshSeconds * 1000),
    },
  });
  const accessToken = app.jwt.sign({ sessionId }, { sub: userId, expiresIn: env.ACCESS_TOKEN_TTL });
  return { accessToken, refreshToken };
}

export async function authenticate(request: FastifyRequest) {
  try {
    await request.jwtVerify();
  } catch {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }
  const session = await prisma.refreshSession.findFirst({
    where: {
      id: request.user.sessionId,
      userId: request.user.sub,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });
  if (!session) throw new HttpError(401, 'UNAUTHENTICATED', 'The session has expired or been revoked.');
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  options: { googleOAuthProvider?: GoogleOAuthProvider } = {},
) {
  const api = app.withTypeProvider<ZodTypeProvider>();
  const provider = options.googleOAuthProvider ?? googleOAuthProvider;

  api.get('/google', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (_request, reply) => {
    if (!provider) return reply.redirect(googleErrorRedirect('google-unavailable'));

    const state = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const authorization = await provider.createAuthorization(state, nonce);
    setGoogleCookies(reply, state, nonce, authorization.codeVerifier);
    return reply.redirect(authorization.url);
  });

  api.get(
    '/google/callback',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: { querystring: googleCallbackSchema },
    },
    async (request, reply) => {
      const { code, state, error } = request.query;
      const cookieState = request.cookies[GOOGLE_STATE_COOKIE];
      const nonce = request.cookies[GOOGLE_NONCE_COOKIE];
      const codeVerifier = request.cookies[GOOGLE_VERIFIER_COOKIE];
      clearGoogleCookies(reply);

      if (!provider) return reply.redirect(googleErrorRedirect('google-unavailable'));
      if (error || !code || !state || !nonce || !codeVerifier || !matchesSecret(cookieState, state)) {
        return reply.redirect(googleErrorRedirect('google-sign-in-failed'));
      }

      try {
        const identity = await provider.authenticate(code, codeVerifier, nonce);
        const user = await findOrCreateGoogleUser(identity);
        const tokens = await createSession(app, user.id);
        setSessionCookies(reply, tokens.accessToken, tokens.refreshToken);
        return reply.redirect(`${env.WEB_ORIGIN}/dashboard`);
      } catch (error) {
        request.log.warn({ name: error instanceof Error ? error.name : 'UnknownError' }, 'Google sign-in failed');
        return reply.redirect(googleErrorRedirect('google-sign-in-failed'));
      }
    },
  );

  api.post(
    '/register',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } }, schema: { body: registerSchema } },
    async (request, reply) => {
      assertSameOrigin(request);
      const email = request.body.email.trim();
      const normalized = email.toLowerCase();
      const passwordHash = await argon2.hash(request.body.password, { type: argon2.argon2id });

      let user;
      try {
        user = await prisma.user.create({
          data: {
            email,
            emailNormalized: normalized,
            passwordHash,
            displayName: request.body.displayName?.trim() || 'Guest',
          },
        });
      } catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
          throw new HttpError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');
        }
        throw error;
      }

      const tokens = await createSession(app, user.id);
      setSessionCookies(reply, tokens.accessToken, tokens.refreshToken);
      return reply.status(201).send({
        user: { id: user.id, email: user.email, displayName: user.displayName, theme: user.theme },
      });
    },
  );

  api.post('/demo', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (request, reply) => {
    assertSameOrigin(request);
    const now = new Date();
    const user = await prisma.$transaction(async (tx) => {
      const email = `demo-${randomUUID()}@demo.endorfin.invalid`;
      const demoUser = await tx.user.create({
        data: {
          email,
          emailNormalized: email,
          displayName: 'Demo User',
          isDemo: true,
          demoExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        },
      });
      await seedDemoData(tx, demoUser.id, now);
      return demoUser;
    });

    const tokens = await createSession(app, user.id);
    setSessionCookies(reply, tokens.accessToken, tokens.refreshToken);
    return reply.status(201).send({
      user: { id: user.id, email: user.email, displayName: user.displayName, theme: user.theme },
    });
  });

  api.post(
    '/login',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } }, schema: { body: loginSchema } },
    async (request, reply) => {
      assertSameOrigin(request);
      const normalized = request.body.email.trim().toLowerCase();
      const user = await prisma.user.findUnique({ where: { emailNormalized: normalized } });
      const verified = await argon2.verify(user?.passwordHash ?? (await dummyHashPromise), request.body.password);
      if (!user || !verified) {
        throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }

      const tokens = await createSession(app, user.id);
      setSessionCookies(reply, tokens.accessToken, tokens.refreshToken);
      return reply.send({ user: { id: user.id, email: user.email, displayName: user.displayName, theme: user.theme } });
    },
  );

  api.post('/refresh', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    assertSameOrigin(request);
    const presented = request.cookies[REFRESH_COOKIE];
    if (!presented) throw new HttpError(401, 'UNAUTHENTICATED', 'A refresh session is required.');

    const existing = await prisma.refreshSession.findUnique({
      where: { tokenHash: hashRefreshToken(presented) },
    });
    if (!existing) {
      clearSessionCookies(reply);
      throw new HttpError(401, 'UNAUTHENTICATED', 'The refresh session is invalid or expired.');
    }

    const now = new Date();
    if (existing.revokedAt || existing.expiresAt <= now) {
      if (existing.revokedAt) {
        await prisma.refreshSession.updateMany({
          where: { userId: existing.userId, familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
      }
      clearSessionCookies(reply);
      throw new HttpError(401, 'UNAUTHENTICATED', 'The refresh session is invalid or expired.');
    }

    const nextRefreshToken = randomBytes(32).toString('base64url');
    const nextSessionId = randomUUID();
    const rotated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.refreshSession.updateMany({
        where: { id: existing.id, userId: existing.userId, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now, lastUsedAt: now },
      });
      if (claimed.count !== 1) return false;

      await tx.refreshSession.create({
        data: {
          id: nextSessionId,
          userId: existing.userId,
          tokenHash: hashRefreshToken(nextRefreshToken),
          familyId: existing.familyId,
          expiresAt: new Date(now.getTime() + refreshSeconds * 1000),
        },
      });
      await tx.refreshSession.update({
        where: { id: existing.id },
        data: { replacedById: nextSessionId },
      });
      return true;
    });

    if (!rotated) {
      await prisma.refreshSession.updateMany({
        where: { userId: existing.userId, familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      clearSessionCookies(reply);
      throw new HttpError(401, 'UNAUTHENTICATED', 'The refresh session has already been used.');
    }

    const accessToken = app.jwt.sign(
      { sessionId: nextSessionId },
      { sub: existing.userId, expiresIn: env.ACCESS_TOKEN_TTL },
    );
    setSessionCookies(reply, accessToken, nextRefreshToken);
    return reply.send({ ok: true });
  });

  api.post('/logout', async (request, reply) => {
    assertSameOrigin(request);
    const presented = request.cookies[REFRESH_COOKIE];
    if (presented) {
      await prisma.refreshSession.updateMany({
        where: { tokenHash: hashRefreshToken(presented), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    clearSessionCookies(reply);
    return reply.status(204).send();
  });

  api.get('/me', { preHandler: authenticate }, async (request) => {
    const user = await prisma.user.findUnique({
      where: { id: request.user.sub },
      select: { id: true, email: true, displayName: true, theme: true },
    });
    if (!user) throw new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.');
    return { user };
  });
}
