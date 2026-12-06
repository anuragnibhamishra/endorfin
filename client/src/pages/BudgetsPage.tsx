import { useMemo, useState } from 'react';
import { Gauge, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import type { Tone } from '../components/ui/Badge';
import { Card, EmptyState, PageHeader, ProgressBar, StatCard } from '../components/ui/Card';
import { Select } from '../components/ui/Field';
import { BudgetForm } from '../components/forms/BudgetForm';
import { useStore } from '../context/StoreContext';
import { useRemovers } from '../hooks/useRemovers';
import { categoryTotals, budgetState } from '../lib/finance';
import type { BudgetState } from '../lib/finance';
import { currentMonth, lastNMonths, monthLabel } from '../lib/dates';
import { formatINR } from '../lib/format';
import { roundPaise } from '../domain/money';
import { EXPENSE_CATEGORIES } from '../types';
import type { Budget } from '../types';
import { useLanguage } from '../context/LanguageContext';

const STATE: Record<BudgetState, { label: string; tone: Tone; bar: 'pink' | 'amber' | 'red' }> = {
  'on-track': { label: 'On track', tone: 'green', bar: 'pink' },
  'near-limit': { label: 'Near limit', tone: 'amber', bar: 'amber' },
  over: { label: 'Over budget', tone: 'red', bar: 'red' },
};

export function BudgetsPage() {
  const { data } = useStore();
  const { t } = useLanguage();
  const remove = useRemovers();
  const [month, setMonth] = useState(currentMonth());
  const [form, setForm] = useState<{ initial?: Budget } | null>(null);

  const months = useMemo(() => lastNMonths(12).reverse(), []);
  const spentBy = useMemo(
    () => new Map(categoryTotals(data.expenses, month).map((c) => [c.category, c.total])),
    [data.expenses, month],
  );

  const rows = useMemo(
    () =>
      [...data.budgets]
        .sort((a, b) => EXPENSE_CATEGORIES.indexOf(a.category) - EXPENSE_CATEGORIES.indexOf(b.category))
        .map((b) => {
          const spent = spentBy.get(b.category) ?? 0;
          return { budget: b, spent, state: budgetState(spent, b.limit) };
        }),
    [data.budgets, spentBy],
  );

  const totalLimit = roundPaise(rows.reduce((s, r) => s + r.budget.limit, 0));
  const totalSpent = roundPaise(rows.reduce((s, r) => s + r.spent, 0));
  const remaining = roundPaise(totalLimit - totalSpent);
  const over = rows.filter((r) => r.state === 'over').length;
  const unbudgeted = roundPaise(
    Array.from(spentBy.entries())
      .filter(([c]) => !data.budgets.some((b) => b.category === c))
      .reduce((s, [, v]) => s + v, 0),
  );
  const canAdd = data.budgets.length < EXPENSE_CATEGORIES.length;

  return (
    <div>
      <PageHeader
        title="Budgets"
        description="Set a monthly limit for each category and watch actual spending against it."
        actions={
          <>
            <Select value={month} onChange={setMonth} aria-label="Month" className="w-full sm:w-44">
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </Select>
            {canAdd && (
              <Button variant="primary" icon={<Plus size={16} />} onClick={() => setForm({})}>
                Add budget
              </Button>
            )}
          </>
        }
      />

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Gauge}
            title="No budgets yet"
            description="Set a monthly limit for a category like Food or Travel to see when you are close to overspending."
            action={
              <Button variant="primary" icon={<Plus size={16} />} onClick={() => setForm({})}>
                Add budget
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Total budgeted"
              value={formatINR(totalLimit)}
              sub={`${rows.length} ${rows.length === 1 ? 'category' : 'categories'}`}
            />
            <StatCard
              label="Spent in budgeted categories"
              value={formatINR(totalSpent)}
              sub={unbudgeted > 0 ? `${formatINR(unbudgeted)} ${t('more in categories without a budget')}` : undefined}
            />
            <StatCard
              label={remaining >= 0 ? 'Remaining' : 'Over by'}
              value={formatINR(Math.abs(remaining))}
              tone={remaining < 0 ? 'bad' : 'default'}
              sub={
                over > 0 ? `${over} ${t(over === 1 ? 'category is' : 'categories are')} ${t('over budget')}` : undefined
              }
            />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {rows.map(({ budget, spent, state }) => {
              const s = STATE[state];
              const left = roundPaise(budget.limit - spent);
              return (
                <Card key={budget.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold">{t(budget.category)}</h2>
                      <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
                        <span className="tabular-nums">{formatINR(spent)}</span> of{' '}
                        <span className="tabular-nums">{formatINR(budget.limit)}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge tone={s.tone}>{s.label}</Badge>
                      <IconButton label="Edit budget" onClick={() => setForm({ initial: budget })}>
                        <Pencil size={15} />
                      </IconButton>
                      <IconButton label="Delete budget" danger onClick={() => remove.budget(budget.id)}>
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  </div>
                  <div className="mt-4">
                    <ProgressBar
                      value={spent}
                      max={budget.limit}
                      tone={s.bar}
                      label={`${t(budget.category)} ${t('budget used')}`}
                    />
                  </div>
                  <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                    {left >= 0 ? `${formatINR(left)} ${t('left')}` : `${formatINR(-left)} ${t('over the limit')}`} ·{' '}
                    {Math.round((spent / budget.limit) * 100)}% {t('used')}
                  </p>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {form && <BudgetForm initial={form.initial} onClose={() => setForm(null)} />}
    </div>
  );
}
