import { createApp } from './app.js';
import { env } from './env.js';
import { prisma } from './prisma.js';
import { startReminderWorker } from './reminder-worker.js';
import * as Sentry from '@sentry/node';

if (env.SENTRY_DSN) {
  Sentry.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV });
}
const app = await createApp();
let stopReminderWorker: (() => Promise<void>) | undefined;

try {
  await app.listen({ host: env.HOST, port: env.PORT });
  if (env.REMINDERS_WORKER_ENABLED) stopReminderWorker = startReminderWorker(app.log);
} catch (error) {
  app.log.error(error);
  await stopReminderWorker?.();
  await app.close();
  await prisma.$disconnect();
  await Sentry.flush(2000);
  process.exitCode = 1;
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    await stopReminderWorker?.();
    await prisma.$disconnect();
    await Sentry.flush(2000);
  });
}
