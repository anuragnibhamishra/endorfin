import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Modal } from './ui/Modal';
import { Button, IconButton } from './ui/Button';
import { Badge, StatusBadge } from './ui/Badge';
import { EmptyState } from './ui/Card';
import { MobileRowCard, Table, Td, Th } from './ui/Table';
import { LoanForm } from './forms/LoanForm';
import { PaymentForm } from './forms/PaymentForm';
import { useStore } from '../context/StoreContext';
import { useRemovers } from '../hooks/useRemovers';
import { computeLoanStats, describeInterest } from '../lib/finance';
import { formatDate, formatINR } from '../lib/format';
import { cn } from '../lib/cn';
import type { Payment, PaymentKind } from '../types';
import { useLanguage } from '../context/LanguageContext';

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'bad' }) {
  const { t } = useLanguage();
  return (
    <div className="rounded-md border border-neutral-200 p-3 dark:border-neutral-800">
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{t(label)}</p>
      <p
        className={cn(
          'mt-0.5 min-w-0 break-words text-lg font-semibold tabular-nums',
          tone === 'bad' && 'text-red-600 dark:text-red-400',
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 break-words text-xs text-neutral-500 dark:text-neutral-400">{t(sub)}</p>}
    </div>
  );
}

export function LoanDetail({ loanId, onClose }: { loanId: string; onClose: () => void }) {
  const { data } = useStore();
  const { t } = useLanguage();
  const remove = useRemovers();
  const [tab, setTab] = useState<'payments' | 'schedule'>('payments');
  const [payForm, setPayForm] = useState<{ initial?: Payment; kind?: PaymentKind } | null>(null);
  const [editing, setEditing] = useState(false);
  const [shares, setShares] = useState<Array<{ id: string; expiresAt: string | null; revokedAt: string | null }>>([]);
  const [createdLink, setCreatedLink] = useState('');
  const [expiry, setExpiry] = useState('');

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/v1/loans/${loanId}/shares`, { credentials: 'include' })
      .then((response) => (response.ok ? response.json() : []))
      .then((value) => {
        if (!cancelled) setShares(value);
      });
    return () => {
      cancelled = true;
    };
  }, [loanId]);

  async function createShare() {
    const body = expiry ? { expiresAt: new Date(expiry).toISOString() } : {};
    const response = await fetch(`/api/v1/loans/${loanId}/shares`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) return;
    const share = await response.json();
    const url = `${window.location.origin}${share.url}`;
    setCreatedLink(url);
    setShares((current) => [{ id: share.id, expiresAt: share.expiresAt, revokedAt: null }, ...current]);
  }

  async function revokeShare(shareId: string) {
    const response = await fetch(`/api/v1/loans/${loanId}/shares/${shareId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!response.ok) return;
    setShares((current) =>
      current.map((share) => (share.id === shareId ? { ...share, revokedAt: new Date().toISOString() } : share)),
    );
  }

  const loan = data.loans.find((l) => l.id === loanId);
  const pays = useMemo(() => data.payments.filter((p) => p.loanId === loanId), [data.payments, loanId]);
  const history = useMemo(() => [...pays].sort((a, b) => b.date.localeCompare(a.date)), [pays]);
  const stats = useMemo(() => (loan ? computeLoanStats(loan, pays) : null), [loan, pays]);

  if (!loan || !stats) return null;
  const lent = loan.direction === 'lent';
  const hasInterest = loan.interestType === 'simple' && loan.rate > 0;

  return (
    <>
      <Modal title={`${t(lent ? 'Loan to' : 'Borrowed from')} ${loan.person}`} onClose={onClose} size="xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 text-sm text-neutral-600 dark:text-neutral-300">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={stats.status} />
              <span>{t(describeInterest(loan))}</span>
              <span className="text-neutral-400">·</span>
              <span>
                {t('Started')} {formatDate(loan.startDate)}
              </span>
              {loan.dueDate && (
                <>
                  <span className="text-neutral-400">·</span>
                  <span>
                    {t('Principal due')} {formatDate(loan.dueDate)}
                  </span>
                </>
              )}
            </div>
            {loan.notes && <p className="text-neutral-500 dark:text-neutral-400">{loan.notes}</p>}
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button className="w-full sm:w-auto" icon={<Pencil size={14} />} onClick={() => setEditing(true)}>
              Edit loan
            </Button>
            <Button
              className="w-full sm:w-auto"
              variant="primary"
              icon={<Plus size={16} />}
              onClick={() => setPayForm({})}
            >
              {lent ? 'Record payment received' : 'Record payment made'}
            </Button>
          </div>
        </div>

        <section className="mt-5 rounded-md border border-neutral-200 p-3 dark:border-neutral-800">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Shareable statement</h3>
              <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                Public read-only access. The link is shown only once.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-neutral-500 dark:text-neutral-400">
                Optional expiry
                <input
                  type="datetime-local"
                  value={expiry}
                  onChange={(event) => setExpiry(event.target.value)}
                  className="mt-1 block h-10 rounded-md border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                />
              </label>
              <Button onClick={() => void createShare()}>Create share link</Button>
            </div>
          </div>
          {createdLink && (
            <div className="mt-3 flex min-w-0 items-center gap-2 rounded-md bg-neutral-100 p-2 dark:bg-neutral-800">
              <input readOnly value={createdLink} className="min-w-0 flex-1 bg-transparent px-1 text-xs" />
              <Button onClick={() => void navigator.clipboard?.writeText(createdLink)} className="shrink-0">
                Copy
              </Button>
            </div>
          )}
          {shares.some((share) => !share.revokedAt) && (
            <div className="mt-3 space-y-2">
              {shares
                .filter((share) => !share.revokedAt)
                .map((share) => (
                  <div key={share.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-neutral-500 dark:text-neutral-400">
                      Active{share.expiresAt ? ` · expires ${formatDate(share.expiresAt.slice(0, 10))}` : ''}
                    </span>
                    <Button onClick={() => void revokeShare(share.id)}>Revoke</Button>
                  </div>
                ))}
            </div>
          )}
        </section>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={lent ? 'Principal lent' : 'Principal borrowed'} value={formatINR(stats.principal)} />
          <Stat label={lent ? 'Principal received' : 'Principal paid'} value={formatINR(stats.principalRepaid)} />
          <Stat label="Outstanding principal" value={formatINR(stats.outstanding)} />
          <Stat
            label={lent ? 'Total received' : 'Total paid'}
            value={formatINR(stats.totalRepaid)}
            sub="Principal + interest"
          />
          {hasInterest && (
            <>
              <Stat label="Interest accrued" value={formatINR(stats.interestAccrued)} sub="Up to today" />
              <Stat label={lent ? 'Interest received' : 'Interest paid'} value={formatINR(stats.interestPaid)} />
              <Stat
                label={stats.interestAdvance > 0 ? 'Interest paid in advance' : 'Interest due'}
                value={formatINR(stats.interestAdvance > 0 ? stats.interestAdvance : stats.interestDue)}
                tone={stats.interestDue > 0.5 && stats.status === 'overdue' ? 'bad' : undefined}
              />
              <Stat
                label="Months of interest settled"
                value={`${stats.monthsPaid} of ${stats.monthsElapsed}`}
                sub="Completed months"
              />
            </>
          )}
        </div>

        <div
          className="mt-6 flex gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800"
          role="tablist"
        >
          {(
            [
              ['payments', t(`Payment history (${history.length})`)],
              ['schedule', t('Monthly interest')],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                '-mb-px min-h-10 shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium',
                tab === key
                  ? 'border-pink-500 text-pink-700 dark:text-pink-400'
                  : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100',
              )}
            >
              {t(label)}
            </button>
          ))}
        </div>

        {tab === 'payments' &&
          (history.length === 0 ? (
            <EmptyState
              icon={Plus}
              title="No payments yet"
              description={
                lent
                  ? 'Payments you receive from this person will appear here.'
                  : 'Payments you make to this lender will appear here.'
              }
            />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th right>Amount</Th>
                    <Th>Note</Th>
                    <Th right>
                      <span className="sr-only">{t('Actions')}</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((p) => (
                    <tr key={p.id}>
                      <Td>{formatDate(p.date)}</Td>
                      <Td>
                        <Badge tone={p.kind === 'principal' ? 'pink' : 'blue'}>
                          {p.kind === 'principal' ? 'Principal' : 'Interest'}
                        </Badge>
                      </Td>
                      <Td right>{formatINR(p.amount)}</Td>
                      <Td className="text-neutral-500 dark:text-neutral-400">{p.note ?? '—'}</Td>
                      <Td right>
                        <div className="flex justify-end gap-1">
                          <IconButton label="Edit payment" onClick={() => setPayForm({ initial: p })}>
                            <Pencil size={15} />
                          </IconButton>
                          <IconButton label="Delete payment" danger onClick={() => remove.payment(p.id)}>
                            <Trash2 size={15} />
                          </IconButton>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <div className="space-y-2 py-3 md:hidden">
                {history.map((p) => (
                  <MobileRowCard
                    key={p.id}
                    primary={formatDate(p.date)}
                    amount={formatINR(p.amount)}
                    badge={
                      <Badge tone={p.kind === 'principal' ? 'pink' : 'blue'}>
                        {p.kind === 'principal' ? 'Principal' : 'Interest'}
                      </Badge>
                    }
                    secondary={p.note}
                    actions={
                      <>
                        <IconButton label="Edit payment" onClick={() => setPayForm({ initial: p })}>
                          <Pencil size={15} />
                        </IconButton>
                        <IconButton label="Delete payment" danger onClick={() => remove.payment(p.id)}>
                          <Trash2 size={15} />
                        </IconButton>
                      </>
                    }
                  />
                ))}
              </div>
            </>
          ))}

        {tab === 'schedule' &&
          (!hasInterest ? (
            <EmptyState
              icon={Plus}
              title="No interest on this loan"
              description="Only principal is tracked. Edit the loan to add an interest rate."
            />
          ) : (
            <>
              <p className="py-3 text-xs text-neutral-500 dark:text-neutral-400">
                {t(
                  'Simple interest on the principal outstanding each month. Interest payments are applied to the oldest unpaid month first.',
                )}
              </p>
              <Table>
                <thead>
                  <tr>
                    <Th>Month</Th>
                    <Th>Period</Th>
                    <Th right>Interest</Th>
                    <Th right>Paid</Th>
                    <Th right>Balance</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {stats.schedule.map((s) => (
                    <tr key={s.index}>
                      <Td>{s.index}</Td>
                      <Td className="whitespace-nowrap">
                        {formatDate(s.start)} – {formatDate(s.end)}
                      </Td>
                      <Td right>{formatINR(s.due)}</Td>
                      <Td right>{formatINR(s.paid)}</Td>
                      <Td right>{formatINR(Math.max(0, s.due - s.paid))}</Td>
                      <Td>
                        <StatusBadge status={s.status} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <div className="space-y-2 py-3 md:hidden">
                {stats.schedule.map((s) => (
                  <MobileRowCard
                    key={s.index}
                    primary={`${t('Month')} ${s.index}`}
                    amount={formatINR(Math.max(0, s.due - s.paid))}
                    badge={<StatusBadge status={s.status} />}
                    secondary={
                      <>
                        {formatDate(s.start)} – {formatDate(s.end)}
                        <span className="block">
                          Interest {formatINR(s.due)} · Paid {formatINR(s.paid)}
                        </span>
                      </>
                    }
                  />
                ))}
              </div>
            </>
          ))}
      </Modal>

      {payForm && (
        <PaymentForm
          loan={loan}
          initial={payForm.initial}
          defaultKind={payForm.kind}
          onClose={() => setPayForm(null)}
        />
      )}
      {editing && <LoanForm direction={loan.direction} initial={loan} onClose={() => setEditing(false)} />}
    </>
  );
}
