import { useMemo, useState } from 'react';
import { ArrowLeftRight, FileUp, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card, EmptyState, PageHeader } from '../components/ui/Card';
import { Input, Select } from '../components/ui/Field';
import { DatePicker } from '../components/ui/DatePicker';
import { MobileRowCard, Table, Td, Th } from '../components/ui/Table';
import { ExpenseForm } from '../components/forms/ExpenseForm';
import { IncomeForm } from '../components/forms/IncomeForm';
import { LoanForm } from '../components/forms/LoanForm';
import { PaymentForm } from '../components/forms/PaymentForm';
import { SavingEntryForm } from '../components/forms/SavingEntryForm';
import { useStore } from '../context/StoreContext';
import { useRemovers } from '../hooks/useRemovers';
import { buildTransactions } from '../lib/finance';
import { TXN_LABELS, TXN_TONES, TXN_TYPES } from '../lib/labels';
import { useLanguage } from '../context/LanguageContext';
import { formatDate, formatINR } from '../lib/format';
import { roundPaise } from '../domain/money';
import { EXPENSE_CATEGORIES } from '../types';
import type { Txn, TxnType } from '../types';
import { navigateTo } from '../hooks/useBrowserRoute';

const PAGE = 50;
const CATEGORIES = [...EXPENSE_CATEGORIES, 'Income', 'Lending', 'Borrowing', 'Savings'];

/** Opens the right edit form for the record behind a transaction row. */
function TxnEditor({ txn, onClose }: { txn: Txn; onClose: () => void }) {
  const { data } = useStore();
  const { kind, id } = txn.source;
  if (kind === 'expense') {
    const x = data.expenses.find((e) => e.id === id);
    return x ? <ExpenseForm initial={x} onClose={onClose} /> : null;
  }
  if (kind === 'income') {
    const x = data.incomes.find((i) => i.id === id);
    return x ? <IncomeForm initial={x} onClose={onClose} /> : null;
  }
  if (kind === 'loan') {
    const x = data.loans.find((l) => l.id === id);
    return x ? <LoanForm direction={x.direction} initial={x} onClose={onClose} /> : null;
  }
  if (kind === 'payment') {
    const p = data.payments.find((x) => x.id === id);
    const loan = p && data.loans.find((l) => l.id === p.loanId);
    return p && loan ? <PaymentForm loan={loan} initial={p} onClose={onClose} /> : null;
  }
  const e = data.savingEntries.find((x) => x.id === id);
  const goal = e && data.goals.find((g) => g.id === e.goalId);
  return e && goal ? <SavingEntryForm goal={goal} initial={e} onClose={onClose} /> : null;
}

export function TransactionsPage() {
  const { data } = useStore();
  const { t: translate } = useLanguage();
  const remove = useRemovers();
  const [type, setType] = useState<'all' | TxnType>('all');
  const [category, setCategory] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<Txn | null>(null);
  const [adding, setAdding] = useState<'expense' | 'income' | null>(null);
  const [importIdFilter, setImportIdFilter] = useState(() =>
    new URLSearchParams(window.location.search).get('importId'),
  );

  const all = useMemo(() => buildTransactions(data), [data]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      (t) =>
        (type === 'all' || t.type === type) &&
        (!importIdFilter || t.importId === importIdFilter) &&
        (category === 'all' || t.category === category) &&
        (!from || t.date >= from) &&
        (!to || t.date <= to) &&
        (!q || `${t.title} ${t.detail} ${t.category} ${TXN_LABELS[t.type]} ${t.amount}`.toLowerCase().includes(q)),
    );
  }, [all, category, from, importIdFilter, query, to, type]);

  const moneyIn = roundPaise(rows.filter((t) => t.direction === 'in').reduce((s, t) => s + t.amount, 0));
  const moneyOut = roundPaise(rows.filter((t) => t.direction === 'out').reduce((s, t) => s + t.amount, 0));
  const filtered = type !== 'all' || category !== 'all' || !!from || !!to || !!query || !!importIdFilter;
  const clear = () => {
    setType('all');
    setCategory('all');
    setFrom('');
    setTo('');
    setQuery('');
    setImportIdFilter(null);
    if (window.location.search) window.history.replaceState(window.history.state, '', '/transactions');
    setLimit(PAGE);
  };

  async function onDelete(t: Txn) {
    const { kind, id } = t.source;
    if (kind === 'expense') await remove.expense(id);
    else if (kind === 'income') await remove.income(id);
    else if (kind === 'loan') await remove.loan(id);
    else if (kind === 'payment') await remove.payment(id);
    else await remove.entry(id);
  }

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Every expense, income, loan, repayment and savings entry in one place."
        actions={
          <>
            <Button icon={<Plus size={16} />} onClick={() => setAdding('income')}>
              Add income
            </Button>
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setAdding('expense')}>
              Add expense
            </Button>
            <Button icon={<FileUp size={16} />} onClick={() => navigateTo('transactions/import')}>
              Import CSV
            </Button>
          </>
        }
      />

      <Card>
        {importIdFilter && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3 text-sm dark:border-neutral-800">
            <span>Showing transactions from this import.</span>
            <Button variant="ghost" onClick={clear}>
              Show all transactions
            </Button>
          </div>
        )}
        {all.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No transactions yet"
            description="Expenses, income, loans, repayments and savings will all show up here."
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
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(PAGE);
                  }}
                  placeholder="Search"
                  aria-label="Search transactions"
                  className="pl-9"
                />
              </div>
              <Select
                value={type}
                onChange={(value) => {
                  setType(value as 'all' | TxnType);
                  setLimit(PAGE);
                }}
                aria-label="Filter by type"
                className="w-full md:w-48"
              >
                <option value="all">All types</option>
                {TXN_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TXN_LABELS[t]}
                  </option>
                ))}
              </Select>
              <Select
                value={category}
                onChange={(value) => {
                  setCategory(value);
                  setLimit(PAGE);
                }}
                aria-label="Filter by category"
                className="w-full md:w-40"
              >
                <option value="all">All categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
              <div className="grid min-w-0 grid-cols-1 gap-2 min-[360px]:grid-cols-2 md:flex">
                <div className="flex min-w-0 items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
                  <label htmlFor="transactions-from">{translate('From')}</label>
                  <DatePicker
                    id="transactions-from"
                    value={from}
                    onChange={(value) => {
                      setFrom(value);
                      setLimit(PAGE);
                    }}
                    className="min-w-0 flex-1 md:w-40 md:flex-none"
                  />
                </div>
                <div className="flex min-w-0 items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
                  <label htmlFor="transactions-to">{translate('To')}</label>
                  <DatePicker
                    id="transactions-to"
                    value={to}
                    onChange={(value) => {
                      setTo(value);
                      setLimit(PAGE);
                    }}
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
                title="No transactions match these filters"
                description="Try a different type, category or date range."
                action={<Button onClick={clear}>Clear filters</Button>}
              />
            ) : (
              <>
                <Table>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      <Th>Description</Th>
                      <Th>Type</Th>
                      <Th>Category</Th>
                      <Th right>Amount</Th>
                      <Th right>
                        <span className="sr-only">{translate('Actions')}</span>
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((t) => (
                      <tr key={t.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                        <Td className="whitespace-nowrap">{formatDate(t.date)}</Td>
                        <Td>
                          <p className="font-medium">{t.title}</p>
                          {t.detail && <p className="text-xs text-neutral-500 dark:text-neutral-400">{t.detail}</p>}
                        </Td>
                        <Td>
                          <Badge tone={TXN_TONES[t.type]}>{TXN_LABELS[t.type]}</Badge>
                        </Td>
                        <Td className="text-neutral-500 dark:text-neutral-400">{translate(t.category)}</Td>
                        <Td
                          right
                          className={t.direction === 'in' ? 'text-emerald-600 dark:text-emerald-400' : undefined}
                        >
                          {t.direction === 'in' ? '+' : '−'}
                          {formatINR(t.amount)}
                        </Td>
                        <Td right>
                          <div className="flex justify-end gap-0.5">
                            <IconButton label="Edit" onClick={() => setEditing(t)}>
                              <Pencil size={15} />
                            </IconButton>
                            <IconButton label="Delete" danger onClick={() => onDelete(t)}>
                              <Trash2 size={15} />
                            </IconButton>
                          </div>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <div className="space-y-2 p-3 md:hidden">
                  {rows.slice(0, limit).map((t) => (
                    <MobileRowCard
                      key={t.id}
                      primary={t.title}
                      amount={
                        <span className={t.direction === 'in' ? 'text-emerald-600 dark:text-emerald-400' : undefined}>
                          {t.direction === 'in' ? '+' : '−'}
                          {formatINR(t.amount)}
                        </span>
                      }
                      badge={<Badge tone={TXN_TONES[t.type]}>{TXN_LABELS[t.type]}</Badge>}
                      secondary={
                        <>
                          {formatDate(t.date)} · {translate(t.category)}
                          {t.detail && <span className="block">{t.detail}</span>}
                        </>
                      }
                      actions={
                        <>
                          <IconButton label="Edit" onClick={() => setEditing(t)}>
                            <Pencil size={15} />
                          </IconButton>
                          <IconButton label="Delete" danger onClick={() => onDelete(t)}>
                            <Trash2 size={15} />
                          </IconButton>
                        </>
                      }
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="text-neutral-500 dark:text-neutral-400">
                    {translate('Showing {shown} of {total}')
                      .replace('{shown}', String(Math.min(limit, rows.length)))
                      .replace('{total}', String(rows.length))}
                  </span>
                  <span className="tabular-nums">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {translate('In')} {formatINR(moneyIn)}
                    </span>
                    <span className="mx-2 text-neutral-400">·</span>
                    <span>
                      {translate('Out')} {formatINR(moneyOut)}
                    </span>
                  </span>
                </div>
                {rows.length > limit && (
                  <div className="border-t border-neutral-200 p-3 text-center dark:border-neutral-800">
                    <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>
                      Show more
                    </Button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </Card>

      {adding === 'expense' && <ExpenseForm onClose={() => setAdding(null)} />}
      {adding === 'income' && <IncomeForm onClose={() => setAdding(null)} />}
      {editing && <TxnEditor txn={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
