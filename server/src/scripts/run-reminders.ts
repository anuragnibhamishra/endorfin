import { prisma } from '../prisma.js';
import { sendReminderEmail } from '../reminder-delivery.js';
import { createEmailProvider } from '../reminder-email.js';
import { scanAndCreateReminders } from '../reminder-service.js';

async function main() {
  const { matched, emailDeliveryIds } = await scanAndCreateReminders();
  const provider = createEmailProvider();
  let failures = 0;

  if (provider) {
    for (const deliveryId of emailDeliveryIds) {
      try {
        await sendReminderEmail(deliveryId, provider);
      } catch {
        failures++;
      }
    }
  }

  console.log(`Matched ${matched} reminders; attempted ${provider ? emailDeliveryIds.length : 0} email deliveries.`);
  if (failures) {
    console.error(`${failures} email deliveries failed and are recorded for retry.`);
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error('Reminder job failed.', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
