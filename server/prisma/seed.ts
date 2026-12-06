import argon2 from 'argon2';
import { prisma } from '../src/prisma.js';
import { seedDemoData } from '../src/demo-data.js';

async function seed() {
  const email = process.env.SEED_USER_EMAIL?.trim();
  const password = process.env.SEED_USER_PASSWORD;
  if (!email || !password || password.startsWith('replace-') || password.length < 12) {
    throw new Error('Set SEED_USER_EMAIL and a private SEED_USER_PASSWORD of at least 12 characters.');
  }

  const normalizedEmail = email.toLowerCase();
  let user = await prisma.user.findUnique({ where: { emailNormalized: normalizedEmail } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        emailNormalized: normalizedEmail,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        displayName: 'Sample User',
      },
    });
  }

  const existingRecords = await Promise.all([
    prisma.transaction.count({ where: { userId: user.id } }),
    prisma.loan.count({ where: { userId: user.id } }),
    prisma.budget.count({ where: { userId: user.id } }),
    prisma.savingsGoal.count({ where: { userId: user.id } }),
  ]);
  if (existingRecords.some((count) => count > 0)) {
    console.log(`Seed account ${email} already contains records; leaving them unchanged.`);
    return;
  }

  await prisma.$transaction((tx) => seedDemoData(tx, user.id));
  console.log(`Seeded demo data for ${email}.`);
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
