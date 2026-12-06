import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { computeLoanStats, describeInterest } from '@endorfin/shared/finance';
import { today } from '@endorfin/shared/date';
import { authenticate } from './auth.js';
import { HttpError } from './errors.js';
import { prisma } from './prisma.js';

const idParams = z.object({ id: z.string().uuid() });
const shareParams = z.object({ id: z.string().uuid(), shareId: z.string().uuid() });
const createShareSchema = z.object({ expiresAt: z.string().min(1).optional() }).strict();

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function paiseToRupees(paise: string | number | bigint) {
  const value = Number(paise) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function noStore(reply: FastifyReply) {
  reply.header('Cache-Control', 'no-store');
  reply.header('X-Robots-Tag', 'noindex');
}

function notFound(): never {
  throw new HttpError(404, 'NOT_FOUND', 'The requested loan statement was not found.');
}

async function findPublicStatement(token: string) {
  const share = await prisma.loanShare.findFirst({
    where: {
      tokenHash: hashToken(token),
      revokedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    include: {
      loan: {
        include: {
          repayments: {
            where: { date: { lte: new Date() } },
            orderBy: [{ date: 'desc' }, { id: 'desc' }],
          },
        },
      },
    },
  });
  if (!share) notFound();

  const loanRecord = share.loan;
  const asOf = today();
  const loan = {
    id: loanRecord.id,
    direction: loanRecord.direction,
    person: loanRecord.person,
    principal: Number(loanRecord.principalPaise),
    startDate: loanRecord.startDate.toISOString().slice(0, 10),
    interestType: loanRecord.interestType,
    rate: loanRecord.ratePercent.toNumber(),
    ratePeriod: loanRecord.ratePeriod,
    ...(loanRecord.dueDate ? { dueDate: loanRecord.dueDate.toISOString().slice(0, 10) } : {}),
  };
  const payments = loanRecord.repayments.map((payment) => ({
    id: payment.id,
    loanId: payment.loanId,
    date: payment.date.toISOString().slice(0, 10),
    kind: payment.kind,
    amount: Number(payment.amountPaise),
  }));
  const stats = computeLoanStats(loan, payments, asOf);
  const firstName = loanRecord.person.trim().split(/\s+/)[0] || 'Counterparty';

  return {
    counterpartyFirstName: firstName,
    principal: loanRecord.principalPaise.toString(),
    interestTerms: describeInterest(loan),
    repaymentHistory: payments
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((payment) => ({
        date: payment.date,
        kind: payment.kind,
        amount: payment.amount.toString(),
      })),
    outstanding: stats.outstanding.toString(),
    asOf,
  };
}

function publicStatementNotFound(reply: FastifyReply) {
  noStore(reply);
  reply.type('application/json');
  return reply.status(404).send({
    error: { code: 'NOT_FOUND', message: 'The requested loan statement was not found.' },
  });
}

async function publicStatementHandler(request: FastifyRequest, reply: FastifyReply) {
  noStore(reply);
  try {
    return await findPublicStatement((request.params as { token: string }).token);
  } catch (error) {
    if (error instanceof HttpError && error.statusCode === 404) return publicStatementNotFound(reply);
    throw error;
  }
}

export async function registerLoanStatementRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get('/loans/:id/shares', { preHandler: authenticate, schema: { params: idParams } }, async (request) => {
    const loan = await prisma.loan.findFirst({
      where: { id: request.params.id, userId: request.user.sub },
      select: { id: true },
    });
    if (!loan) throw new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.');
    const shares = await prisma.loanShare.findMany({
      where: { loanId: loan.id, userId: request.user.sub },
      orderBy: { createdAt: 'desc' },
    });
    return shares.map((share) => ({
      id: share.id,
      expiresAt: share.expiresAt?.toISOString() ?? null,
      revokedAt: share.revokedAt?.toISOString() ?? null,
      createdAt: share.createdAt.toISOString(),
    }));
  });

  api.post(
    '/loans/:id/shares',
    { preHandler: authenticate, schema: { params: idParams, body: createShareSchema } },
    async (request, reply) => {
      const loan = await prisma.loan.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
        select: { id: true },
      });
      if (!loan) throw new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.');

      let expiresAt: Date | null = null;
      if (request.body.expiresAt) {
        expiresAt = new Date(request.body.expiresAt);
        if (Number.isNaN(expiresAt.getTime())) {
          throw new HttpError(400, 'VALIDATION_ERROR', 'expiresAt must be a valid date.');
        }
        if (expiresAt <= new Date()) {
          throw new HttpError(400, 'VALIDATION_ERROR', 'expiresAt must be in the future.');
        }
      }

      const token = randomBytes(32).toString('base64url');
      const share = await prisma.loanShare.create({
        data: {
          userId: request.user.sub,
          loanId: loan.id,
          tokenHash: hashToken(token),
          expiresAt,
        },
      });
      return reply.status(201).send({
        id: share.id,
        token,
        expiresAt: share.expiresAt?.toISOString() ?? null,
        createdAt: share.createdAt.toISOString(),
        url: `/statement/${token}`,
      });
    },
  );

  api.delete(
    '/loans/:id/shares/:shareId',
    { preHandler: authenticate, schema: { params: shareParams } },
    async (request, reply) => {
      const updated = await prisma.loanShare.updateMany({
        where: {
          id: request.params.shareId,
          loanId: request.params.id,
          userId: request.user.sub,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      if (updated.count !== 1) throw new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.');
      return reply.status(204).send();
    },
  );

  api.get(
    '/public/loan-statements/:token',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    publicStatementHandler,
  );

  api.get(
    '/public/loan-statements/:token/pdf',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      noStore(reply);
      let statement;
      try {
        statement = await findPublicStatement((request.params as { token: string }).token);
      } catch (error) {
        if (error instanceof HttpError && error.statusCode === 404) return publicStatementNotFound(reply);
        throw error;
      }

      const chunks: Buffer[] = [];
      const pdf = new PDFDocument({ size: 'A4', margin: 48 });
      pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
      const done = new Promise<Buffer>((resolve, reject) => {
        pdf.on('end', () => resolve(Buffer.concat(chunks)));
        pdf.on('error', reject);
      });

      pdf.fontSize(20).text('Loan Statement');
      pdf.moveDown();
      pdf.fontSize(12).text(`Counterparty: ${statement.counterpartyFirstName}`);
      pdf.text(`Principal: ${paiseToRupees(statement.principal)}`);
      pdf.text(`Interest terms: ${statement.interestTerms}`);
      pdf.text(`Outstanding as of ${statement.asOf}: ${paiseToRupees(statement.outstanding)}`);
      pdf.moveDown();
      pdf.fontSize(14).text('Repayment history');
      pdf.moveDown(0.4);
      if (statement.repaymentHistory.length === 0) {
        pdf.fontSize(11).text('No repayments');
      } else {
        for (const payment of statement.repaymentHistory) {
          pdf
            .fontSize(11)
            .text(
              `${payment.date}  ${payment.kind === 'principal' ? 'Principal' : 'Interest'}  ${paiseToRupees(payment.amount)}`,
            );
        }
      }
      pdf.end();
      const buffer = await done;
      reply
        .header('Content-Type', 'application/pdf')
        .header('Content-Disposition', 'attachment; filename="loan-statement.pdf"');
      return reply.send(buffer);
    },
  );
}
