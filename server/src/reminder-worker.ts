import { PgBoss } from 'pg-boss';
import type { FastifyBaseLogger } from 'fastify';
import { env } from './env.js';
import { prisma } from './prisma.js';
import { sendReminderEmail } from './reminder-delivery.js';
import { createEmailProvider } from './reminder-email.js';
import { scanAndCreateReminders } from './reminder-service.js';

const DAILY_QUEUE = 'endorfin.daily-reminders';
const EMAIL_QUEUE = 'endorfin.reminder-email';
const REMINDER_SCAN_CRON = '0 * * * *';

interface EmailDeliveryJob {
  deliveryId: string;
}

export async function startReminderWorker(logger: FastifyBaseLogger): Promise<() => Promise<void>> {
  const boss = new PgBoss({ connectionString: env.DATABASE_URL, schema: 'pgboss' });
  const provider = createEmailProvider();

  boss.on('error', (error) => logger.error({ err: error }, 'Reminder queue error'));

  await boss.start();
  try {
    await boss.createQueue(DAILY_QUEUE, { retryLimit: 2, retryDelay: 60, retryBackoff: true, retryDelayMax: 3600 });
    await boss.createQueue(EMAIL_QUEUE, { retryLimit: 7, retryDelay: 30, retryBackoff: true, retryDelayMax: 21_600 });

    await boss.work(DAILY_QUEUE, async () => {
      const { matched, emailDeliveryIds } = await scanAndCreateReminders();
      logger.info({ matched, queuedEmails: emailDeliveryIds.length }, 'Daily reminder scan completed');
      for (const deliveryId of emailDeliveryIds) {
        await boss.send(
          EMAIL_QUEUE,
          { deliveryId },
          {
            retryLimit: 7,
            retryDelay: 30,
            retryBackoff: true,
            retryDelayMax: 21_600,
            singletonKey: deliveryId,
            singletonSeconds: 86_400,
          },
        );
      }
    });

    await boss.work<EmailDeliveryJob>(EMAIL_QUEUE, async (jobs) => {
      for (const job of jobs) {
        if (!provider) {
          await prisma.reminderDelivery.updateMany({
            where: { id: job.data.deliveryId, status: { not: 'sent' } },
            data: {
              status: 'failed',
              nextAttemptAt: null,
              lastError: 'Email notifications are not configured.',
            },
          });
          continue;
        }
        await sendReminderEmail(job.data.deliveryId, provider);
      }
    });

    await boss.schedule(DAILY_QUEUE, REMINDER_SCAN_CRON, {});
  } catch (error) {
    await boss.stop();
    throw error;
  }

  logger.info({ schedule: REMINDER_SCAN_CRON }, 'Reminder worker started');
  return async () => {
    await boss.stop();
    logger.info('Reminder worker stopped');
  };
}
