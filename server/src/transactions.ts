import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { Prisma } from '@prisma/client';
import { pageQuerySchema } from '@endorfin/shared';
import { z } from 'zod';
import { authenticate } from './auth.js';
import { HttpError } from './errors.js';
import { prisma } from './prisma.js';

const sourceKinds = ['expense', 'income', 'loan', 'payment', 'saving'] as const;
const cursorSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.enum(sourceKinds),
  id: z.string().uuid(),
});

type FeedRow = {
  source_id: string;
  source_kind: (typeof sourceKinds)[number];
  occurred_on: Date;
  type: string;
  category: string;
  title: string;
  detail: string;
  amount_paise: bigint;
  direction: 'in' | 'out';
};

function decodeCursor(cursor: string | undefined) {
  if (!cursor) return undefined;
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
  } catch {
    throw new HttpError(400, 'INVALID_CURSOR', 'The transaction cursor is invalid.');
  }
}

function encodeCursor(row: FeedRow) {
  return Buffer.from(
    JSON.stringify({
      date: row.occurred_on.toISOString().slice(0, 10),
      source: row.source_kind,
      id: row.source_id,
    }),
  ).toString('base64url');
}

export async function registerTransactionRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get('/transactions', { preHandler: authenticate, schema: { querystring: pageQuerySchema } }, async (request) => {
    const userId = request.user.sub;
    const { cursor, limit, from, to, type, category, q } = request.query;
    const decodedCursor = decodeCursor(cursor);
    const conditions: Prisma.Sql[] = [];

    if (from) conditions.push(Prisma.sql`occurred_on >= ${new Date(`${from}T00:00:00.000Z`)}`);
    if (to) {
      const exclusiveEnd = new Date(`${to}T00:00:00.000Z`);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      conditions.push(Prisma.sql`occurred_on < ${exclusiveEnd}`);
    }
    if (type) conditions.push(Prisma.sql`type = ${type}`);
    if (category) conditions.push(Prisma.sql`category = ${category}`);
    if (q) {
      const search = `%${q}%`;
      conditions.push(Prisma.sql`(title ILIKE ${search} OR detail ILIKE ${search} OR category ILIKE ${search})`);
    }
    if (decodedCursor) {
      conditions.push(
        Prisma.sql`(occurred_on, source_kind, source_id) < (${new Date(`${decodedCursor.date}T00:00:00.000Z`)}, ${decodedCursor.source}, ${decodedCursor.id}::uuid)`,
      );
    }
    const filters = conditions.length ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;

    const rows = await prisma.$queryRaw<FeedRow[]>(Prisma.sql`
      WITH feed AS (
        SELECT id AS source_id, 'expense'::text AS source_kind, occurred_on, 'expense'::text AS type,
          category::text AS category, description AS title, COALESCE(payment_method::text, '') AS detail,
          amount_paise, 'out'::text AS direction
        FROM transactions
        WHERE user_id = ${userId}::uuid AND kind = 'expense'
        UNION ALL
        SELECT id AS source_id, 'income'::text AS source_kind, occurred_on, 'income'::text AS type,
          'Income'::text AS category, source AS title, COALESCE(note, '') AS detail,
          amount_paise, 'in'::text AS direction
        FROM transactions
        WHERE user_id = ${userId}::uuid AND kind = 'income'
        UNION ALL
        SELECT id AS source_id, 'loan'::text AS source_kind, start_date AS occurred_on,
          direction::text AS type,
          CASE WHEN direction = 'lent' THEN 'Lending' ELSE 'Borrowing' END AS category,
          CASE WHEN direction = 'lent' THEN 'Lent to ' || person ELSE 'Borrowed from ' || person END AS title,
          CASE WHEN interest_type = 'none' OR rate_percent = 0 THEN 'No interest'
            ELSE rate_percent::text || '% per ' || rate_period::text || ', simple' END AS detail,
          principal_paise AS amount_paise,
          CASE WHEN direction = 'lent' THEN 'out'::text ELSE 'in'::text END AS direction
        FROM loans
        WHERE user_id = ${userId}::uuid
        UNION ALL
        SELECT r.id AS source_id, 'payment'::text AS source_kind, r.date AS occurred_on,
          CASE WHEN l.direction = 'lent' AND r.kind = 'principal' THEN 'principal_received'
            WHEN l.direction = 'lent' THEN 'interest_received'
            WHEN r.kind = 'principal' THEN 'principal_paid'
            ELSE 'interest_paid' END AS type,
          CASE WHEN l.direction = 'lent' THEN 'Lending' ELSE 'Borrowing' END AS category,
          CASE WHEN r.kind = 'principal' AND l.direction = 'lent' THEN 'Principal received from ' || l.person
            WHEN r.kind = 'interest' AND l.direction = 'lent' THEN 'Interest received from ' || l.person
            WHEN r.kind = 'principal' THEN 'Principal paid to ' || l.person
            ELSE 'Interest paid to ' || l.person END AS title,
          COALESCE(r.note, '') AS detail, r.amount_paise,
          CASE WHEN l.direction = 'lent' THEN 'in'::text ELSE 'out'::text END AS direction
        FROM repayments r
        INNER JOIN loans l ON l.id = r.loan_id AND l.user_id = r.user_id
        WHERE r.user_id = ${userId}::uuid
        UNION ALL
        SELECT e.id AS source_id, 'saving'::text AS source_kind, e.date AS occurred_on,
          CASE WHEN e.type = 'contribution' THEN 'savings_deposit' ELSE 'savings_withdrawal' END AS type,
          'Savings'::text AS category,
          CASE WHEN e.type = 'contribution' THEN 'Saved to ' || g.name ELSE 'Withdrawn from ' || g.name END AS title,
          COALESCE(e.note, '') AS detail, e.amount_paise,
          CASE WHEN e.type = 'contribution' THEN 'out'::text ELSE 'in'::text END AS direction
        FROM savings_entries e
        INNER JOIN savings_goals g ON g.id = e.goal_id AND g.user_id = e.user_id
        WHERE e.user_id = ${userId}::uuid
      )
      SELECT source_id::text, source_kind, occurred_on, type, category, title, detail, amount_paise, direction
      FROM feed
      ${filters}
      ORDER BY occurred_on DESC, source_kind DESC, source_id DESC
      LIMIT ${limit + 1}
    `);

    const hasMore = rows.length > limit;
    if (hasMore) rows.pop();
    const prefixes: Record<(typeof sourceKinds)[number], string> = {
      expense: 'e',
      income: 'i',
      loan: 'l',
      payment: 'p',
      saving: 's',
    };
    const items = rows.map((row) => ({
      id: `${prefixes[row.source_kind]}-${row.source_id}`,
      date: row.occurred_on.toISOString().slice(0, 10),
      type: row.type,
      category: row.category,
      title: row.title,
      detail: row.detail,
      amountPaise: row.amount_paise.toString(),
      direction: row.direction,
      source: { kind: row.source_kind, id: row.source_id },
    }));
    return {
      items,
      nextCursor: hasMore && rows.length ? encodeCursor(rows[rows.length - 1]) : null,
    };
  });
}
