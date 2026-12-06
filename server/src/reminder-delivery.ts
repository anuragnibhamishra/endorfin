import { env } from './env.js';
import { prisma } from './prisma.js';
import type { EmailProvider } from './reminder-email.js';
import { MAX_EMAIL_ATTEMPTS } from './reminder-service.js';

export async function sendReminderEmail(deliveryId: string, provider: EmailProvider, now = new Date()): Promise<void> {
  const delivery = await prisma.reminderDelivery.findUnique({
    where: { id: deliveryId },
    include: {
      reminder: {
        include: {
          user: { include: { reminderPreferences: true } },
          loan: { select: { direction: true, person: true } },
        },
      },
    },
  });
  if (!delivery || delivery.status === 'sent') return;

  const preferences = delivery.reminder.user.reminderPreferences;
  if (!preferences?.emailEnabled || !env.EMAIL_API_KEY || !env.EMAIL_FROM) {
    await prisma.reminderDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'failed',
        nextAttemptAt: null,
        lastError: 'Email notifications are disabled or not configured.',
      },
    });
    return;
  }
  if (delivery.attempts >= MAX_EMAIL_ATTEMPTS) return;

  const attempts = delivery.attempts + 1;
  await prisma.reminderDelivery.update({
    where: { id: delivery.id },
    data: { status: 'pending', attempts, lastError: null },
  });

  try {
    await provider.sendReminder({
      idempotencyKey: `endorfin-reminder-${delivery.id}`,
      to: delivery.reminder.user.email,
      direction: delivery.reminder.loan.direction,
      person: delivery.reminder.loan.person,
      type: delivery.reminder.type,
      dueDate: delivery.reminder.dueDate.toISOString().slice(0, 10),
      amountPaise: delivery.reminder.amountPaise,
    });
    await prisma.reminderDelivery.update({
      where: { id: delivery.id },
      data: { status: 'sent', sentAt: now, nextAttemptAt: null, lastError: null },
    });
  } catch (error) {
    const retrySeconds = Math.min(21_600, 30 * 2 ** (attempts - 1));
    const message = error instanceof Error ? error.message.slice(0, 500) : 'Email provider returned an unknown error.';
    await prisma.reminderDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'failed',
        nextAttemptAt: attempts < MAX_EMAIL_ATTEMPTS ? new Date(now.getTime() + retrySeconds * 1000) : null,
        lastError: message,
      },
    });
    throw error;
  }
}
