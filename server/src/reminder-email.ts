import { Resend } from 'resend';
import { env } from './env.js';

export interface ReminderEmail {
  idempotencyKey: string;
  to: string;
  direction: 'lent' | 'borrowed';
  person: string;
  type: 'principal' | 'interest';
  dueDate: string;
  amountPaise: bigint;
}

export interface EmailProvider {
  sendReminder(email: ReminderEmail): Promise<void>;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character]!;
  });
}

export function createEmailProvider(): EmailProvider | undefined {
  const apiKey = env.EMAIL_API_KEY;
  const from = env.EMAIL_FROM;
  if (!apiKey || !from) return undefined;
  const resend = new Resend(apiKey);

  return {
    async sendReminder(email) {
      const kind = email.type === 'principal' ? 'Principal' : 'Interest';
      const amount = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(
        Number(email.amountPaise) / 100,
      );
      const subject = `${kind} due ${email.dueDate}`;
      const dashboardUrl = new URL(`/${email.direction}`, env.WEB_ORIGIN).toString();
      const message = `${kind} of ${amount} is due ${email.dueDate} for your loan with ${email.person}.`;
      const response = await resend.emails.send(
        {
          from,
          to: email.to,
          subject,
          text: `${message}\n\nView your loans: ${dashboardUrl}`,
          html: `<p>${escapeHtml(message)}</p><p><a href="${escapeHtml(dashboardUrl)}">View your loans</a></p>`,
        },
        { idempotencyKey: email.idempotencyKey },
      );
      if (response.error) throw new Error(`Resend delivery failed: ${response.error.message}`);
    },
  };
}
