import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { randomUUID } from 'node:crypto';
import {
  appDataSchema,
  budgetRecordSchema,
  expenseRecordSchema,
  incomeRecordSchema,
  loanRecordSchema,
  phase1BackupSchema,
  repaymentRecordSchema,
  savingsEntryRecordSchema,
  savingsGoalRecordSchema,
  userPreferencesSchema,
  PAYMENT_METHODS,
} from '@endorfin/shared';
import { z } from 'zod';
import { authenticate } from './auth.js';
import { assertDemoCapacity, rejectDemoBackupImport } from './demo-policy.js';
import { HttpError } from './errors.js';
import { prisma } from './prisma.js';

const idParams = z.object({ id: z.string().uuid() });
const loanParams = z.object({ loanId: z.string().uuid() });
const goalParams = z.object({ goalId: z.string().uuid() });
const entryParams = z.object({ entryId: z.string().uuid() });
const repaymentParams = z.object({ loanId: z.string().uuid(), id: z.string().uuid() });
const directionQuery = z.object({ direction: z.enum(['lent', 'borrowed']).optional() });
const budgetPatchSchema = budgetRecordSchema.partial().refine((value) => Object.keys(value).length > 0);
const loanPatchSchema = loanRecordSchema.partial().refine((value) => Object.keys(value).length > 0);
const repaymentPatchSchema = repaymentRecordSchema.partial().refine((value) => Object.keys(value).length > 0);
const goalPatchSchema = savingsGoalRecordSchema.partial().refine((value) => Object.keys(value).length > 0);
const savingsEntryPatchSchema = savingsEntryRecordSchema.partial().refine((value) => Object.keys(value).length > 0);
const databasePaymentMethods: Record<(typeof PAYMENT_METHODS)[number], 'UPI' | 'Cash' | 'Card' | 'BankTransfer'> = {
  UPI: 'UPI',
  Cash: 'Cash',
  Card: 'Card',
  'Bank transfer': 'BankTransfer',
};

const dateOnly = (value: Date) => value.toISOString().slice(0, 10);
const uuid = () => randomUUID();

function toDatabasePaymentMethod(method: (typeof PAYMENT_METHODS)[number]) {
  return databasePaymentMethods[method];
}

function fromDatabasePaymentMethod(method: string | null) {
  return method === 'BankTransfer' ? 'Bank transfer' : method;
}

function serializeTransaction(record: {
  id: string;
  kind: 'income' | 'expense';
  occurredOn: Date;
  amountPaise: bigint;
  category: string | null;
  paymentMethod: string | null;
  source: string | null;
  description: string;
  note: string | null;
  importId: string | null;
  importFingerprint: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  if (record.kind === 'expense') {
    return {
      id: record.id,
      date: dateOnly(record.occurredOn),
      amountPaise: record.amountPaise.toString(),
      category: record.category,
      method: fromDatabasePaymentMethod(record.paymentMethod),
      description: record.description,
      ...(record.importId ? { importId: record.importId } : {}),
      ...(record.importFingerprint ? { importFingerprint: record.importFingerprint } : {}),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
  return {
    id: record.id,
    date: dateOnly(record.occurredOn),
    amountPaise: record.amountPaise.toString(),
    source: record.source,
    note: record.note,
    ...(record.importId ? { importId: record.importId } : {}),
    ...(record.importFingerprint ? { importFingerprint: record.importFingerprint } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function serializeLoan(record: {
  id: string;
  direction: 'lent' | 'borrowed';
  person: string;
  principalPaise: bigint;
  startDate: Date;
  interestType: 'none' | 'simple';
  ratePercent: { toNumber(): number };
  ratePeriod: 'monthly' | 'quarterly' | 'yearly';
  dueDate: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: record.id,
    direction: record.direction,
    person: record.person,
    principal: record.principalPaise.toString(),
    startDate: dateOnly(record.startDate),
    interestType: record.interestType,
    rate: record.ratePercent.toNumber(),
    ratePeriod: record.ratePeriod,
    ...(record.dueDate ? { dueDate: dateOnly(record.dueDate) } : {}),
    ...(record.notes ? { notes: record.notes } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function serializeRepayment(record: {
  id: string;
  loanId: string;
  date: Date;
  kind: 'principal' | 'interest';
  amountPaise: bigint;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: record.id,
    loanId: record.loanId,
    date: dateOnly(record.date),
    kind: record.kind,
    amount: record.amountPaise.toString(),
    ...(record.note ? { note: record.note } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function serializeGoal(record: {
  id: string;
  name: string;
  targetPaise: bigint;
  deadline: Date;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: record.id,
    name: record.name,
    target: record.targetPaise.toString(),
    deadline: dateOnly(record.deadline),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function serializeSavingsEntry(record: {
  id: string;
  goalId: string;
  date: Date;
  amountPaise: bigint;
  type: 'contribution' | 'withdrawal';
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: record.id,
    goalId: record.goalId,
    date: dateOnly(record.date),
    amount: record.amountPaise.toString(),
    type: record.type,
    ...(record.note ? { note: record.note } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function toDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function notFound() {
  throw new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.');
}

function validateBackupRelations(data: z.infer<typeof appDataSchema>) {
  const loanIds = new Set(data.loans.map((loan) => loan.id));
  const goalIds = new Set(data.goals.map((goal) => goal.id));
  const sets = [
    data.loans.map((item) => item.id),
    data.payments.map((item) => item.id),
    data.expenses.map((item) => item.id),
    data.incomes.map((item) => item.id),
    data.budgets.map((item) => item.id),
    data.goals.map((item) => item.id),
    data.savingEntries.map((item) => item.id),
  ];
  if (sets.some((ids) => new Set(ids).size !== ids.length)) {
    throw new HttpError(400, 'INVALID_BACKUP', 'Every record must have a unique ID within its collection.');
  }
  if (data.payments.some((payment) => !loanIds.has(payment.loanId))) {
    throw new HttpError(400, 'INVALID_BACKUP', 'Every repayment must refer to a loan in the backup.');
  }
  if (data.savingEntries.some((entry) => !goalIds.has(entry.goalId))) {
    throw new HttpError(400, 'INVALID_BACKUP', 'Every savings entry must refer to a goal in the backup.');
  }
  if (new Set(data.budgets.map((budget) => budget.category)).size !== data.budgets.length) {
    throw new HttpError(400, 'INVALID_BACKUP', 'A backup may include only one budget per category.');
  }
}

async function writeUserAppData(userId: string, data: z.infer<typeof appDataSchema>, emptyOnly: boolean) {
  validateBackupRelations(data);
  const loanIds = new Map(data.loans.map((loan) => [loan.id, uuid()]));
  const goalIds = new Map(data.goals.map((goal) => [goal.id, uuid()]));

  await prisma.$transaction(async (tx) => {
    if (emptyOnly) {
      const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      if (!users.length) return notFound();
      const [transactions, loans, repayments, budgets, goals, entries] = await Promise.all([
        tx.transaction.count({ where: { userId } }),
        tx.loan.count({ where: { userId } }),
        tx.repayment.count({ where: { userId } }),
        tx.budget.count({ where: { userId } }),
        tx.savingsGoal.count({ where: { userId } }),
        tx.savingsEntry.count({ where: { userId } }),
      ]);
      if (transactions + loans + repayments + budgets + goals + entries > 0) {
        throw new HttpError(409, 'ACCOUNT_NOT_EMPTY', 'Local data can only be imported into an empty account.');
      }
    } else {
      await tx.savingsEntry.deleteMany({ where: { userId } });
      await tx.repayment.deleteMany({ where: { userId } });
      await tx.transaction.deleteMany({ where: { userId } });
      await tx.savingsGoal.deleteMany({ where: { userId } });
      await tx.loan.deleteMany({ where: { userId } });
      await tx.budget.deleteMany({ where: { userId } });
    }

    if (data.loans.length) {
      await tx.loan.createMany({
        data: data.loans.map((loan) => ({
          id: loanIds.get(loan.id),
          userId,
          direction: loan.direction,
          person: loan.person,
          principalPaise: BigInt(loan.principal),
          startDate: toDate(loan.startDate),
          interestType: loan.interestType,
          ratePercent: loan.rate,
          ratePeriod: loan.ratePeriod,
          dueDate: loan.dueDate ? toDate(loan.dueDate) : null,
          notes: loan.notes,
        })),
      });
    }
    if (data.payments.length) {
      await tx.repayment.createMany({
        data: data.payments.map((payment) => ({
          userId,
          loanId: loanIds.get(payment.loanId)!,
          date: toDate(payment.date),
          kind: payment.kind,
          amountPaise: BigInt(payment.amount),
          note: payment.note,
        })),
      });
    }
    const transactionData = [
      ...data.expenses.map((expense) => ({
        userId,
        kind: 'expense' as const,
        occurredOn: toDate(expense.date),
        amountPaise: BigInt(expense.amount),
        category: expense.category,
        paymentMethod: toDatabasePaymentMethod(expense.method),
        description: expense.description,
      })),
      ...data.incomes.map((income) => ({
        userId,
        kind: 'income' as const,
        occurredOn: toDate(income.date),
        amountPaise: BigInt(income.amount),
        source: income.source,
        note: income.note,
      })),
    ];
    if (transactionData.length) await tx.transaction.createMany({ data: transactionData });
    if (data.budgets.length) {
      await tx.budget.createMany({
        data: data.budgets.map((budget) => ({
          userId,
          category: budget.category,
          limitPaise: BigInt(budget.limit),
        })),
      });
    }
    if (data.goals.length) {
      await tx.savingsGoal.createMany({
        data: data.goals.map((goal) => ({
          id: goalIds.get(goal.id),
          userId,
          name: goal.name,
          targetPaise: BigInt(goal.target),
          deadline: toDate(goal.deadline),
        })),
      });
    }
    if (data.savingEntries.length) {
      await tx.savingsEntry.createMany({
        data: data.savingEntries.map((entry) => ({
          userId,
          goalId: goalIds.get(entry.goalId)!,
          date: toDate(entry.date),
          amountPaise: BigInt(entry.amount),
          type: entry.type,
          note: entry.note,
        })),
      });
    }
    await tx.user.update({
      where: { id: userId },
      data: { displayName: data.settings.name, theme: data.settings.theme },
    });
  });
}

export async function registerResourceRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get('/me', { preHandler: authenticate }, async (request) => {
    const user = await prisma.user.findUnique({
      where: { id: request.user.sub },
      select: { id: true, email: true, displayName: true, theme: true },
    });
    if (!user) return notFound();
    return { user };
  });

  api.patch('/me', { preHandler: authenticate, schema: { body: userPreferencesSchema } }, async (request) => {
    const { displayName, theme } = request.body;
    const user = await prisma.user.update({
      where: { id: request.user.sub },
      data: { ...(displayName ? { displayName } : {}), ...(theme ? { theme } : {}) },
      select: { id: true, email: true, displayName: true, theme: true },
    });
    return { user };
  });

  api.get('/expenses', { preHandler: authenticate }, async (request) => {
    const records = await prisma.transaction.findMany({
      where: { userId: request.user.sub, kind: 'expense' },
      orderBy: [{ occurredOn: 'desc' }, { id: 'desc' }],
    });
    return records.map(serializeTransaction);
  });

  api.post('/expenses', { preHandler: authenticate, schema: { body: expenseRecordSchema } }, async (request, reply) => {
    const requestId = request.headers['idempotency-key'];
    const parsedRequestId = typeof requestId === 'string' ? z.string().uuid().safeParse(requestId) : undefined;
    if (requestId !== undefined && !parsedRequestId?.success) {
      throw new HttpError(400, 'INVALID_IDEMPOTENCY_KEY', 'The idempotency key must be a UUID.');
    }

    const idempotencyId = parsedRequestId?.success ? parsedRequestId.data : undefined;
    if (idempotencyId) {
      const existing = await prisma.transaction.findFirst({
        where: { id: idempotencyId, userId: request.user.sub, kind: 'expense' },
      });
      if (existing) return reply.send(serializeTransaction(existing));
    }

    await assertDemoCapacity(request, reply);
    try {
      const record = await prisma.transaction.create({
        data: {
          ...(idempotencyId ? { id: idempotencyId } : {}),
          userId: request.user.sub,
          kind: 'expense',
          occurredOn: toDate(request.body.date),
          amountPaise: BigInt(request.body.amountPaise),
          category: request.body.category,
          paymentMethod: toDatabasePaymentMethod(request.body.method),
          description: request.body.description,
        },
      });
      return reply.status(201).send(serializeTransaction(record));
    } catch (error) {
      if (idempotencyId && typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        const existing = await prisma.transaction.findFirst({
          where: { id: idempotencyId, userId: request.user.sub, kind: 'expense' },
        });
        if (existing) return reply.send(serializeTransaction(existing));
      }
      throw error;
    }
  });

  api.get('/expenses/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request) => {
    const record = await prisma.transaction.findFirst({
      where: { id: request.params.id, userId: request.user.sub, kind: 'expense' },
    });
    if (!record) return notFound();
    return serializeTransaction(record);
  });

  api.put(
    '/expenses/:id',
    { preHandler: authenticate, schema: { params: idParams, body: expenseRecordSchema } },
    async (request) => {
      const updated = await prisma.transaction.updateMany({
        where: { id: request.params.id, userId: request.user.sub, kind: 'expense' },
        data: {
          occurredOn: toDate(request.body.date),
          amountPaise: BigInt(request.body.amountPaise),
          category: request.body.category,
          paymentMethod: toDatabasePaymentMethod(request.body.method),
          description: request.body.description,
        },
      });
      if (updated.count !== 1) return notFound();
      const record = await prisma.transaction.findFirst({
        where: { id: request.params.id, userId: request.user.sub, kind: 'expense' },
      });
      if (!record) return notFound();
      return serializeTransaction(record);
    },
  );

  api.delete('/expenses/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request, reply) => {
    const removed = await prisma.transaction.deleteMany({
      where: { id: request.params.id, userId: request.user.sub, kind: 'expense' },
    });
    if (removed.count !== 1) return notFound();
    return reply.status(204).send();
  });

  api.get('/incomes', { preHandler: authenticate }, async (request) => {
    const records = await prisma.transaction.findMany({
      where: { userId: request.user.sub, kind: 'income' },
      orderBy: [{ occurredOn: 'desc' }, { id: 'desc' }],
    });
    return records.map(serializeTransaction);
  });

  api.post(
    '/incomes',
    { preHandler: [authenticate, assertDemoCapacity], schema: { body: incomeRecordSchema } },
    async (request, reply) => {
      const record = await prisma.transaction.create({
        data: {
          userId: request.user.sub,
          kind: 'income',
          occurredOn: toDate(request.body.date),
          amountPaise: BigInt(request.body.amountPaise),
          source: request.body.source,
          note: request.body.note,
        },
      });
      return reply.status(201).send(serializeTransaction(record));
    },
  );

  api.get('/incomes/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request) => {
    const record = await prisma.transaction.findFirst({
      where: { id: request.params.id, userId: request.user.sub, kind: 'income' },
    });
    if (!record) return notFound();
    return serializeTransaction(record);
  });

  api.put(
    '/incomes/:id',
    { preHandler: authenticate, schema: { params: idParams, body: incomeRecordSchema } },
    async (request) => {
      const updated = await prisma.transaction.updateMany({
        where: { id: request.params.id, userId: request.user.sub, kind: 'income' },
        data: {
          occurredOn: toDate(request.body.date),
          amountPaise: BigInt(request.body.amountPaise),
          source: request.body.source,
          note: request.body.note,
        },
      });
      if (updated.count !== 1) return notFound();
      const record = await prisma.transaction.findFirst({
        where: { id: request.params.id, userId: request.user.sub, kind: 'income' },
      });
      if (!record) return notFound();
      return serializeTransaction(record);
    },
  );

  api.delete('/incomes/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request, reply) => {
    const removed = await prisma.transaction.deleteMany({
      where: { id: request.params.id, userId: request.user.sub, kind: 'income' },
    });
    if (removed.count !== 1) return notFound();
    return reply.status(204).send();
  });

  api.get('/loans', { preHandler: authenticate, schema: { querystring: directionQuery } }, async (request) => {
    const loans = await prisma.loan.findMany({
      where: { userId: request.user.sub, ...(request.query.direction ? { direction: request.query.direction } : {}) },
      orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
    });
    return loans.map(serializeLoan);
  });

  api.post(
    '/loans',
    { preHandler: [authenticate, assertDemoCapacity], schema: { body: loanRecordSchema } },
    async (request, reply) => {
      const loan = await prisma.loan.create({
        data: {
          userId: request.user.sub,
          direction: request.body.direction,
          person: request.body.person,
          principalPaise: BigInt(request.body.principalPaise),
          startDate: toDate(request.body.startDate),
          interestType: request.body.interestType,
          ratePercent: request.body.rate,
          ratePeriod: request.body.ratePeriod,
          dueDate: request.body.dueDate ? toDate(request.body.dueDate) : null,
          notes: request.body.notes,
        },
      });
      return reply.status(201).send(serializeLoan(loan));
    },
  );

  api.get('/loans/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request) => {
    const loan = await prisma.loan.findFirst({ where: { id: request.params.id, userId: request.user.sub } });
    if (!loan) return notFound();
    return serializeLoan(loan);
  });

  api.patch(
    '/loans/:id',
    { preHandler: authenticate, schema: { params: idParams, body: loanPatchSchema } },
    async (request) => {
      const body = request.body;
      const updated = await prisma.loan.updateMany({
        where: { id: request.params.id, userId: request.user.sub },
        data: {
          ...(body.direction ? { direction: body.direction } : {}),
          ...(body.person ? { person: body.person } : {}),
          ...(body.principalPaise ? { principalPaise: BigInt(body.principalPaise) } : {}),
          ...(body.startDate ? { startDate: toDate(body.startDate) } : {}),
          ...(body.interestType ? { interestType: body.interestType } : {}),
          ...(body.rate !== undefined ? { ratePercent: body.rate } : {}),
          ...(body.ratePeriod ? { ratePeriod: body.ratePeriod } : {}),
          ...(body.dueDate !== undefined ? { dueDate: body.dueDate ? toDate(body.dueDate) : null } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
      });
      if (updated.count !== 1) return notFound();
      const loan = await prisma.loan.findFirst({ where: { id: request.params.id, userId: request.user.sub } });
      if (!loan) return notFound();
      return serializeLoan(loan);
    },
  );

  api.delete('/loans/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request, reply) => {
    const removed = await prisma.loan.deleteMany({ where: { id: request.params.id, userId: request.user.sub } });
    if (removed.count !== 1) return notFound();
    return reply.status(204).send();
  });

  api.get(
    '/loans/:loanId/repayments',
    { preHandler: authenticate, schema: { params: loanParams } },
    async (request) => {
      const loan = await prisma.loan.findFirst({
        where: { id: request.params.loanId, userId: request.user.sub },
        select: { id: true },
      });
      if (!loan) return notFound();
      const repayments = await prisma.repayment.findMany({
        where: { userId: request.user.sub, loanId: loan.id },
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
      });
      return repayments.map(serializeRepayment);
    },
  );

  api.post(
    '/loans/:loanId/repayments',
    { preHandler: [authenticate, assertDemoCapacity], schema: { params: loanParams, body: repaymentRecordSchema } },
    async (request, reply) => {
      const loan = await prisma.loan.findFirst({
        where: { id: request.params.loanId, userId: request.user.sub },
        select: { id: true },
      });
      if (!loan) return notFound();
      const repayment = await prisma.repayment.create({
        data: {
          userId: request.user.sub,
          loanId: loan.id,
          date: toDate(request.body.date),
          kind: request.body.kind,
          amountPaise: BigInt(request.body.amountPaise),
          note: request.body.note,
        },
      });
      return reply.status(201).send(serializeRepayment(repayment));
    },
  );

  api.get(
    '/loans/:loanId/repayments/:id',
    { preHandler: authenticate, schema: { params: repaymentParams } },
    async (request) => {
      const repayment = await prisma.repayment.findFirst({
        where: { id: request.params.id, loanId: request.params.loanId, userId: request.user.sub },
      });
      if (!repayment) return notFound();
      return serializeRepayment(repayment);
    },
  );

  api.patch(
    '/loans/:loanId/repayments/:id',
    { preHandler: authenticate, schema: { params: repaymentParams, body: repaymentPatchSchema } },
    async (request) => {
      const body = request.body;
      const updated = await prisma.repayment.updateMany({
        where: { id: request.params.id, loanId: request.params.loanId, userId: request.user.sub },
        data: {
          ...(body.date ? { date: toDate(body.date) } : {}),
          ...(body.kind ? { kind: body.kind } : {}),
          ...(body.amountPaise ? { amountPaise: BigInt(body.amountPaise) } : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
        },
      });
      if (updated.count !== 1) return notFound();
      const repayment = await prisma.repayment.findFirst({
        where: { id: request.params.id, loanId: request.params.loanId, userId: request.user.sub },
      });
      if (!repayment) return notFound();
      return serializeRepayment(repayment);
    },
  );

  api.delete(
    '/loans/:loanId/repayments/:id',
    { preHandler: authenticate, schema: { params: repaymentParams } },
    async (request, reply) => {
      const removed = await prisma.repayment.deleteMany({
        where: { id: request.params.id, loanId: request.params.loanId, userId: request.user.sub },
      });
      if (removed.count !== 1) return notFound();
      return reply.status(204).send();
    },
  );

  api.delete('/repayments/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request, reply) => {
    const removed = await prisma.repayment.deleteMany({
      where: { id: request.params.id, userId: request.user.sub },
    });
    if (removed.count !== 1) return notFound();
    return reply.status(204).send();
  });

  api.get('/budgets', { preHandler: authenticate }, async (request) => {
    const budgets = await prisma.budget.findMany({ where: { userId: request.user.sub }, orderBy: { category: 'asc' } });
    return budgets.map((budget) => ({
      id: budget.id,
      category: budget.category,
      limit: budget.limitPaise.toString(),
      createdAt: budget.createdAt,
      updatedAt: budget.updatedAt,
    }));
  });

  api.post('/budgets', { preHandler: authenticate, schema: { body: budgetRecordSchema } }, async (request, reply) => {
    const existing = await prisma.budget.findUnique({
      where: { userId_category: { userId: request.user.sub, category: request.body.category } },
      select: { id: true },
    });
    if (!existing) await assertDemoCapacity(request, reply);
    const budget = await prisma.budget.upsert({
      where: { userId_category: { userId: request.user.sub, category: request.body.category } },
      create: {
        userId: request.user.sub,
        category: request.body.category,
        limitPaise: BigInt(request.body.limitPaise),
      },
      update: { limitPaise: BigInt(request.body.limitPaise) },
    });
    return reply.status(existing ? 200 : 201).send({
      id: budget.id,
      category: budget.category,
      limit: budget.limitPaise.toString(),
      createdAt: budget.createdAt,
      updatedAt: budget.updatedAt,
    });
  });

  api.get('/budgets/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request) => {
    const budget = await prisma.budget.findFirst({ where: { id: request.params.id, userId: request.user.sub } });
    if (!budget) return notFound();
    return {
      id: budget.id,
      category: budget.category,
      limit: budget.limitPaise.toString(),
      createdAt: budget.createdAt,
      updatedAt: budget.updatedAt,
    };
  });

  api.patch(
    '/budgets/:id',
    { preHandler: authenticate, schema: { params: idParams, body: budgetPatchSchema } },
    async (request) => {
      const updated = await prisma.budget.updateMany({
        where: { id: request.params.id, userId: request.user.sub },
        data: {
          ...(request.body.category ? { category: request.body.category } : {}),
          ...(request.body.limitPaise ? { limitPaise: BigInt(request.body.limitPaise) } : {}),
        },
      });
      if (updated.count !== 1) return notFound();
      const budget = await prisma.budget.findFirst({ where: { id: request.params.id, userId: request.user.sub } });
      if (!budget) return notFound();
      return {
        id: budget.id,
        category: budget.category,
        limit: budget.limitPaise.toString(),
        createdAt: budget.createdAt,
        updatedAt: budget.updatedAt,
      };
    },
  );

  api.delete('/budgets/:id', { preHandler: authenticate, schema: { params: idParams } }, async (request, reply) => {
    const removed = await prisma.budget.deleteMany({ where: { id: request.params.id, userId: request.user.sub } });
    if (removed.count !== 1) return notFound();
    return reply.status(204).send();
  });

  api.get('/savings/goals', { preHandler: authenticate }, async (request) => {
    const goals = await prisma.savingsGoal.findMany({
      where: { userId: request.user.sub },
      orderBy: [{ deadline: 'asc' }, { id: 'asc' }],
    });
    return goals.map(serializeGoal);
  });

  api.post(
    '/savings/goals',
    { preHandler: [authenticate, assertDemoCapacity], schema: { body: savingsGoalRecordSchema } },
    async (request, reply) => {
      const goal = await prisma.savingsGoal.create({
        data: {
          userId: request.user.sub,
          name: request.body.name,
          targetPaise: BigInt(request.body.targetPaise),
          deadline: toDate(request.body.deadline),
        },
      });
      return reply.status(201).send(serializeGoal(goal));
    },
  );

  api.get('/savings/goals/:goalId', { preHandler: authenticate, schema: { params: goalParams } }, async (request) => {
    const goal = await prisma.savingsGoal.findFirst({
      where: { id: request.params.goalId, userId: request.user.sub },
    });
    if (!goal) return notFound();
    return serializeGoal(goal);
  });

  api.patch(
    '/savings/goals/:goalId',
    { preHandler: authenticate, schema: { params: goalParams, body: goalPatchSchema } },
    async (request) => {
      const body = request.body;
      const updated = await prisma.savingsGoal.updateMany({
        where: { id: request.params.goalId, userId: request.user.sub },
        data: {
          ...(body.name ? { name: body.name } : {}),
          ...(body.targetPaise ? { targetPaise: BigInt(body.targetPaise) } : {}),
          ...(body.deadline ? { deadline: toDate(body.deadline) } : {}),
        },
      });
      if (updated.count !== 1) return notFound();
      const goal = await prisma.savingsGoal.findFirst({
        where: { id: request.params.goalId, userId: request.user.sub },
      });
      if (!goal) return notFound();
      return serializeGoal(goal);
    },
  );

  api.delete(
    '/savings/goals/:goalId',
    { preHandler: authenticate, schema: { params: goalParams } },
    async (request, reply) => {
      const removed = await prisma.savingsGoal.deleteMany({
        where: { id: request.params.goalId, userId: request.user.sub },
      });
      if (removed.count !== 1) return notFound();
      return reply.status(204).send();
    },
  );

  api.get(
    '/savings/goals/:goalId/entries',
    { preHandler: authenticate, schema: { params: goalParams } },
    async (request) => {
      const goal = await prisma.savingsGoal.findFirst({
        where: { id: request.params.goalId, userId: request.user.sub },
        select: { id: true },
      });
      if (!goal) return notFound();
      const entries = await prisma.savingsEntry.findMany({
        where: { userId: request.user.sub, goalId: goal.id },
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
      });
      return entries.map(serializeSavingsEntry);
    },
  );

  api.post(
    '/savings/goals/:goalId/entries',
    { preHandler: [authenticate, assertDemoCapacity], schema: { params: goalParams, body: savingsEntryRecordSchema } },
    async (request, reply) => {
      const goal = await prisma.savingsGoal.findFirst({
        where: { id: request.params.goalId, userId: request.user.sub },
        select: { id: true },
      });
      if (!goal) return notFound();
      const entry = await prisma.savingsEntry.create({
        data: {
          userId: request.user.sub,
          goalId: goal.id,
          date: toDate(request.body.date),
          amountPaise: BigInt(request.body.amountPaise),
          type: request.body.type,
          note: request.body.note,
        },
      });
      return reply.status(201).send(serializeSavingsEntry(entry));
    },
  );

  api.get(
    '/savings/entries/:entryId',
    { preHandler: authenticate, schema: { params: entryParams } },
    async (request) => {
      const entry = await prisma.savingsEntry.findFirst({
        where: { id: request.params.entryId, userId: request.user.sub },
      });
      if (!entry) return notFound();
      return serializeSavingsEntry(entry);
    },
  );

  api.patch(
    '/savings/entries/:entryId',
    { preHandler: authenticate, schema: { params: entryParams, body: savingsEntryPatchSchema } },
    async (request) => {
      const body = request.body;
      const updated = await prisma.savingsEntry.updateMany({
        where: { id: request.params.entryId, userId: request.user.sub },
        data: {
          ...(body.date ? { date: toDate(body.date) } : {}),
          ...(body.amountPaise ? { amountPaise: BigInt(body.amountPaise) } : {}),
          ...(body.type ? { type: body.type } : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
        },
      });
      if (updated.count !== 1) return notFound();
      const entry = await prisma.savingsEntry.findFirst({
        where: { id: request.params.entryId, userId: request.user.sub },
      });
      if (!entry) return notFound();
      return serializeSavingsEntry(entry);
    },
  );

  api.delete(
    '/savings/entries/:entryId',
    { preHandler: authenticate, schema: { params: entryParams } },
    async (request, reply) => {
      const removed = await prisma.savingsEntry.deleteMany({
        where: { id: request.params.entryId, userId: request.user.sub },
      });
      if (removed.count !== 1) return notFound();
      return reply.status(204).send();
    },
  );

  api.get('/app-data', { preHandler: authenticate }, async (request) => {
    const userId = request.user.sub;
    const [user, transactions, loans, repayments, budgets, goals, savingsEntries] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { theme: true, displayName: true } }),
      prisma.transaction.findMany({ where: { userId }, orderBy: [{ occurredOn: 'desc' }, { id: 'desc' }] }),
      prisma.loan.findMany({ where: { userId }, orderBy: [{ startDate: 'desc' }, { id: 'desc' }] }),
      prisma.repayment.findMany({ where: { userId }, orderBy: [{ date: 'desc' }, { id: 'desc' }] }),
      prisma.budget.findMany({ where: { userId }, orderBy: { category: 'asc' } }),
      prisma.savingsGoal.findMany({ where: { userId }, orderBy: [{ deadline: 'asc' }, { id: 'asc' }] }),
      prisma.savingsEntry.findMany({ where: { userId }, orderBy: [{ date: 'desc' }, { id: 'desc' }] }),
    ]);
    if (!user) return notFound();
    return {
      loans: loans.map((loan) => ({
        id: loan.id,
        direction: loan.direction,
        person: loan.person,
        principal: loan.principalPaise.toString(),
        startDate: dateOnly(loan.startDate),
        interestType: loan.interestType,
        rate: loan.ratePercent.toNumber(),
        ratePeriod: loan.ratePeriod,
        ...(loan.dueDate ? { dueDate: dateOnly(loan.dueDate) } : {}),
        ...(loan.notes ? { notes: loan.notes } : {}),
      })),
      payments: repayments.map((payment) => ({
        id: payment.id,
        loanId: payment.loanId,
        date: dateOnly(payment.date),
        kind: payment.kind,
        amount: payment.amountPaise.toString(),
        ...(payment.note ? { note: payment.note } : {}),
      })),
      expenses: transactions
        .filter((record) => record.kind === 'expense')
        .map((record) => ({
          id: record.id,
          date: dateOnly(record.occurredOn),
          amount: record.amountPaise.toString(),
          category: record.category,
          method: fromDatabasePaymentMethod(record.paymentMethod),
          description: record.description,
          ...(record.importId ? { importId: record.importId } : {}),
          ...(record.importFingerprint ? { importFingerprint: record.importFingerprint } : {}),
        })),
      incomes: transactions
        .filter((record) => record.kind === 'income')
        .map((record) => ({
          id: record.id,
          date: dateOnly(record.occurredOn),
          amount: record.amountPaise.toString(),
          source: record.source,
          ...(record.note ? { note: record.note } : {}),
          ...(record.importId ? { importId: record.importId } : {}),
          ...(record.importFingerprint ? { importFingerprint: record.importFingerprint } : {}),
        })),
      budgets: budgets.map((budget) => ({
        id: budget.id,
        category: budget.category,
        limit: budget.limitPaise.toString(),
      })),
      goals: goals.map((goal) => ({
        id: goal.id,
        name: goal.name,
        target: goal.targetPaise.toString(),
        deadline: dateOnly(goal.deadline),
      })),
      savingEntries: savingsEntries.map((entry) => ({
        id: entry.id,
        goalId: entry.goalId,
        date: dateOnly(entry.date),
        amount: entry.amountPaise.toString(),
        type: entry.type,
        ...(entry.note ? { note: entry.note } : {}),
      })),
      settings: { theme: user.theme, name: user.displayName },
    };
  });

  api.put(
    '/app-data',
    { preHandler: [authenticate, rejectDemoBackupImport], schema: { body: appDataSchema } },
    async (request, reply) => {
      await writeUserAppData(request.user.sub, request.body, false);
      return reply.send({ ok: true });
    },
  );

  api.post(
    '/import/local-data',
    { preHandler: [authenticate, rejectDemoBackupImport], schema: { body: phase1BackupSchema } },
    async (request, reply) => {
      await writeUserAppData(request.user.sub, request.body.data, true);
      return reply.status(201).send({ imported: true });
    },
  );
}
