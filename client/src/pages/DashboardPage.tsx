import { useMemo } from 'react';
import { Card, CardHeader, EmptyState, PageHeader, StatCard } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { useStore } from '../context/StoreContext';
import {
  buildReminders,
  buildTransactions,
  categoryTotals,
  computeAllStats,
  expenseTotal,
  loanTotals,
  monthlyFlow,
  netPosition as calculateNetPosition,
  totalSavings,
} from '../lib/finance';
import { currentMonth, lastNMonths, monthLabel, monthShort, today } from '../lib/dates';
import { formatDate, formatINR } from '../lib/format';
import { roundPaise } from '../domain/money';
import { Bell, Receipt } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TooltipContentProps } from 'recharts';
import { navigateTo } from '../hooks/useBrowserRoute';
import { useLanguage } from '../context/LanguageContext';

function FinanceChartTooltip({ active, payload, label }: TooltipContentProps) {
  const { t } = useLanguage();
  if (!active || !payload?.length) return null;

  return (
    <div
      className="rounded-md border px-3 py-2 shadow-md"
      style={{
        backgroundColor: 'var(--chart-tooltip-surface)',
        borderColor: 'var(--chart-tooltip-border)',
        boxShadow: 'var(--chart-tooltip-shadow)',
      }}
    >
      <p className="mb-1 text-sm font-medium" style={{ color: 'var(--chart-tooltip-text)' }}>
        {monthLabel(String(label))}
      </p>
      <div className="space-y-0.5">
        {payload.map((entry) => {
          const income = entry.dataKey === 'income';
          return (
            <p
              key={String(entry.dataKey)}
              className="text-xs"
              style={{ color: income ? 'var(--chart-income)' : 'var(--chart-expenses-text)' }}
            >
              {t(income ? 'Income' : 'Expenses')}: {formatINR(Number(entry.value))}
            </p>
          );
        })}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { data } = useStore();
  const { t } = useLanguage();
  const asOf = today();
  const month = currentMonth();

  const stats = useMemo(() => computeAllStats(data.loans, data.payments, asOf), [data.loans, data.payments, asOf]);
  const lent = useMemo(
    () =>
      loanTotals(
        data.loans.filter((l) => l.direction === 'lent'),
        stats,
      ),
    [data.loans, stats],
  );
  const borrowed = useMemo(
    () =>
      loanTotals(
        data.loans.filter((l) => l.direction === 'borrowed'),
        stats,
      ),
    [data.loans, stats],
  );
  const reminders = useMemo(() => buildReminders(data.loans, stats, asOf), [data.loans, stats, asOf]);
  const recent = useMemo(() => buildTransactions(data).slice(0, 6), [data]);
  const flow = useMemo(() => monthlyFlow(data, lastNMonths(6)), [data]);
  const categories = useMemo(() => categoryTotals(data.expenses, month), [data.expenses, month]);

  const spent = expenseTotal(data.expenses, month);
  const savings = totalSavings(data.savingEntries);
  const netInterest = roundPaise(lent.interestPaid - borrowed.interestPaid);
  const position = calculateNetPosition(savings, lent.open, borrowed.open);
  const categoryTotal = categories.reduce((s, c) => s + c.total, 0);
  const thisMonth = flow[flow.length - 1];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={t('Your finances as of {date}.').replace('{date}', formatDate(asOf))}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total money lent"
          value={formatINR(lent.principal)}
          sub={`${formatINR(lent.principalRepaid)} principal received back`}
        />
        <StatCard
          label="Outstanding receivables"
          value={formatINR(lent.open)}
          sub={`${formatINR(lent.outstanding)} principal + ${formatINR(lent.interestDue)} interest`}
        />
        <StatCard
          label="Total money borrowed"
          value={formatINR(borrowed.principal)}
          sub={`${formatINR(borrowed.principalRepaid)} principal paid back`}
        />
        <StatCard
          label="Outstanding payables"
          value={formatINR(borrowed.open)}
          sub={`${formatINR(borrowed.outstanding)} principal + ${formatINR(borrowed.interestDue)} interest`}
        />
        <StatCard label={`${t('Spent in')} ${monthLabel(month)}`} value={formatINR(spent)} />
        <StatCard
          label="Total savings"
          value={formatINR(savings)}
          sub={`${data.goals.length} ${data.goals.length === 1 ? 'goal' : 'goals'}`}
        />
        <StatCard
          label="Net interest earned"
          value={formatINR(netInterest)}
          tone={netInterest < 0 ? 'bad' : 'default'}
          sub={`${formatINR(lent.interestPaid)} received − ${formatINR(borrowed.interestPaid)} paid`}
        />
        <StatCard
          label="Net position"
          value={formatINR(position)}
          tone={position < 0 ? 'bad' : 'good'}
          sub="Savings + receivables − payables"
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Income vs expenses"
            action={
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--chart-income)' }} />{' '}
                  {t('Income')}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--chart-expenses)' }} />{' '}
                  {t('Expenses')}
                </span>
              </div>
            }
          />
          <div className="p-5">
            <div className="h-52 min-w-0" role="img" aria-label={t('Income and expenses for the last six months')}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={flow} margin={{ top: 20, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="month"
                    tickFormatter={monthShort}
                    tick={{ fontSize: 12, fill: 'var(--chart-axis-text)' }}
                    tickLine={{ stroke: 'var(--chart-axis)' }}
                    axisLine={{ stroke: 'var(--chart-axis)' }}
                  />
                  <YAxis
                    width={72}
                    tickFormatter={(value: number) => formatINR(value)}
                    tick={{ fontSize: 11, fill: 'var(--chart-axis-text)' }}
                    tickLine={{ stroke: 'var(--chart-axis)' }}
                    axisLine={{ stroke: 'var(--chart-axis)' }}
                  />
                  <Tooltip content={FinanceChartTooltip} cursor={{ fill: 'var(--chart-cursor)', fillOpacity: 0.4 }} />
                  <Bar
                    dataKey="income"
                    name={t('Income')}
                    fill="var(--chart-income)"
                    activeBar={{ fill: 'var(--chart-income-active)' }}
                    radius={[3, 3, 0, 0]}
                  >
                    <LabelList
                      dataKey="income"
                      position="top"
                      formatter={(value) => (Number(value) > 0 ? formatINR(Number(value)) : '')}
                      fill="var(--chart-value-text)"
                      className="text-[10px]"
                    />
                  </Bar>
                  <Bar
                    dataKey="expenses"
                    name={t('Expenses')}
                    fill="var(--chart-expenses)"
                    activeBar={{ fill: 'var(--chart-expenses-active)' }}
                    radius={[3, 3, 0, 0]}
                  >
                    <LabelList
                      dataKey="expenses"
                      position="top"
                      formatter={(value) => (Number(value) > 0 ? formatINR(Number(value)) : '')}
                      fill="var(--chart-value-text)"
                      className="text-[10px]"
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-4 break-words text-sm">
              {t('This month:')} <span className="font-medium tabular-nums">{formatINR(thisMonth.income)}</span>{' '}
              {t('in,')} <span className="font-medium tabular-nums">{formatINR(thisMonth.expenses)}</span> {t('out.')}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {t('Income includes interest received; expenses include interest paid.')}
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title={`${t('Spending by category')} · ${monthLabel(month)}`} />
          {categories.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No spending this month"
              description="Expenses you add will be broken down by category here."
            />
          ) : (
            <ul className="space-y-4 p-5">
              {categories.map((c) => (
                <li key={c.category}>
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-1 text-sm">
                    <span className="min-w-0">{t(c.category)}</span>
                    <span className="min-w-0 text-right tabular-nums">
                      {formatINR(c.total)}{' '}
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        · {Math.round((c.total / categoryTotal) * 100)}%
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                    <div
                      className="h-full rounded-full bg-pink-500"
                      style={{ width: `${(c.total / categoryTotal) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent transactions"
            action={
              <a
                href="/transactions"
                onClick={(event) => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                    return;
                  }
                  event.preventDefault();
                  navigateTo('transactions');
                }}
                className="inline-flex min-h-10 items-center text-sm font-medium text-pink-600 hover:underline dark:text-pink-400"
              >
                {t('View all')}
              </a>
            }
          />
          {recent.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No transactions yet"
              description="Add an expense, income or loan to see activity here."
            />
          ) : (
            <ul>
              {recent.map((transaction) => (
                <li
                  key={transaction.id}
                  className="flex items-center justify-between gap-3 border-b border-neutral-100 px-5 py-3 last:border-b-0 dark:border-neutral-800/70"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{transaction.title}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {formatDate(transaction.date)} · {t(transaction.category)}
                    </p>
                  </div>
                  <span
                    className={`max-w-[48%] shrink-0 break-words text-right text-sm font-medium tabular-nums ${transaction.direction === 'in' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}
                  >
                    {transaction.direction === 'in' ? '+' : '−'}
                    {formatINR(transaction.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Upcoming reminders" />
          {reminders.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="Nothing due soon"
              description="Interest and principal due in the next 30 days will appear here."
            />
          ) : (
            <ul>
              {reminders.map((r) => (
                <li
                  key={r.key}
                  className="border-b border-neutral-100 px-5 py-3 last:border-b-0 dark:border-neutral-800/70"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.person}</p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        {t(r.kind === 'interest' ? 'Interest' : 'Principal')}{' '}
                        {t(r.direction === 'lent' ? 'to receive' : 'to pay')} · {formatDate(r.date)}
                      </p>
                    </div>
                    <div className="max-w-[48%] shrink-0 break-words text-right">
                      <p className="text-sm font-medium tabular-nums">{formatINR(r.amount)}</p>
                      {r.overdue && <Badge tone="red">Overdue</Badge>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
