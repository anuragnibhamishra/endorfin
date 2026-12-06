import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';

export async function seedDemoData(tx: Prisma.TransactionClient, userId: string, today = new Date()) {
  const date = (monthsAgo: number, day: number) =>
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - monthsAgo, day));
  const loanId = randomUUID();
  const goalId = randomUUID();

  await tx.loan.create({
    data: {
      id: loanId,
      userId,
      direction: 'lent',
      person: 'Rohan Mehta',
      principalPaise: 5_000_000n,
      startDate: date(3, 5),
      interestType: 'simple',
      ratePercent: 2,
      ratePeriod: 'monthly',
      dueDate: date(-3, 5),
      notes: 'Demo loan with monthly interest.',
    },
  });
  await tx.repayment.createMany({
    data: [
      { userId, loanId, date: date(2, 5), kind: 'interest', amountPaise: 100_000n },
      { userId, loanId, date: date(1, 5), kind: 'principal', amountPaise: 750_000n },
    ],
  });
  await tx.transaction.createMany({
    data: [
      { userId, kind: 'income', occurredOn: date(0, 1), amountPaise: 7_500_000n, source: 'Salary' },
      {
        userId,
        kind: 'expense',
        occurredOn: date(0, 3),
        amountPaise: 842_500n,
        category: 'Food',
        paymentMethod: 'UPI',
        description: 'Groceries and meals',
      },
      {
        userId,
        kind: 'expense',
        occurredOn: date(0, 8),
        amountPaise: 1_475_000n,
        category: 'Bills',
        paymentMethod: 'BankTransfer',
        description: 'Monthly utilities',
      },
    ],
  });
  await tx.budget.create({
    data: { userId, category: 'Food', limitPaise: 1_500_000n },
  });
  await tx.savingsGoal.create({
    data: {
      id: goalId,
      userId,
      name: 'Emergency fund',
      targetPaise: 8_000_000n,
      deadline: date(-6, 1),
    },
  });
  await tx.savingsEntry.create({
    data: {
      userId,
      goalId,
      date: date(1, 10),
      amountPaise: 1_250_000n,
      type: 'contribution',
      note: 'Monthly contribution',
    },
  });
}
