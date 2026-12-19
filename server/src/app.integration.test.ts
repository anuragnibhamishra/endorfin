import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Agent } from 'supertest';
import { createApp } from './app.js';
import { deleteExpiredDemoAccounts } from './demo-policy.js';
import { env } from './env.js';
import type { GoogleIdentity, GoogleOAuthProvider } from './google-oauth.js';
import { prisma } from './prisma.js';
import { scanAndCreateReminders } from './reminder-service.js';

const testPassword = 'Integration-test-Password-2026';
let app: FastifyInstance;
let googleIdentity: GoogleIdentity;

const googleOAuthProvider: GoogleOAuthProvider = {
  async createAuthorization(state, nonce) {
    const query = new URLSearchParams({ state, nonce });
    return {
      url: `https://accounts.google.test/auth?${query.toString()}`,
      codeVerifier: 'test-code-verifier',
    };
  },
  async authenticate(code, codeVerifier, nonce) {
    expect(code).toBe('valid-google-code');
    expect(codeVerifier).toBe('test-code-verifier');
    expect(nonce).toMatch(/^[A-Za-z0-9_-]+$/);
    return googleIdentity;
  },
};

async function createAccount(displayName = 'Integration User') {
  const agent = request.agent(app.server);
  const email = `integration-${randomUUID()}@endorfin.test`;
  const forwardedIp = `198.51.100.${Math.floor(Math.random() * 254) + 1}`;
  const response = await agent
    .post('/api/v1/auth/register')
    .send({
      email,
      password: testPassword,
      displayName,
    })
    .set('X-Forwarded-For', forwardedIp);
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return { agent, email };
}

async function createDemoAccount(forwardedIp: string) {
  const agent = request.agent(app.server);
  const response = await agent.post('/api/v1/auth/demo').set('X-Forwarded-For', forwardedIp);
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return { agent, user: response.body.user };
}

async function expectNotFound(
  agent: Agent,
  method: 'get' | 'post' | 'put' | 'patch' | 'delete',
  path: string,
  body?: object,
) {
  const call = agent[method](path);
  if (body) call.send(body);
  const response = await call;
  expect(response.status).toBe(404);
  expect(response.body.error.code).toBe('NOT_FOUND');
}

beforeAll(async () => {
  if (env.NODE_ENV !== 'test') throw new Error('Integration tests require NODE_ENV=test.');
  await prisma.$connect();
  await prisma.$executeRaw`TRUNCATE TABLE users CASCADE`;
  app = await createApp({ googleOAuthProvider });
  await app.ready();
});

afterAll(async () => {
  if (app) await app.close();
  await prisma.$executeRaw`TRUNCATE TABLE users CASCADE`;
  await prisma.$disconnect();
});

describe('authentication', () => {
  it('creates isolated, seeded demo users and expires them through scheduled cleanup', async () => {
    const first = await createDemoAccount('198.51.100.31');
    const second = await createDemoAccount('198.51.100.32');
    expect(first.user.id).not.toBe(second.user.id);
    expect((await first.agent.get('/api/v1/auth/me')).body.user.id).toBe(first.user.id);

    const data = await first.agent.get('/api/v1/app-data');
    expect(data.status).toBe(200);
    expect(data.body.loans).toHaveLength(1);
    expect(data.body.payments).toHaveLength(2);
    expect(data.body.expenses).toHaveLength(2);
    expect(data.body.incomes).toHaveLength(1);
    expect(data.body.budgets).toHaveLength(1);
    expect(data.body.goals).toHaveLength(1);
    expect(data.body.savingEntries).toHaveLength(1);
    expect((await second.agent.get('/api/v1/app-data')).body.expenses).toHaveLength(2);

    const currentUser = await prisma.user.findUnique({ where: { id: first.user.id } });
    expect(currentUser?.isDemo).toBe(true);
    expect(currentUser?.demoExpiresAt?.getTime()).toBeGreaterThan(Date.now());

    await prisma.user.update({
      where: { id: first.user.id },
      data: { demoExpiresAt: new Date('2020-01-01T00:00:00.000Z') },
    });
    const cleanup = await deleteExpiredDemoAccounts(new Date('2020-01-02T00:00:00.000Z'));
    expect(cleanup.count).toBe(1);
    expect(await prisma.user.findUnique({ where: { id: first.user.id } })).toBeNull();
    expect((await first.agent.get('/api/v1/app-data')).status).toBe(401);
  });

  it('limits demo creation per IP', async () => {
    const forwardedIp = '198.51.100.33';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await request(app.server).post('/api/v1/auth/demo').set('X-Forwarded-For', forwardedIp);
      expect(response.status).toBe(201);
    }
    const limited = await request(app.server).post('/api/v1/auth/demo').set('X-Forwarded-For', forwardedIp);
    expect(limited.status).toBe(429);
  });

  it('blocks demo backup import and email reminders and enforces the record cap', async () => {
    const { agent, user } = await createDemoAccount('198.51.100.34');
    const imported = await agent.post('/api/v1/import/local-data').send({
      version: 2,
      data: {
        loans: [],
        payments: [],
        expenses: [],
        incomes: [],
        budgets: [],
        goals: [],
        savingEntries: [],
        settings: { theme: 'dark', name: 'Demo User' },
      },
    });
    expect(imported.status).toBe(403);
    expect(imported.body.error.code).toBe('DEMO_FEATURE_DISABLED');

    const email = await agent.patch('/api/v1/reminder-settings').send({ emailEnabled: true });
    expect(email.status).toBe(403);
    expect(email.body.error.code).toBe('DEMO_FEATURE_DISABLED');

    await prisma.transaction.createMany({
      data: Array.from({ length: 91 }, () => ({
        userId: user.id,
        kind: 'income' as const,
        occurredOn: new Date('2026-06-01T00:00:00.000Z'),
        amountPaise: 1n,
        source: 'Capacity test',
      })),
    });
    const overLimit = await agent.post('/api/v1/incomes').send({
      date: '2026-06-02',
      amountPaise: '100',
      source: 'Over the demo cap',
    });
    expect(overLimit.status).toBe(429);
    expect(overLimit.body.error.code).toBe('DEMO_RECORD_LIMIT_REACHED');
  });

  it('registers, rotates refresh tokens, and revokes a reused token family', async () => {
    const agent = request.agent(app.server);
    const response = await agent.post('/api/v1/auth/register').send({
      email: `refresh-${randomUUID()}@endorfin.test`,
      password: testPassword,
      displayName: 'Refresh Test',
    });

    expect(response.status, JSON.stringify(response.body)).toBe(201);
    const cookieHeader = response.headers['set-cookie'];
    const initialCookies = Array.isArray(cookieHeader) ? cookieHeader : [cookieHeader];
    expect(initialCookies.some((cookie) => cookie.includes('endorfin_access=') && cookie.includes('HttpOnly'))).toBe(
      true,
    );
    expect(initialCookies.some((cookie) => cookie.includes('endorfin_refresh=') && cookie.includes('HttpOnly'))).toBe(
      true,
    );
    const oldRefreshCookie = initialCookies.find((cookie) => cookie.startsWith('endorfin_refresh='));
    expect(oldRefreshCookie).toBeDefined();
    const oldRefreshToken = oldRefreshCookie!.split(';')[0];

    expect((await agent.get('/api/v1/auth/me')).status).toBe(200);
    expect((await agent.post('/api/v1/auth/refresh')).status).toBe(200);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(200);

    const replay = await request(app.server).post('/api/v1/auth/refresh').set('Cookie', oldRefreshToken);
    expect(replay.status).toBe(401);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('validates registration and rejects duplicate accounts and invalid credentials', async () => {
    const email = `credentials-${randomUUID()}@endorfin.test`;
    const first = request.agent(app.server);
    const invalid = await first.post('/api/v1/auth/register').send({ email, password: 'short' });
    expect(invalid.status).toBe(400);

    const created = await first.post('/api/v1/auth/register').send({ email, password: testPassword });
    expect(created.status).toBe(201);
    const duplicate = await request(app.server).post('/api/v1/auth/register').send({ email, password: testPassword });
    expect(duplicate.status).toBe(409);

    const login = await request(app.server).post('/api/v1/auth/login').send({ email, password: 'Wrong-password-2026' });
    expect(login.status).toBe(401);
  });

  it('revokes the active session on logout', async () => {
    const account = await createAccount('Logout Test');
    expect((await account.agent.get('/api/v1/auth/me')).status).toBe(200);
    expect((await account.agent.post('/api/v1/auth/logout')).status).toBe(204);
    expect((await account.agent.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('uses state-protected Google sign-in to create a passwordless account', async () => {
    googleIdentity = {
      subject: `google-${randomUUID()}`,
      email: `google-${randomUUID()}@endorfin.test`,
      displayName: 'Google User',
    };
    const agent = request.agent(app.server);
    const firstStart = await agent.get('/api/v1/auth/google');
    expect(firstStart.status).toBe(302);
    const state = new URL(firstStart.headers.location).searchParams.get('state');
    expect(state).toBeTruthy();

    const rejected = await agent
      .get('/api/v1/auth/google/callback')
      .query({ code: 'valid-google-code', state: 'tampered-state' });
    expect(rejected.status).toBe(302);
    expect(rejected.headers.location).toContain('authError=google-sign-in-failed');

    const start = await agent.get('/api/v1/auth/google');
    const callbackState = new URL(start.headers.location).searchParams.get('state');
    const callback = await agent
      .get('/api/v1/auth/google/callback')
      .query({ code: 'valid-google-code', state: callbackState });
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe(`${env.WEB_ORIGIN}/dashboard`);
    const cookieHeader = callback.headers['set-cookie'];
    const sessionCookies = Array.isArray(cookieHeader) ? cookieHeader : [cookieHeader ?? ''];
    expect(sessionCookies.some((cookie) => cookie.startsWith('endorfin_access=') && cookie.includes('HttpOnly'))).toBe(
      true,
    );
    const currentUser = await agent.get('/api/v1/auth/me');
    expect(currentUser.status).toBe(200);
    expect(currentUser.body.user.email).toBe(googleIdentity.email);

    const storedUser = await prisma.user.findUnique({ where: { googleSubject: googleIdentity.subject } });
    expect(storedUser?.passwordHash).toBeNull();
    expect(storedUser?.displayName).toBe('Google User');
    const passwordLogin = await request(app.server).post('/api/v1/auth/login').send({
      email: googleIdentity.email,
      password: testPassword,
    });
    expect(passwordLogin.status).toBe(401);
  });

  it('links a verified Google identity to an existing account with the same email', async () => {
    const existing = await createAccount('Existing Account');
    googleIdentity = {
      subject: `google-${randomUUID()}`,
      email: existing.email,
      displayName: 'Updated Google Name',
    };
    const agent = request.agent(app.server);
    const start = await agent.get('/api/v1/auth/google');
    const state = new URL(start.headers.location).searchParams.get('state');
    const callback = await agent.get('/api/v1/auth/google/callback').query({ code: 'valid-google-code', state });
    expect(callback.status).toBe(302);

    const storedUser = await prisma.user.findUnique({ where: { emailNormalized: existing.email.toLowerCase() } });
    expect(storedUser?.googleSubject).toBe(googleIdentity.subject);
    expect(storedUser?.passwordHash).toBeTruthy();
  });
});

describe('transaction CSV imports', () => {
  const expenseRow = (description = 'Synthetic cafe') => ({
    date: '2026-03-14',
    type: 'expense' as const,
    amountPaise: '2500',
    description,
    category: 'Food' as const,
    paymentMethod: 'UPI' as const,
  });

  it('inserts atomically, is idempotent by import ID, and skips exact re-imports', async () => {
    const { agent } = await createAccount('CSV Import Owner');
    const importId = randomUUID();
    const payload = { importId, rows: [expenseRow()] };

    const first = await agent.post('/api/v1/imports').send(payload);
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    expect(first.body).toMatchObject({ importId, rowCount: 1, insertedCount: 1, skippedCount: 0 });

    const repeatedId = await agent.post('/api/v1/imports').send(payload);
    expect(repeatedId.status).toBe(200);
    expect(repeatedId.body.insertedCount).toBe(1);

    const repeatedRows = await agent.post('/api/v1/imports').send({ importId: randomUUID(), rows: payload.rows });
    expect(repeatedRows.status).toBe(201);
    expect(repeatedRows.body).toMatchObject({ rowCount: 1, insertedCount: 0, skippedCount: 1 });
    expect((await agent.get('/api/v1/app-data')).body.expenses).toHaveLength(1);
    expect((await agent.get('/api/v1/transactions?limit=100')).body.items).toHaveLength(1);
  });

  it('keeps genuinely identical rows by occurrence and permits the same fingerprint for other users', async () => {
    const firstOwner = await createAccount('CSV Owner One');
    const secondOwner = await createAccount('CSV Owner Two');
    const rows = [expenseRow('Synthetic tea'), expenseRow('Synthetic tea')];
    const first = await firstOwner.agent.post('/api/v1/imports').send({ importId: randomUUID(), rows });
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    expect(first.body.insertedCount).toBe(2);

    const otherOwner = await secondOwner.agent
      .post('/api/v1/imports')
      .send({ importId: randomUUID(), rows: [rows[0]] });
    expect(otherOwner.status, JSON.stringify(otherOwner.body)).toBe(201);
    expect(otherOwner.body.insertedCount).toBe(1);
    expect((await firstOwner.agent.get('/api/v1/app-data')).body.expenses).toHaveLength(2);
    expect((await secondOwner.agent.get('/api/v1/app-data')).body.expenses).toHaveLength(1);
  });

  it('hides another user’s import and fingerprints and rejects cross-owner undo', async () => {
    const owner = await createAccount('Import Private Owner');
    const other = await createAccount('Import Private Other');
    const importId = randomUUID();
    await owner.agent.post('/api/v1/imports').send({ importId, rows: [expenseRow()] });

    expect((await other.agent.get('/api/v1/imports')).body.items).toEqual([]);
    expect((await other.agent.get('/api/v1/imports/existing?from=2026-03-01&to=2026-03-31')).body.fingerprints).toEqual(
      [],
    );
    await expectNotFound(other.agent, 'post', `/api/v1/imports/${importId}/undo`);
    const collision = await other.agent.post('/api/v1/imports').send({ importId, rows: [expenseRow()] });
    expect(collision.status).toBe(404);
  });

  it('returns row indices only for invalid rows and rejects the row limit', async () => {
    const { agent } = await createAccount('CSV Validation Owner');
    const invalid = await agent.post('/api/v1/imports').send({
      importId: randomUUID(),
      rows: [{ ...expenseRow('Do not echo this description'), amountPaise: '0' }],
    });
    expect(invalid.status).toBe(422);
    expect(JSON.stringify(invalid.body)).not.toContain('Do not echo this description');
    expect(invalid.body.error.details).toEqual([{ path: '1', message: 'Invalid row.' }]);

    const overLimit = await agent.post('/api/v1/imports').send({
      importId: randomUUID(),
      rows: Array.from({ length: 5_001 }, () => expenseRow()),
    });
    expect(overLimit.status).toBe(422);
  });

  it('undoes only its own rows and is idempotent', async () => {
    const { agent } = await createAccount('CSV Undo Owner');
    const importId = randomUUID();
    await agent.post('/api/v1/expenses').send({
      date: '2026-03-14',
      amountPaise: '100',
      category: 'Food',
      method: 'Cash',
      description: 'Manual synthetic expense',
    });
    await agent.post('/api/v1/imports').send({ importId, rows: [expenseRow()] });

    const firstUndo = await agent.post(`/api/v1/imports/${importId}/undo`);
    expect(firstUndo.status).toBe(200);
    expect(firstUndo.body.deletedCount).toBe(1);
    expect((await agent.post(`/api/v1/imports/${importId}/undo`)).body.deletedCount).toBe(0);
    expect((await agent.get('/api/v1/app-data')).body.expenses).toHaveLength(1);
  });

  it('applies demo import caps and rate limits requests per authenticated user', async () => {
    const { agent } = await createDemoAccount('198.51.100.91');
    const tooMany = await agent.post('/api/v1/imports').send({
      importId: randomUUID(),
      rows: Array.from({ length: 101 }, (_, index) => ({
        ...expenseRow(`Synthetic demo expense ${index}`),
        date: '2026-03-14',
        amountPaise: String(index + 1),
      })),
    });
    expect(tooMany.status).toBe(429);
    expect(tooMany.body.error.code).toBe('DEMO_IMPORT_LIMIT_REACHED');

    const rateLimitedAccount = await createDemoAccount('198.51.100.92');
    let response;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      response = await rateLimitedAccount.agent.get('/api/v1/imports');
      expect(response.status).toBe(200);
    }
    response = await rateLimitedAccount.agent.get('/api/v1/imports');
    expect(response.status).toBe(429);
  });
});

describe('user-scoped resources', () => {
  it('hides another user’s records from reads, updates, deletes, feeds, and app data', async () => {
    const owner = await createAccount('Owner');
    const other = await createAccount('Other');

    const expense = await other.agent.post('/api/v1/expenses').send({
      date: '2026-04-03',
      amountPaise: '2500',
      category: 'Food',
      method: 'UPI',
      description: 'Owner expense',
    });

    const income = await other.agent.post('/api/v1/incomes').send({
      date: '2026-04-03',
      amountPaise: '500000',
      source: 'Salary',
      note: 'Owner income',
    });
    const loan = await other.agent.post('/api/v1/loans').send({
      direction: 'borrowed',
      person: 'Lender',
      principalPaise: '1000000',
      startDate: '2026-04-01',
      interestType: 'none',
      rate: 0,
      ratePeriod: 'monthly',
    });
    const repayment = await other.agent.post(`/api/v1/loans/${loan.body.id}/repayments`).send({
      date: '2026-04-02',
      kind: 'principal',
      amountPaise: '1000',
    });
    const budget = await other.agent.post('/api/v1/budgets').send({ category: 'Food', limitPaise: '250000' });
    const goal = await other.agent.post('/api/v1/savings/goals').send({
      name: 'Owner goal',
      targetPaise: '500000',
      deadline: '2026-12-31',
    });
    const entry = await other.agent.post(`/api/v1/savings/goals/${goal.body.id}/entries`).send({
      date: '2026-04-02',
      amountPaise: '5000',
      type: 'contribution',
    });

    for (const response of [expense, income, loan, repayment, budget, goal, entry]) {
      expect(response.status).toBe(201);
    }

    await expectNotFound(owner.agent, 'get', `/api/v1/expenses/${expense.body.id}`);
    await expectNotFound(owner.agent, 'put', `/api/v1/expenses/${expense.body.id}`, {
      date: '2026-04-03',
      amountPaise: '2500',
      category: 'Food',
      method: 'UPI',
      description: 'Attempted update',
    });
    await expectNotFound(owner.agent, 'delete', `/api/v1/expenses/${expense.body.id}`);

    await expectNotFound(owner.agent, 'get', `/api/v1/incomes/${income.body.id}`);
    await expectNotFound(owner.agent, 'put', `/api/v1/incomes/${income.body.id}`, {
      date: '2026-04-03',
      amountPaise: '500000',
      source: 'Attempted update',
    });
    await expectNotFound(owner.agent, 'delete', `/api/v1/incomes/${income.body.id}`);

    await expectNotFound(owner.agent, 'get', `/api/v1/loans/${loan.body.id}`);
    await expectNotFound(owner.agent, 'patch', `/api/v1/loans/${loan.body.id}`, { person: 'Attempted update' });
    await expectNotFound(owner.agent, 'delete', `/api/v1/loans/${loan.body.id}`);
    await expectNotFound(owner.agent, 'get', `/api/v1/loans/${loan.body.id}/repayments`);
    await expectNotFound(owner.agent, 'get', `/api/v1/loans/${loan.body.id}/repayments/${repayment.body.id}`);
    await expectNotFound(owner.agent, 'patch', `/api/v1/loans/${loan.body.id}/repayments/${repayment.body.id}`, {
      amountPaise: '2000',
    });
    await expectNotFound(owner.agent, 'delete', `/api/v1/loans/${loan.body.id}/repayments/${repayment.body.id}`);
    await expectNotFound(owner.agent, 'delete', `/api/v1/repayments/${repayment.body.id}`);

    await expectNotFound(owner.agent, 'get', `/api/v1/budgets/${budget.body.id}`);
    await expectNotFound(owner.agent, 'patch', `/api/v1/budgets/${budget.body.id}`, { limitPaise: '300000' });
    await expectNotFound(owner.agent, 'delete', `/api/v1/budgets/${budget.body.id}`);

    await expectNotFound(owner.agent, 'get', `/api/v1/savings/goals/${goal.body.id}`);
    await expectNotFound(owner.agent, 'patch', `/api/v1/savings/goals/${goal.body.id}`, { name: 'Attempted update' });
    await expectNotFound(owner.agent, 'delete', `/api/v1/savings/goals/${goal.body.id}`);
    await expectNotFound(owner.agent, 'get', `/api/v1/savings/goals/${goal.body.id}/entries`);
    await expectNotFound(owner.agent, 'get', `/api/v1/savings/entries/${entry.body.id}`);
    await expectNotFound(owner.agent, 'patch', `/api/v1/savings/entries/${entry.body.id}`, { amountPaise: '6000' });
    await expectNotFound(owner.agent, 'delete', `/api/v1/savings/entries/${entry.body.id}`);

    const ownerFeed = await owner.agent.get('/api/v1/transactions?limit=100');
    expect(ownerFeed.status).toBe(200);
    expect(ownerFeed.body.items).toEqual([]);
    const ownerData = await owner.agent.get('/api/v1/app-data');
    expect(ownerData.status).toBe(200);
    expect(ownerData.body.expenses).toEqual([]);
    expect(ownerData.body.loans).toEqual([]);
    for (const path of ['/expenses', '/incomes', '/loans', '/budgets', '/savings/goals']) {
      const list = await owner.agent.get(`/api/v1${path}`);
      expect(list.status).toBe(200);
      expect(list.body).toEqual([]);
    }

    expect((await other.agent.get(`/api/v1/expenses/${expense.body.id}`)).status).toBe(200);
    expect((await other.agent.get(`/api/v1/incomes/${income.body.id}`)).status).toBe(200);
    expect((await other.agent.get(`/api/v1/loans/${loan.body.id}`)).status).toBe(200);
    expect((await other.agent.get(`/api/v1/budgets/${budget.body.id}`)).status).toBe(200);
    expect((await other.agent.get(`/api/v1/savings/goals/${goal.body.id}`)).status).toBe(200);
    expect((await other.agent.get(`/api/v1/savings/entries/${entry.body.id}`)).status).toBe(200);
  });
});

describe('offline expense replay', () => {
  it('uses the idempotency key to avoid duplicate expense records on retry', async () => {
    const account = await createAccount('Offline Replay');
    const idempotencyKey = randomUUID();
    const payload = {
      date: '2026-06-01',
      amountPaise: '12500',
      category: 'Food',
      method: 'UPI',
      description: 'Offline expense',
    };

    const first = await account.agent.post('/api/v1/expenses').set('Idempotency-Key', idempotencyKey).send(payload);
    const retry = await account.agent.post('/api/v1/expenses').set('Idempotency-Key', idempotencyKey).send(payload);
    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect(retry.body.id).toBe(first.body.id);
    expect((await account.agent.get('/api/v1/expenses')).body).toHaveLength(1);
  });
});

describe('deployment probes', () => {
  it('exposes liveness and database readiness with request IDs and security headers', async () => {
    const live = await request(app.server).get('/health');
    const ready = await request(app.server).get('/ready');

    expect(live.status).toBe(200);
    expect(live.body.status).toBe('ok');
    expect(live.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);
    expect(live.headers['content-security-policy']).toContain("default-src 'self'");
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe('ready');
    expect(ready.body.reminderWorker.status).toBe(env.REMINDERS_WORKER_ENABLED ? 'starting' : 'disabled');
    expect(ready.headers['x-request-id']).toBeTruthy();
  });
});

describe('local backup import', () => {
  const backup = {
    loans: [
      {
        id: 'phase-one-loan',
        direction: 'lent',
        person: 'Asha',
        principal: 900000,
        startDate: '2026-01-03',
        interestType: 'simple',
        rate: 1.5,
        ratePeriod: 'monthly',
      },
    ],
    payments: [
      {
        id: 'phase-one-payment',
        loanId: 'phase-one-loan',
        date: '2026-02-03',
        kind: 'interest',
        amount: 13500,
      },
    ],
    expenses: [
      {
        id: 'phase-one-expense',
        date: '2026-03-31',
        amount: 12450,
        category: 'Food',
        method: 'UPI',
        description: 'Imported expense',
      },
    ],
    incomes: [
      {
        id: 'phase-one-income',
        date: '2026-03-30',
        amount: 700000,
        source: 'Imported income',
      },
    ],
    budgets: [{ id: 'phase-one-budget', category: 'Food', limit: 150000 }],
    goals: [{ id: 'phase-one-goal', name: 'Trip', target: 500000, deadline: '2026-12-31' }],
    savingEntries: [
      {
        id: 'phase-one-entry',
        goalId: 'phase-one-goal',
        date: '2026-03-15',
        amount: 25000,
        type: 'contribution',
      },
    ],
    settings: { theme: 'dark', name: 'Imported User' },
  };

  it('imports all records with remapped relationships and rejects replacing a nonempty account', async () => {
    const account = await createAccount('Backup Import');
    const response = await account.agent.post('/api/v1/import/local-data').send({ version: 2, data: backup });
    expect(response.status, JSON.stringify(response.body)).toBe(201);

    const imported = await account.agent.get('/api/v1/app-data');
    expect(imported.status).toBe(200);
    expect(imported.body.expenses).toHaveLength(1);
    expect(imported.body.expenses[0].id).not.toBe('phase-one-expense');
    expect(imported.body.loans).toHaveLength(1);
    expect(imported.body.loans[0].id).not.toBe('phase-one-loan');
    expect(imported.body.payments[0].loanId).toBe(imported.body.loans[0].id);
    expect(imported.body.savingEntries[0].goalId).toBe(imported.body.goals[0].id);
    expect(imported.body.settings.name).toBe('Imported User');

    const rejected = await account.agent.post('/api/v1/import/local-data').send({ version: 2, data: backup });
    expect(rejected.status).toBe(409);
    expect(rejected.body.error.code).toBe('ACCOUNT_NOT_EMPTY');
    expect((await account.agent.get('/api/v1/app-data')).body.expenses).toHaveLength(1);
  });

  it('rejects invalid relations without writing any records', async () => {
    const account = await createAccount('Invalid Import');
    const invalidBackup = {
      ...backup,
      payments: [{ ...backup.payments[0], loanId: 'missing-loan' }],
    };
    const response = await account.agent.post('/api/v1/import/local-data').send({ version: 2, data: invalidBackup });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_BACKUP');
    const data = await account.agent.get('/api/v1/app-data');
    expect(data.body.loans).toEqual([]);
    expect(data.body.expenses).toEqual([]);
  });
});

describe('transaction cursor feed', () => {
  it('includes the whole end date and returns stable nonduplicated cursor pages', async () => {
    const account = await createAccount('Feed Test');
    for (const [date, source] of [
      ['2026-03-31', 'March 31 income'],
      ['2026-03-31', 'Another March income'],
      ['2026-04-01', 'April income'],
    ]) {
      const created = await account.agent.post('/api/v1/incomes').send({
        date,
        amountPaise: '10000',
        source,
      });
      expect(created.status).toBe(201);
    }

    const filtered = await account.agent.get('/api/v1/transactions?from=2026-03-01&to=2026-03-31');
    expect(filtered.status).toBe(200);
    expect(filtered.body.items).toHaveLength(2);
    expect(filtered.body.items.every((item: { date: string }) => item.date === '2026-03-31')).toBe(true);

    const items: { id: string }[] = [];
    let cursor: string | null = null;
    do {
      const page = await account.agent.get(
        `/api/v1/transactions?limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      );
      expect(page.status).toBe(200);
      items.push(...page.body.items);
      cursor = page.body.nextCursor;
    } while (cursor);
    expect(items).toHaveLength(3);
    expect(new Set(items.map((item) => item.id)).size).toBe(3);
  });
});

describe('reminders', () => {
  it('creates one in-app reminder across duplicate daily scans and supports unread/read state', async () => {
    const account = await createAccount('Reminder Test');
    const currentUser = await account.agent.get('/api/v1/auth/me');
    const loan = await account.agent.post('/api/v1/loans').send({
      direction: 'lent',
      person: 'Alex Example',
      principalPaise: '100000',
      startDate: '2026-04-01',
      interestType: 'none',
      rate: 0,
      ratePeriod: 'monthly',
      dueDate: '2026-04-07',
    });
    expect(loan.status).toBe(201);
    const preferences = await account.agent.patch('/api/v1/reminder-settings').send({
      timeZone: 'Asia/Kolkata',
      inAppEnabled: true,
      emailEnabled: false,
      leadDays: [3],
    });
    expect(preferences.status).toBe(200);
    expect(preferences.body.timeZone).toBe('Asia/Kolkata');

    const runAt = new Date('2026-04-04T06:30:00.000Z');
    expect((await scanAndCreateReminders(runAt)).matched).toBe(1);
    expect((await scanAndCreateReminders(runAt)).matched).toBe(1);

    const stored = await prisma.reminder.findMany({
      where: { userId: currentUser.body.user.id },
      include: { deliveries: true },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0].deliveries).toHaveLength(1);

    const list = await account.agent.get('/api/v1/reminders');
    expect(list.status).toBe(200);
    expect(list.body.unreadCount).toBe(1);
    expect(list.body.items[0]).toMatchObject({
      type: 'principal',
      dueDate: '2026-04-07',
      leadDays: 3,
      amountPaise: '100000',
      person: 'Alex Example',
    });
    expect(list.body.items[0]).not.toHaveProperty('userId');
    expect(list.body.items[0]).not.toHaveProperty('loanId');

    const marked = await account.agent.patch(`/api/v1/reminders/${list.body.items[0].id}/read`);
    expect(marked.status).toBe(200);
    expect((await account.agent.get('/api/v1/reminders')).body.unreadCount).toBe(0);
  });

  it('rejects invalid timezone values in reminder preferences', async () => {
    const account = await createAccount('Invalid Reminder Settings');
    const response = await account.agent.patch('/api/v1/reminder-settings').send({ timeZone: 'Not/A-Timezone' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('shareable loan statements', () => {
  it('creates a one-time-token share, exposes only the statement fields, and supports PDF and revocation', async () => {
    const owner = await createAccount('Statement Owner');
    const loan = await owner.agent.post('/api/v1/loans').send({
      direction: 'lent',
      person: 'Alexandra Example',
      principalPaise: '100000',
      startDate: '2026-04-01',
      interestType: 'simple',
      rate: 12,
      ratePeriod: 'yearly',
    });
    expect(loan.status).toBe(201);
    await owner.agent.post(`/api/v1/loans/${loan.body.id}/repayments`).send({
      date: '2026-04-10',
      kind: 'principal',
      amountPaise: '25000',
      note: 'private repayment note',
    });

    const created = await owner.agent.post(`/api/v1/loans/${loan.body.id}/shares`).send({
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    expect(created.status).toBe(201);
    expect(created.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(created.body.url).toBe(`/statement/${created.body.token}`);

    const publicResponse = await request(app.server).get(`/api/v1/public/loan-statements/${created.body.token}`);
    expect(publicResponse.status).toBe(200);
    expect(publicResponse.headers['cache-control']).toContain('no-store');
    expect(publicResponse.headers['x-robots-tag']).toContain('noindex');
    expect(Object.keys(publicResponse.body).sort()).toEqual(
      ['asOf', 'counterpartyFirstName', 'interestTerms', 'outstanding', 'principal', 'repaymentHistory'].sort(),
    );
    expect(publicResponse.body.counterpartyFirstName).toBe('Alexandra');
    expect(publicResponse.body.principal).toBe('100000');
    expect(publicResponse.body.repaymentHistory[0]).not.toHaveProperty('id');
    expect(publicResponse.body.repaymentHistory[0]).not.toHaveProperty('loanId');
    expect(publicResponse.body.repaymentHistory[0]).not.toHaveProperty('note');
    expect(JSON.stringify(publicResponse.body)).not.toContain(owner.email);
    expect(JSON.stringify(publicResponse.body)).not.toContain('private repayment note');

    const pdf = await request(app.server).get(`/api/v1/public/loan-statements/${created.body.token}/pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.headers['cache-control']).toContain('no-store');
    expect(pdf.headers['content-disposition']).toContain('loan-statement.pdf');

    const revoked = await owner.agent.delete(`/api/v1/loans/${loan.body.id}/shares/${created.body.id}`);
    expect(revoked.status).toBe(204);
    const revokedView = await request(app.server).get(`/api/v1/public/loan-statements/${created.body.token}`);
    expect(revokedView.status).toBe(404);
  });

  it('returns identical 404s for expired, revoked, and tampered tokens', async () => {
    const owner = await createAccount('Statement 404');
    const loan = await owner.agent.post('/api/v1/loans').send({
      direction: 'borrowed',
      person: 'Sam Lender',
      principalPaise: '50000',
      startDate: '2026-05-01',
      interestType: 'none',
      rate: 0,
      ratePeriod: 'monthly',
    });

    const expiredCreated = await owner.agent.post(`/api/v1/loans/${loan.body.id}/shares`).send({});
    await prisma.loanShare.update({
      where: { id: expiredCreated.body.id },
      data: { expiresAt: new Date('2020-01-01T00:00:00.000Z') },
    });

    const revokedCreated = await owner.agent.post(`/api/v1/loans/${loan.body.id}/shares`).send({});
    await owner.agent.delete(`/api/v1/loans/${loan.body.id}/shares/${revokedCreated.body.id}`);

    const tamperedToken = `${expiredCreated.body.token.slice(0, -1)}${expiredCreated.body.token.endsWith('A') ? 'B' : 'A'}`;
    const responses = await Promise.all([
      request(app.server).get(`/api/v1/public/loan-statements/${expiredCreated.body.token}`),
      request(app.server).get(`/api/v1/public/loan-statements/${revokedCreated.body.token}`),
      request(app.server).get(`/api/v1/public/loan-statements/${tamperedToken}`),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: { code: 'NOT_FOUND', message: 'The requested loan statement was not found.' },
      });
    }
  });

  it('never allows sharing another user loan by ID guessing', async () => {
    const owner = await createAccount('Statement Other Owner');
    const other = await createAccount('Statement Other User');
    const loan = await other.agent.post('/api/v1/loans').send({
      direction: 'lent',
      person: 'Private Person',
      principalPaise: '777000',
      startDate: '2026-06-01',
      interestType: 'none',
      rate: 0,
      ratePeriod: 'monthly',
    });

    const response = await owner.agent.post(`/api/v1/loans/${loan.body.id}/shares`).send({});
    expect(response.status).toBe(404);
  });
});
