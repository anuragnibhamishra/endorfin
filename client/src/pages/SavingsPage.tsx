import { useMemo, useState } from 'react';
import { ChevronDown, Minus, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card, EmptyState, PageHeader, ProgressBar, StatCard } from '../components/ui/Card';
import { MobileRowCard, Table, Td, Th } from '../components/ui/Table';
import { GoalForm } from '../components/forms/GoalForm';
import { SavingEntryForm } from '../components/forms/SavingEntryForm';
import { useStore } from '../context/StoreContext';
import { useRemovers } from '../hooks/useRemovers';
import { goalBalance, totalSavings } from '../lib/finance';
import { diffDays, monthsBetween, parseISO, today } from '../lib/dates';
import { formatDate, formatINR } from '../lib/format';
import { roundPaise } from '../domain/money';
import { cn } from '../lib/cn';
import { useLanguage } from '../context/LanguageContext';
import type { Goal, SavingEntry } from '../types';

export function SavingsPage() {
  const { data } = useStore();
  const { t: translate } = useLanguage();
  const remove = useRemovers();
  const [goalForm, setGoalForm] = useState<{ initial?: Goal } | null>(null);
  const [entryForm, setEntryForm] = useState<{ goal: Goal; initial?: SavingEntry; type?: SavingEntry['type'] } | null>(
    null,
  );
  const [open, setOpen] = useState<string | null>(null);

  const total = useMemo(() => totalSavings(data.savingEntries), [data.savingEntries]);
  const t = today();
  const goals = useMemo(() => [...data.goals].sort((a, b) => a.deadline.localeCompare(b.deadline)), [data.goals]);
  const targetSum = roundPaise(data.goals.reduce((s, g) => s + g.target, 0));

  return (
    <div>
      <PageHeader
        title="Savings"
        description="Set goals, add money towards them and see how close you are."
        actions={
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setGoalForm({})}>
            Add goal
          </Button>
        }
      />

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={PiggyBank}
            title="No savings goals yet"
            description="Create a goal with a target amount and deadline, then record contributions as you save."
            action={
              <Button variant="primary" icon={<Plus size={16} />} onClick={() => setGoalForm({})}>
                Add goal
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Total saved" value={formatINR(total)} />
            <StatCard label="Combined targets" value={formatINR(targetSum)} />
            <StatCard label="Goals" value={String(goals.length)} />
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            {goals.map((g) => {
              const saved = goalBalance(g.id, data.savingEntries);
              const left = roundPaise(g.target - saved);
              const done = saved >= g.target;
              const pastDeadline = g.deadline < t;
              const daysLeft = diffDays(parseISO(t), parseISO(g.deadline));
              const perMonth =
                !done && !pastDeadline ? Math.ceil(left / Math.max(1, Math.ceil(monthsBetween(t, g.deadline)))) : 0;
              const entries = data.savingEntries
                .filter((e) => e.goalId === g.id)
                .sort((a, b) => b.date.localeCompare(a.date));
              const expanded = open === g.id;
              return (
                <Card key={g.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words font-semibold">{g.name}</h2>
                      <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
                        {translate('By')} {formatDate(g.deadline)}
                        {!done &&
                          !pastDeadline &&
                          ` · ${daysLeft} ${translate(daysLeft === 1 ? 'day' : 'days')} ${translate('left')}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {done ? (
                        <Badge tone="green">Goal reached</Badge>
                      ) : pastDeadline ? (
                        <Badge tone="red">Past deadline</Badge>
                      ) : (
                        <Badge tone="pink">In progress</Badge>
                      )}
                      <IconButton label="Edit goal" onClick={() => setGoalForm({ initial: g })}>
                        <Pencil size={15} />
                      </IconButton>
                      <IconButton label="Delete goal" danger onClick={() => remove.goal(g.id)}>
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-baseline justify-between gap-1">
                    <p className="min-w-0 break-words text-2xl font-semibold tabular-nums tracking-tight">
                      {formatINR(saved)}
                    </p>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                      {translate('of')} {formatINR(g.target)}
                    </p>
                  </div>
                  <div className="mt-2">
                    <ProgressBar
                      value={saved}
                      max={g.target}
                      tone={done ? 'green' : pastDeadline ? 'red' : 'pink'}
                      label={`${g.name} ${translate('progress')}`}
                    />
                  </div>
                  <p className="mt-2 break-words text-xs text-neutral-500 dark:text-neutral-400">
                    {Math.min(100, Math.max(0, Math.round((saved / g.target) * 100)))}% {translate('saved')}
                    {!done && ` · ${formatINR(left)} ${translate('to go')}`}
                    {perMonth > 0 &&
                      ` · ${translate('about')} ${formatINR(perMonth)} ${translate('a month to reach it')}`}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Plus size={14} />}
                      onClick={() => setEntryForm({ goal: g, type: 'contribution' })}
                    >
                      Add money
                    </Button>
                    <Button
                      size="sm"
                      icon={<Minus size={14} />}
                      onClick={() => setEntryForm({ goal: g, type: 'withdrawal' })}
                      disabled={saved <= 0}
                    >
                      Withdraw
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setOpen(expanded ? null : g.id)}
                      aria-expanded={expanded}
                    >
                      {translate('History ({count})').replace('{count}', String(entries.length))}
                      <ChevronDown size={14} className={cn(expanded && 'rotate-180')} />
                    </Button>
                  </div>

                  {expanded && (
                    <div className="mt-3 border-t border-neutral-200 dark:border-neutral-800">
                      {entries.length === 0 ? (
                        <p className="py-4 text-sm text-neutral-500 dark:text-neutral-400">
                          {translate('No contributions or withdrawals yet.')}
                        </p>
                      ) : (
                        <>
                          <Table>
                            <thead>
                              <tr>
                                <Th>Date</Th>
                                <Th>Type</Th>
                                <Th right>Amount</Th>
                                <Th right>
                                  <span className="sr-only">{translate('Actions')}</span>
                                </Th>
                              </tr>
                            </thead>
                            <tbody>
                              {entries.map((e) => (
                                <tr key={e.id}>
                                  <Td className="whitespace-nowrap">{formatDate(e.date)}</Td>
                                  <Td>
                                    <Badge tone={e.type === 'contribution' ? 'green' : 'amber'}>
                                      {e.type === 'contribution' ? 'Contribution' : 'Withdrawal'}
                                    </Badge>
                                    {e.note && (
                                      <span className="ml-2 text-xs text-neutral-500 dark:text-neutral-400">
                                        {e.note}
                                      </span>
                                    )}
                                  </Td>
                                  <Td right>
                                    {e.type === 'contribution' ? '+' : '−'}
                                    {formatINR(e.amount)}
                                  </Td>
                                  <Td right>
                                    <div className="flex justify-end gap-0.5">
                                      <IconButton
                                        label="Edit entry"
                                        onClick={() => setEntryForm({ goal: g, initial: e })}
                                      >
                                        <Pencil size={15} />
                                      </IconButton>
                                      <IconButton label="Delete entry" danger onClick={() => remove.entry(e.id)}>
                                        <Trash2 size={15} />
                                      </IconButton>
                                    </div>
                                  </Td>
                                </tr>
                              ))}
                            </tbody>
                          </Table>
                          <div className="space-y-2 py-3 md:hidden">
                            {entries.map((e) => (
                              <MobileRowCard
                                key={e.id}
                                primary={formatDate(e.date)}
                                amount={
                                  <>
                                    {e.type === 'contribution' ? '+' : '−'}
                                    {formatINR(e.amount)}
                                  </>
                                }
                                badge={
                                  <Badge tone={e.type === 'contribution' ? 'green' : 'amber'}>
                                    {e.type === 'contribution' ? 'Contribution' : 'Withdrawal'}
                                  </Badge>
                                }
                                secondary={e.note}
                                actions={
                                  <>
                                    <IconButton
                                      label="Edit entry"
                                      onClick={() => setEntryForm({ goal: g, initial: e })}
                                    >
                                      <Pencil size={15} />
                                    </IconButton>
                                    <IconButton label="Delete entry" danger onClick={() => remove.entry(e.id)}>
                                      <Trash2 size={15} />
                                    </IconButton>
                                  </>
                                }
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}

      {goalForm && <GoalForm initial={goalForm.initial} onClose={() => setGoalForm(null)} />}
      {entryForm && (
        <SavingEntryForm
          goal={entryForm.goal}
          initial={entryForm.initial}
          defaultType={entryForm.type}
          onClose={() => setEntryForm(null)}
        />
      )}
    </div>
  );
}
