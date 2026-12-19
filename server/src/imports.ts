import { createHash, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  buildDuplicateKey,
  createImportRequestSchema,
  existingImportsQuerySchema,
  type ImportRow,
} from '@endorfin/shared';
import { z } from 'zod';
import { authenticate } from './auth.js';
import { HttpError } from './errors.js';
import { prisma } from './prisma.js';

const idParams = z.object({ id: z.string().uuid() });
const MAX_DEMO_IMPORT_ROWS = 100;
const MAX_DEMO_RECORDS = 100;
const bodyLimit = 2 * 1024 * 1024;
const databasePaymentMethods: Record<
  NonNullable<ImportRow['paymentMethod']>,
  'UPI' | 'Cash' | 'Card' | 'BankTransfer'
> = {
  UPI: 'UPI',
  Cash: 'Cash',
  Card: 'Card',
  'Bank transfer': 'BankTransfer',
};

function toDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function fingerprint(row: ImportRow, occurrence: number) {
  return createHash('sha256')
    .update(
      buildDuplicateKey(
        {
          date: row.date,
          amountPaise: row.amountPaise,
          description: row.description,
          ...(row.externalRef ? { externalRef: row.externalRef } : {}),
        },
        occurrence,
      ),
    )
    .digest('hex');
}

function fingerprintRows(rows: ImportRow[]) {
  const counts = new Map<string, number>();
  return rows.map((row) => {
    const identity = buildDuplicateKey(
      {
        date: row.date,
        amountPaise: row.amountPaise,
        description: row.description,
        ...(row.externalRef ? { externalRef: row.externalRef } : {}),
      },
      0,
    );
    const occurrence = (counts.get(identity) ?? 0) + 1;
    counts.set(identity, occurrence);
    return { row, fingerprint: fingerprint(row, occurrence) };
  });
}

function serializeImport(record: {
  id: string;
  rowCount: number;
  insertedCount: number;
  skippedCount: number;
  totalIncomePaise: bigint;
  totalExpensePaise: bigint;
  dateFrom: Date;
  dateTo: Date;
  createdAt: Date;
  undoneAt: Date | null;
}) {
  return {
    importId: record.id,
    rowCount: record.rowCount,
    insertedCount: record.insertedCount,
    skippedCount: record.skippedCount,
    totalIncomePaise: record.totalIncomePaise.toString(),
    totalExpensePaise: record.totalExpensePaise.toString(),
    dateFrom: record.dateFrom.toISOString().slice(0, 10),
    dateTo: record.dateTo.toISOString().slice(0, 10),
    createdAt: record.createdAt,
    undoneAt: record.undoneAt,
  };
}

function validationError(error: z.ZodError): never {
  const indices = new Set(
    error.issues
      .map((issue) => issue.path[1])
      .filter((index): index is number => typeof index === 'number' && index >= 0),
  );
  const details = [...indices]
    .sort((a, b) => a - b)
    .map((index) => ({ path: String(index + 1), message: 'Invalid row.' }));
  throw new HttpError(
    422,
    'IMPORT_VALIDATION_FAILED',
    'The import request is invalid. Review the listed row numbers.',
    details.length ? details : [{ path: 'request', message: 'Invalid import request.' }],
  );
}

async function createImport(userId: string, input: z.infer<typeof createImportRequestSchema>) {
  return prisma.$transaction(
    async (tx) => {
      const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      if (!users.length) throw new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.');

      const previous = await tx.import.findUnique({ where: { id: input.importId } });
      if (previous) {
        if (previous.userId !== userId) throw new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.');
        return { result: serializeImport(previous), created: false };
      }

      const fingerprints = fingerprintRows(input.rows);
      const existing = await tx.transaction.findMany({
        where: {
          userId,
          importFingerprint: { in: fingerprints.map(({ fingerprint: value }) => value) },
        },
        select: { importFingerprint: true },
      });
      const existingFingerprints = new Set(existing.map((record) => record.importFingerprint));
      const candidates = fingerprints.filter(({ fingerprint: value }) => !existingFingerprints.has(value));
      const dateFrom = input.rows.reduce((min, row) => (row.date < min ? row.date : min), input.rows[0].date);
      const dateTo = input.rows.reduce((max, row) => (row.date > max ? row.date : max), input.rows[0].date);

      const user = await tx.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
      if (user?.isDemo) {
        if (input.rows.length > MAX_DEMO_IMPORT_ROWS) {
          throw new HttpError(429, 'DEMO_IMPORT_LIMIT_REACHED', 'Demo accounts can import up to 100 rows at a time.');
        }
        const [transactions, loans, repayments, budgets, goals, entries] = await Promise.all([
          tx.transaction.count({ where: { userId } }),
          tx.loan.count({ where: { userId } }),
          tx.repayment.count({ where: { userId } }),
          tx.budget.count({ where: { userId } }),
          tx.savingsGoal.count({ where: { userId } }),
          tx.savingsEntry.count({ where: { userId } }),
        ]);
        const usedRecords = transactions + loans + repayments + budgets + goals + entries;
        if (usedRecords + candidates.length > MAX_DEMO_RECORDS) {
          throw new HttpError(429, 'DEMO_RECORD_LIMIT_REACHED', 'This demo account has reached its record limit.');
        }
      }

      await tx.import.create({
        data: {
          id: input.importId,
          userId,
          rowCount: input.rows.length,
          insertedCount: 0,
          skippedCount: input.rows.length,
          totalIncomePaise: 0n,
          totalExpensePaise: 0n,
          dateFrom: toDate(dateFrom),
          dateTo: toDate(dateTo),
        },
      });

      const insertedCount = candidates.length
        ? (
            await tx.transaction.createMany({
              data: candidates.map(({ row, fingerprint: value }) => ({
                id: randomUUID(),
                userId,
                kind: row.type,
                occurredOn: toDate(row.date),
                amountPaise: BigInt(row.amountPaise),
                category: row.type === 'expense' ? row.category : null,
                paymentMethod:
                  row.type === 'expense' && row.paymentMethod ? databasePaymentMethods[row.paymentMethod] : null,
                source: row.type === 'income' ? row.description : null,
                description: row.description,
                recordSource: 'import',
                importId: input.importId,
                externalRef: row.externalRef ?? null,
                importFingerprint: value,
              })),
              skipDuplicates: true,
            })
          ).count
        : 0;
      const totals = await tx.transaction.groupBy({
        by: ['kind'],
        where: { userId, importId: input.importId },
        _sum: { amountPaise: true },
      });
      const totalIncomePaise = totals.find((item) => item.kind === 'income')?._sum.amountPaise ?? 0n;
      const totalExpensePaise = totals.find((item) => item.kind === 'expense')?._sum.amountPaise ?? 0n;
      const updated = await tx.import.update({
        where: { id: input.importId },
        data: {
          insertedCount,
          skippedCount: input.rows.length - insertedCount,
          totalIncomePaise,
          totalExpensePaise,
        },
      });
      return { result: serializeImport(updated), created: true };
    },
    { maxWait: 10_000, timeout: 30_000 },
  );
}

export async function registerImportRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();
  const userRateLimit = {
    max: 10,
    timeWindow: '1 minute',
    hook: 'preHandler' as const,
    keyGenerator: (request: { user: { sub: string } }) => request.user.sub,
  };

  api.get(
    '/imports/existing',
    {
      preHandler: authenticate,
      config: { rateLimit: userRateLimit },
      schema: { querystring: existingImportsQuerySchema },
    },
    async (request) => {
      const { from, to } = request.query;
      const records = await prisma.transaction.findMany({
        where: {
          userId: request.user.sub,
          occurredOn: { gte: toDate(from), lte: toDate(to) },
        },
        select: {
          occurredOn: true,
          amountPaise: true,
          kind: true,
          importFingerprint: true,
        },
        orderBy: { occurredOn: 'asc' },
      });
      return {
        fingerprints: records.flatMap((record) => (record.importFingerprint ? [record.importFingerprint] : [])),
        transactions: records.map((record) => ({
          date: record.occurredOn.toISOString().slice(0, 10),
          amountPaise: record.amountPaise.toString(),
          type: record.kind,
        })),
      };
    },
  );

  api.post(
    '/imports',
    {
      preHandler: authenticate,
      bodyLimit,
      config: { rateLimit: userRateLimit },
    },
    async (request, reply) => {
      const parsed = createImportRequestSchema.safeParse(request.body);
      if (!parsed.success) validationError(parsed.error);
      const outcome = await createImport(request.user.sub, parsed.data);
      request.log.info(
        {
          importId: parsed.data.importId,
          rowCount: outcome.result.rowCount,
          insertedCount: outcome.result.insertedCount,
          skippedCount: outcome.result.skippedCount,
        },
        'Transaction CSV import completed',
      );
      return reply.code(outcome.created ? 201 : 200).send(outcome.result);
    },
  );

  api.get('/imports', { preHandler: authenticate, config: { rateLimit: userRateLimit } }, async (request) => {
    const records = await prisma.import.findMany({
      where: { userId: request.user.sub },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { items: records.map(serializeImport) };
  });

  api.post(
    '/imports/:id/undo',
    {
      preHandler: authenticate,
      config: { rateLimit: userRateLimit },
      schema: { params: idParams },
    },
    async (request) => {
      const result = await prisma.$transaction(async (tx) => {
        const imported = await tx.import.findFirst({
          where: { id: request.params.id, userId: request.user.sub },
        });
        if (!imported) throw new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.');
        if (imported.undoneAt) return { deletedCount: 0, undoneAt: imported.undoneAt };
        const deleted = await tx.transaction.deleteMany({
          where: { userId: request.user.sub, importId: imported.id },
        });
        const undoneAt = new Date();
        await tx.import.update({ where: { id: imported.id }, data: { undoneAt } });
        return { deletedCount: deleted.count, undoneAt };
      });
      request.log.info(
        { importId: request.params.id, deletedCount: result.deletedCount },
        'Transaction CSV import undone',
      );
      return { importId: request.params.id, ...result };
    },
  );
}
