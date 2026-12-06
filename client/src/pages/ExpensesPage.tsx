import { useMemo, useState } from 'react';
import { Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card, EmptyState, PageHeader } from '../components/ui/Card';
import { Input, Select } from '../components/ui/Field';
import { DatePicker } from '../components/ui/DatePicker';
import { MobileRowCard, Table, Td, Th } from '../components/ui/Table';
import { ExpenseForm } from '../components/forms/ExpenseForm';
import { useStore } from '../context/StoreContext';
import { useRemovers } from '../hooks/useRemovers';
import { useLanguage } from '../context/LanguageContext';
import { EXPENSE_CATEGORIES } from '../types';
import type { Expense } from '../types';
import { formatDate, formatINR } from '../lib/format';
import { roundPaise } from '../domain/money';

export function ExpensesPage() {
  const { data } = useStore();
  const { t } = useLanguage();
  const remove = useRemovers();
  const [form, setForm] = useState<{ initial?: Expense } | null>(null);
  const [category, setCategory] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.expenses
      .filter(
        (e) =>
          (category === 'all' || e.category === category) &&
          (!from || e.date >= from) &&
          (!to || e.date <= to) &&
          (!q || `${e.description} ${e.category} ${e.method}`.toLowerCase().includes(q)),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [data.expenses, category, from, to, query]);

  const total = roundPaise(rows.reduce((s, e) => s + e.amount, 0));
  const filtered = category !== 'all' || !!from || !!to || !!query;
  const clear = () => {
    setCategory('all');
    setFrom('');
    setTo('');
    setQuery('');
  };

  return (
    <div>
      <PageHeader
        title="Expenses"
        description="Record what you spend and see where the money goes."
        actions={
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setForm({})}>
            Add expense
          </Button>
        }
      />

      <Card>
        {data.expenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No expenses yet"
            description="Add your first expense to start tracking spending by category."
            action={
              <Button variant="primary" icon={<Plus size={16} />} onClick={() => setForm({})}>
                Add expense
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 border-b border-neutral-200 p-3 dark:border-neutral-800 sm:grid-cols-2 md:flex md:flex-wrap md:items-center md:p-4">
              <div className="relative min-w-0 md:w-[220px] md:flex-none">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search"
                  aria-label="Search expenses"
                  className="pl-9"
                />
              </div>
              <Select
                value={category}
                onChange={setCategory}
                aria-label="Filter by category"
                className="w-full md:w-40"
              >
                <option value="all">All categories</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
              <div className="grid min-w-0 grid-cols-1 gap-2 min-[360px]:grid-cols-2 md:flex">
                <div className="flex min-w-0 items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
                  <label htmlFor="expenses-from">{t('From')}</label>
                  <DatePicker
                    id="expenses-from"
                    value={from}
                    onChange={setFrom}
                    className="min-w-0 flex-1 md:w-40 md:flex-none"
                  />
                </div>
                <div className="flex min-w-0 items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
                  <label htmlFor="expenses-to">{t('To')}</label>
                  <DatePicker
                    id="expenses-to"
                    value={to}
                    onChange={setTo}
                    className="min-w-0 flex-1 md:w-40 md:flex-none"
                  />
                </div>
              </div>
              {filtered && (
                <Button variant="ghost" onClick={clear} className="w-full md:w-auto">
                  Clear filters
                </Button>
              )}
            </div>

            {rows.length === 0 ? (
              <EmptyState
                icon={Search}
                title="No expenses match these filters"
                description="Try a different category or date range."
                action={<Button onClick={clear}>Clear filters</Button>}
              />
            ) : (
              <>
                <Table>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      <Th>Description</Th>
                      <Th>Category</Th>
                      <Th>Method</Th>
                      <Th right>Amount</Th>
                      <Th right>
                        <span className="sr-only">{t('Actions')}</span>
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((e) => (
                      <tr key={e.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                        <Td className="whitespace-nowrap">{formatDate(e.date)}</Td>
                        <Td>{e.description || <span className="text-neutral-400">—</span>}</Td>
                        <Td>
                          <Badge>{e.category}</Badge>
                        </Td>
                        <Td className="text-neutral-500 dark:text-neutral-400">{t(e.method)}</Td>
                        <Td right>{formatINR(e.amount)}</Td>
                        <Td right>
                          <div className="flex justify-end gap-0.5">
                            <IconButton label="Edit expense" onClick={() => setForm({ initial: e })}>
                              <Pencil size={15} />
                            </IconButton>
                            <IconButton label="Delete expense" danger onClick={() => remove.expense(e.id)}>
                              <Trash2 size={15} />
                            </IconButton>
                          </div>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <div className="space-y-2 p-3 md:hidden">
                  {rows.map((e) => (
                    <MobileRowCard
                      key={e.id}
                      primary={e.description || t('Expense')}
                      amount={formatINR(e.amount)}
                      badge={<Badge>{e.category}</Badge>}
                      secondary={`${formatDate(e.date)} · ${t(e.method)}`}
                      actions={
                        <>
                          <IconButton label="Edit expense" onClick={() => setForm({ initial: e })}>
                            <Pencil size={15} />
                          </IconButton>
                          <IconButton label="Delete expense" danger onClick={() => remove.expense(e.id)}>
                            <Trash2 size={15} />
                          </IconButton>
                        </>
                      }
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <span className="text-neutral-500 dark:text-neutral-400">
                    {rows.length} {t(rows.length === 1 ? 'expense' : 'expenses')}
                    {filtered ? ` (${t('filtered')})` : ''}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {t('Total')} {formatINR(total)}
                  </span>
                </div>
              </>
            )}
          </>
        )}
      </Card>

      {form && <ExpenseForm initial={form.initial} onClose={() => setForm(null)} />}
    </div>
  );
}
