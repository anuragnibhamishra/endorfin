import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { isValidTimeZone } from '@endorfin/shared/timezone';
import { authenticate } from './auth.js';
import { rejectDemoFeature } from './demo-policy.js';
import { HttpError } from './errors.js';
import { env } from './env.js';
import { prisma } from './prisma.js';

const reminderIdParams = z.object({ id: z.string().uuid() });
const reminderListQuery = z.object({
  unreadOnly: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});
const reminderPreferencesPatch = z
  .object({
    timeZone: z.string().trim().min(1).max(100).refine(isValidTimeZone, 'Choose a valid IANA timezone.').optional(),
    inAppEnabled: z.boolean().optional(),
    emailEnabled: z.boolean().optional(),
    leadDays: z
      .array(z.number().int().min(0).max(365))
      .max(8)
      .refine((values) => new Set(values).size === values.length, 'Lead times must be unique.')
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one reminder preference is required.');

const dateOnly = (value: Date) => value.toISOString().slice(0, 10);
const emailConfigured = () => Boolean(env.EMAIL_API_KEY && env.EMAIL_FROM);

async function getOrCreatePreferences(userId: string) {
  return prisma.reminderPreferences.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

export async function registerReminderRoutes(app: FastifyInstance): Promise<void> {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get('/reminder-settings', { preHandler: authenticate }, async (request) => {
    const preferences = await getOrCreatePreferences(request.user.sub);
    const user = await prisma.user.findUnique({ where: { id: request.user.sub }, select: { isDemo: true } });
    return { ...preferences, emailConfigured: !user?.isDemo && emailConfigured() };
  });

  api.patch(
    '/reminder-settings',
    { preHandler: authenticate, schema: { body: reminderPreferencesPatch } },
    async (request) => {
      if (request.body.emailEnabled === true) await rejectDemoFeature(request.user.sub, 'email reminders');
      if (request.body.emailEnabled === true && !emailConfigured()) {
        throw new HttpError(503, 'EMAIL_NOT_CONFIGURED', 'Email reminders are not configured for this deployment.');
      }
      const preferences = await prisma.reminderPreferences.upsert({
        where: { userId: request.user.sub },
        create: { userId: request.user.sub, ...request.body },
        update: request.body,
      });
      const user = await prisma.user.findUnique({ where: { id: request.user.sub }, select: { isDemo: true } });
      return { ...preferences, emailConfigured: !user?.isDemo && emailConfigured() };
    },
  );

  api.get('/reminders', { preHandler: authenticate, schema: { querystring: reminderListQuery } }, async (request) => {
    const userId = request.user.sub;
    const inAppDelivered = { deliveries: { some: { channel: 'in_app' as const, status: 'sent' as const } } };
    const [items, unreadCount] = await Promise.all([
      prisma.reminder.findMany({
        where: {
          userId,
          ...inAppDelivered,
          ...(request.query.unreadOnly ? { readAt: null } : {}),
        },
        include: { loan: { select: { person: true, direction: true } } },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        take: 50,
      }),
      prisma.reminder.count({ where: { userId, readAt: null, ...inAppDelivered } }),
    ]);
    return {
      items: items.map((item) => ({
        id: item.id,
        type: item.type,
        dueDate: dateOnly(item.dueDate),
        leadDays: item.leadDays,
        amountPaise: item.amountPaise.toString(),
        person: item.loan.person,
        direction: item.loan.direction,
        readAt: item.readAt?.toISOString() ?? null,
      })),
      unreadCount,
    };
  });

  api.patch(
    '/reminders/:id/read',
    { preHandler: authenticate, schema: { params: reminderIdParams } },
    async (request) => {
      const updated = await prisma.reminder.updateMany({
        where: {
          id: request.params.id,
          userId: request.user.sub,
          readAt: null,
          deliveries: { some: { channel: 'in_app', status: 'sent' } },
        },
        data: { readAt: new Date() },
      });
      if (updated.count !== 1) {
        const existing = await prisma.reminder.findFirst({
          where: {
            id: request.params.id,
            userId: request.user.sub,
            deliveries: { some: { channel: 'in_app', status: 'sent' } },
          },
          select: { readAt: true },
        });
        if (!existing) throw new HttpError(404, 'NOT_FOUND', 'The requested reminder was not found.');
        return { id: request.params.id, readAt: existing.readAt?.toISOString() ?? null };
      }
      const reminder = await prisma.reminder.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
        select: { readAt: true },
      });
      if (!reminder) throw new HttpError(404, 'NOT_FOUND', 'The requested reminder was not found.');
      return { id: request.params.id, readAt: reminder.readAt?.toISOString() ?? null };
    },
  );

  api.post('/reminders/read-all', { preHandler: authenticate }, async (request, reply) => {
    const result = await prisma.reminder.updateMany({
      where: {
        userId: request.user.sub,
        readAt: null,
        deliveries: { some: { channel: 'in_app', status: 'sent' } },
      },
      data: { readAt: new Date() },
    });
    return reply.send({ updated: result.count });
  });
}
