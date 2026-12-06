import { useMemo, useState } from 'react';
import { Eye, HandCoins, Landmark, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../components/ui/Button';
import { Card, EmptyState, PageHeader, StatCard } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/Badge';
import { Input, Select } from '../components/ui/Field';
import { MobileRowCard, Table, Td, Th } from '../components/ui/Table';
import { LoanForm } from '../components/forms/LoanForm';
import { PaymentForm } from '../components/forms/PaymentForm';
import { LoanDetail } from '../components/LoanDetail';
import { useStore } from '../context/StoreContext';
import { useRemovers } from '../hooks/useRemovers';
import { computeAllStats, describeInterest, loanTotals } from '../lib/finance';
import type { LoanStatus } from '../lib/finance';
import { formatDate, formatINR } from '../lib/format';
import type { Direction, Loan } from '../types';
import { useLanguage } from '../context/LanguageContext';

const COPY = {
  lent: {
    title: 'Money Lent',
    description: 'Who owes you money, the interest building up and every repayment.',
    add: 'Lend money',
    person: 'Borrower',
    total: 'Total lent',
    repaid: 'Total received',
    emptyTitle: 'No money lent yet',
    emptyText: 'Add the first person you have lent money to, and record repayments as they come in.',
    icon: HandCoins,
    pay: 'Record payment received',
  },
  borrowed: {
    title: 'Money Borrowed',
    description: 'What you owe, the interest you are paying and every repayment you make.',
    add: 'Record borrowing',
    person: 'Lender',
    total: 'Total borrowed',
    repaid: 'Total paid',
    emptyTitle: 'No money borrowed yet',
    emptyText: 'Record money you have borrowed to keep track of what you owe and what you have paid back.',
    icon: Landmark,
    pay: 'Record payment made',
  },
} as const;

export function LoansPage({ direction }: { direction: Direction }) {
  const { data } = useStore();
  const { t } = useLanguage();
  const remove = useRemovers();
  const copy = COPY[direction];

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | LoanStatus>('all');
  const [form, setForm] = useState<{ initial?: Loan } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [payLoan, setPayLoan] = useState<Loan | null>(null);

  const loans = useMemo(() => data.loans.filter((l) => l.direction === direction), [data.loans, direction]);
  const stats = useMemo(() => computeAllStats(loans, data.payments), [loans, data.payments]);
  const totals = useMemo(() => loanTotals(loans, stats), [loans, stats]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return loans
      .filter(
        (l) => (!q || l.person.toLowerCase().includes(q)) && (status === 'all' || stats.get(l.id)?.status === status),
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [loans, stats, query, status]);

  const lent = direction === 'lent';

  return (
    <div>
      <PageHeader
        title={copy.title}
        description={copy.description}
        actions={
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setForm({})}>
            {copy.add}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={copy.total}
          value={formatINR(totals.principal)}
          sub={`${totals.count} ${t(totals.count === 1 ? 'person' : 'people')}`}
        />
        <StatCard
          label={copy.repaid}
          value={formatINR(totals.totalRepaid)}
          sub={`${formatINR(totals.principalRepaid)} ${t('Principal')} · ${formatINR(totals.interestPaid)} ${t('Interest')}`}
        />
        <StatCard label="Outstanding principal" value={formatINR(totals.outstanding)} />
        <StatCard
          label="Accumulated interest"
          value={formatINR(totals.interestAccrued)}
          sub={`${formatINR(totals.interestPaid)} ${t(lent ? 'received' : 'paid')} · ${formatINR(totals.interestDue)} ${t('due')}`}
        />
      </div>

      <Card className="mt-6">
        {loans.length === 0 ? (
          <EmptyState
            icon={copy.icon}
            title={copy.emptyTitle}
            description={copy.emptyText}
            action={
              <Button variant="primary" icon={<Plus size={16} />} onClick={() => setForm({})}>
                {copy.add}
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 border-b border-neutral-200 p-3 dark:border-neutral-800 sm:grid-cols-2 md:flex md:flex-wrap md:items-center md:p-4">
              <div className="relative min-w-0 md:w-72 md:flex-none">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${copy.person.toLowerCase()}`}
                  aria-label={`Search ${copy.person.toLowerCase()}`}
                  className="pl-9"
                />
              </div>
              <Select
                value={status}
                onChange={(value) => setStatus(value as 'all' | LoanStatus)}
                aria-label="Filter by status"
                className="w-full md:w-44"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="partial">Partially paid</option>
                <option value="overdue">Overdue</option>
                <option value="paid">Paid</option>
              </Select>
            </div>

            {rows.length === 0 ? (
              <EmptyState icon={Search} title="No matching records" description="Try a different name or status." />
            ) : (
              <>
                <Table>
                  <thead>
                    <tr>
                      <Th>{copy.person}</Th>
                      <Th>Date</Th>
                      <Th right>Principal</Th>
                      <Th>Interest</Th>
                      <Th right>Outstanding</Th>
                      <Th right>Interest due</Th>
                      <Th right>{lent ? 'Received' : 'Paid'}</Th>
                      <Th>Status</Th>
                      <Th right>
                        <span className="sr-only">{t('Actions')}</span>
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((l) => {
                      const s = stats.get(l.id)!;
                      return (
                        <tr key={l.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                          <Td>
                            <button
                              type="button"
                              onClick={() => setDetailId(l.id)}
                              className="font-medium hover:text-pink-600 hover:underline dark:hover:text-pink-400"
                            >
                              {l.person}
                            </button>
                          </Td>
                          <Td className="whitespace-nowrap">{formatDate(l.startDate)}</Td>
                          <Td right>{formatINR(l.principal)}</Td>
                          <Td className="whitespace-nowrap text-neutral-500 dark:text-neutral-400">
                            {t(describeInterest(l))}
                          </Td>
                          <Td right>{formatINR(s.outstanding)}</Td>
                          <Td right>{l.interestType === 'none' ? '—' : formatINR(s.interestDue)}</Td>
                          <Td right>{formatINR(s.totalRepaid)}</Td>
                          <Td>
                            <StatusBadge status={s.status} />
                          </Td>
                          <Td right>
                            <div className="flex justify-end gap-0.5">
                              <IconButton label="View details" onClick={() => setDetailId(l.id)}>
                                <Eye size={15} />
                              </IconButton>
                              <IconButton label={copy.pay} onClick={() => setPayLoan(l)}>
                                <Plus size={15} />
                              </IconButton>
                              <IconButton label="Edit loan" onClick={() => setForm({ initial: l })}>
                                <Pencil size={15} />
                              </IconButton>
                              <IconButton label="Delete loan" danger onClick={() => remove.loan(l.id)}>
                                <Trash2 size={15} />
                              </IconButton>
                            </div>
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
                <div className="space-y-2 p-3 md:hidden">
                  {rows.map((l) => {
                    const s = stats.get(l.id)!;
                    return (
                      <MobileRowCard
                        key={l.id}
                        primary={
                          <button
                            type="button"
                            onClick={() => setDetailId(l.id)}
                            className="min-h-10 text-left hover:text-pink-600 dark:hover:text-pink-400"
                          >
                            {l.person}
                          </button>
                        }
                        amount={formatINR(s.outstanding)}
                        badge={<StatusBadge status={s.status} />}
                        secondary={
                          <>
                            {formatDate(l.startDate)} · {describeInterest(l)}
                            <span className="block">
                              {t('Principal')} {formatINR(l.principal)} · {t('Interest due')}{' '}
                              {l.interestType === 'none' ? '—' : formatINR(s.interestDue)}
                            </span>
                            <span className="block">
                              {t(lent ? 'Received' : 'Paid')} {formatINR(s.totalRepaid)}
                            </span>
                          </>
                        }
                        actions={
                          <>
                            <IconButton label="View details" onClick={() => setDetailId(l.id)}>
                              <Eye size={15} />
                            </IconButton>
                            <IconButton label={copy.pay} onClick={() => setPayLoan(l)}>
                              <Plus size={15} />
                            </IconButton>
                            <IconButton label="Edit loan" onClick={() => setForm({ initial: l })}>
                              <Pencil size={15} />
                            </IconButton>
                            <IconButton label="Delete loan" danger onClick={() => remove.loan(l.id)}>
                              <Trash2 size={15} />
                            </IconButton>
                          </>
                        }
                      />
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </Card>

      {form && <LoanForm direction={direction} initial={form.initial} onClose={() => setForm(null)} />}
      {payLoan && <PaymentForm loan={payLoan} onClose={() => setPayLoan(null)} />}
      {detailId && <LoanDetail loanId={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}
