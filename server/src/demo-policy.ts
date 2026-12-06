import type { FastifyReply, FastifyRequest } from 'fastify';
import { HttpError } from './errors.js';
import { prisma } from './prisma.js';

const MAX_DEMO_RECORDS = 100;

export async function assertDemoCapacity(request: FastifyRequest, _reply: FastifyReply) {
  const userId = request.user.sub;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
  if (!user?.isDemo) return;

  const counts = await Promise.all([
    prisma.transaction.count({ where: { userId } }),
    prisma.loan.count({ where: { userId } }),
    prisma.repayment.count({ where: { userId } }),
    prisma.budget.count({ where: { userId } }),
    prisma.savingsGoal.count({ where: { userId } }),
    prisma.savingsEntry.count({ where: { userId } }),
  ]);
  if (counts.reduce((sum, count) => sum + count, 0) >= MAX_DEMO_RECORDS) {
    throw new HttpError(429, 'DEMO_RECORD_LIMIT_REACHED', 'This demo account has reached its record limit.');
  }
}

export async function rejectDemoFeature(userId: string, feature: 'backup import' | 'email reminders') {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
  if (user?.isDemo) {
    throw new HttpError(403, 'DEMO_FEATURE_DISABLED', `${feature} is unavailable for demo accounts.`);
  }
}

export async function rejectDemoBackupImport(request: FastifyRequest) {
  await rejectDemoFeature(request.user.sub, 'backup import');
}

export async function deleteExpiredDemoAccounts(now = new Date()) {
  return prisma.user.deleteMany({
    where: { isDemo: true, demoExpiresAt: { lte: now } },
  });
}
