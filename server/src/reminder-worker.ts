import { PgBoss } from 'pg-boss';
import type { FastifyBaseLogger } from 'fastify';
import * as Sentry from '@sentry/node';
import { env } from './env.js';
import { prisma } from './prisma.js';
import { sendReminderEmail } from './reminder-delivery.js';
import { createEmailProvider } from './reminder-email.js';
import { scanAndCreateReminders } from './reminder-service.js';

const DAILY_QUEUE = 'endorfin.daily-reminders';
const EMAIL_QUEUE = 'endorfin.reminder-email';
const REMINDER_SCAN_CRON = '0 * * * *';
const INITIAL_RETRY_DELAY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 60_000;

interface EmailDeliveryJob {
  deliveryId: string;
}

type ReminderWorkerStatus = 'disabled' | 'starting' | 'running' | 'retrying' | 'stopped';

let reminderWorkerStatus: ReminderWorkerStatus = env.REMINDERS_WORKER_ENABLED ? 'starting' : 'disabled';

export function getReminderWorkerStatus(): ReminderWorkerStatus {
  return reminderWorkerStatus;
}

async function startReminderWorkerProcess(logger: FastifyBaseLogger): Promise<() => Promise<void>> {
  const connectionUrl = new URL(env.DATABASE_URL);
  connectionUrl.searchParams.delete('sslaccept');
  connectionUrl.searchParams.delete('sslrootcert');
  const boss = new PgBoss({ connectionString: connectionUrl.toString(), schema: 'pgboss' });
  const provider = createEmailProvider();

  boss.on('error', (error) => {
    logger.error({ err: error }, 'Reminder queue error');
    Sentry.captureException(error);
  });

  try {
    await boss.start();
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
    try {
      await boss.stop();
    } catch (stopError) {
      logger.error({ err: stopError }, 'Failed to stop reminder worker after startup error');
      Sentry.captureException(stopError);
    }
    throw error;
  }

  logger.info({ schedule: REMINDER_SCAN_CRON }, 'Reminder worker started');
  return async () => {
    await boss.stop();
    logger.info('Reminder worker stopped');
  };
}

export function startReminderWorker(logger: FastifyBaseLogger): () => Promise<void> {
  if (!env.REMINDERS_WORKER_ENABLED) return async () => {};

  let stopped = false;
  let retryDelayMs = INITIAL_RETRY_DELAY_MS;
  let retryTimer: NodeJS.Timeout | undefined;
  let activeAttempt: Promise<void>;
  let stopWorker: (() => Promise<void>) | undefined;

  const start = async (): Promise<void> => {
    if (stopped) return;
    reminderWorkerStatus = 'starting';
    try {
      const stop = await startReminderWorkerProcess(logger);
      if (stopped) {
        await stop();
        return;
      }
      stopWorker = stop;
      reminderWorkerStatus = 'running';
      retryDelayMs = INITIAL_RETRY_DELAY_MS;
    } catch (error) {
      Sentry.captureException(error);
      logger.error({ err: error, retryInMs: retryDelayMs }, 'Reminder worker startup failed; retrying');
      if (stopped) return;
      reminderWorkerStatus = 'retrying';
      const delay = retryDelayMs;
      retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
      retryTimer = setTimeout(() => {
        activeAttempt = start();
      }, delay);
    }
  };

  activeAttempt = start();
  return async () => {
    stopped = true;
    if (retryTimer) clearTimeout(retryTimer);
    reminderWorkerStatus = 'stopped';
    await activeAttempt;
    await stopWorker?.();
    stopWorker = undefined;
  };
}
