import { buildReminderCandidates } from '@endorfin/shared/reminder-candidates';
import type { FinanceLoan, FinancePayment } from '@endorfin/shared/finance';
import { dateInTimeZone } from '@endorfin/shared/timezone';
import { env } from './env.js';
import { prisma } from './prisma.js';

export const MAX_EMAIL_ATTEMPTS = 8;

function safePaise(value: bigint): number {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError('A reminder amount is outside the safe range supported by the finance domain.');
  }
  return amount;
}

function dateValue(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

export async function scanAndCreateReminders(
  now = new Date(),
): Promise<{ matched: number; emailDeliveryIds: string[] }> {
  const users = await prisma.user.findMany({
    include: {
      reminderPreferences: true,
      loans: { include: { repayments: true } },
    },
  });
  const emailDeliveryIds = new Set<string>();
  let matched = 0;

  for (const user of users) {
    const preferences =
      user.reminderPreferences ?? (await prisma.reminderPreferences.create({ data: { userId: user.id } }));
    if (!preferences.inAppEnabled && !preferences.emailEnabled) continue;

    const asOf = dateInTimeZone(preferences.timeZone, now);
    const loans: FinanceLoan[] = user.loans.map((loan) => ({
      id: loan.id,
      direction: loan.direction,
      person: loan.person,
      principal: safePaise(loan.principalPaise),
      startDate: loan.startDate.toISOString().slice(0, 10),
      interestType: loan.interestType,
      rate: loan.ratePercent.toNumber(),
      ratePeriod: loan.ratePeriod,
      ...(loan.dueDate ? { dueDate: loan.dueDate.toISOString().slice(0, 10) } : {}),
    }));
    const payments: FinancePayment[] = user.loans.flatMap((loan) =>
      loan.repayments.map((payment) => ({
        id: payment.id,
        loanId: payment.loanId,
        date: payment.date.toISOString().slice(0, 10),
        kind: payment.kind,
        amount: safePaise(payment.amountPaise),
      })),
    );
    const candidates = buildReminderCandidates(loans, payments, asOf, preferences.leadDays);
    matched += candidates.length;

    for (const candidate of candidates) {
      const reminder = await prisma.reminder.upsert({
        where: {
          userId_loanId_type_dueDate_leadDays: {
            userId: user.id,
            loanId: candidate.loanId,
            type: candidate.type,
            dueDate: dateValue(candidate.dueDate),
            leadDays: candidate.leadDays,
          },
        },
        create: {
          userId: user.id,
          loanId: candidate.loanId,
          type: candidate.type,
          dueDate: dateValue(candidate.dueDate),
          leadDays: candidate.leadDays,
          amountPaise: BigInt(candidate.amountPaise),
        },
        update: { amountPaise: BigInt(candidate.amountPaise) },
        select: { id: true },
      });

      if (preferences.inAppEnabled) {
        await prisma.reminderDelivery.upsert({
          where: { reminderId_channel: { reminderId: reminder.id, channel: 'in_app' } },
          create: {
            reminderId: reminder.id,
            channel: 'in_app',
            status: 'sent',
            sentAt: now,
          },
          update: {},
        });
      }

      if (preferences.emailEnabled) {
        const delivery = await prisma.reminderDelivery.upsert({
          where: { reminderId_channel: { reminderId: reminder.id, channel: 'email' } },
          create: { reminderId: reminder.id, channel: 'email' },
          update: {},
          select: { id: true, status: true, attempts: true, nextAttemptAt: true },
        });
        const retryIsDue = !delivery.nextAttemptAt || delivery.nextAttemptAt <= now;
        if (
          env.EMAIL_API_KEY &&
          env.EMAIL_FROM &&
          delivery.status !== 'sent' &&
          delivery.attempts < MAX_EMAIL_ATTEMPTS &&
          retryIsDue
        ) {
          emailDeliveryIds.add(delivery.id);
        }
      }
    }
  }

  return { matched, emailDeliveryIds: [...emailDeliveryIds] };
}
