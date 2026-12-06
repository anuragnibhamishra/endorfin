import { prisma } from '../prisma.js';
import { deleteExpiredDemoAccounts } from '../demo-policy.js';

async function cleanupExpiredDemoAccounts() {
  const result = await deleteExpiredDemoAccounts();
  console.log(`Deleted ${result.count} expired demo account(s).`);
}

cleanupExpiredDemoAccounts()
  .catch((error: unknown) => {
    console.error('Demo account cleanup failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
