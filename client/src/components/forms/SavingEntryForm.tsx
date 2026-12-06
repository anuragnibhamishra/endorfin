import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, FormActions, Input, Segmented } from '../ui/Field';
import { DatePicker } from '../ui/DatePicker';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import type { Goal, SavingEntry } from '../../types';
import { goalBalance } from '../../lib/finance';
import { today } from '../../lib/dates';
import { formatINR } from '../../lib/format';
import { formatPaiseInput } from '../../domain/money';
import { savingEntryFormSchema, zodFieldErrors } from '../../schemas';

export function SavingEntryForm({
  goal,
  initial,
  defaultType = 'contribution',
  onClose,
}: {
  goal: Goal;
  initial?: SavingEntry;
  defaultType?: SavingEntry['type'];
  onClose: () => void;
}) {
  const { data, actions } = useStore();
  const notify = useToast();
  const [type, setType] = useState<SavingEntry['type']>(initial?.type ?? defaultType);
  const [amount, setAmount] = useState(initial ? formatPaiseInput(initial.amount) : '');
  const [date, setDate] = useState(initial?.date ?? today());
  const [note, setNote] = useState(initial?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Balance available for withdrawal, ignoring the entry being edited.
  const balance = goalBalance(
    goal.id,
    data.savingEntries.filter((e) => e.id !== initial?.id),
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = savingEntryFormSchema.safeParse({ amount, date, note, type });
    const errors = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (parsed.success && type === 'withdrawal' && parsed.data.amount > balance) {
      errors.amount = `You can withdraw at most ${formatINR(balance)} from this goal.`;
    }
    setErrors(errors);
    if (!parsed.success || Object.keys(errors).length) return;
    try {
      await actions.saveEntry({
        ...(initial ? { id: initial.id } : {}),
        goalId: goal.id,
        type: parsed.data.type,
        amount: parsed.data.amount,
        date: parsed.data.date,
        note: parsed.data.note.trim() || undefined,
      });
      notify(initial ? 'Entry updated' : type === 'contribution' ? 'Contribution added' : 'Withdrawal recorded');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the savings entry.', 'error');
    }
  }

  return (
    <Modal title={`${initial ? 'Edit entry' : 'Add entry'} · ${goal.name}`} onClose={onClose} size="sm">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Segmented
          label="Entry type"
          value={type}
          onChange={setType}
          options={[
            { value: 'contribution', label: 'Contribution' },
            { value: 'withdrawal', label: 'Withdrawal' },
          ]}
        />
        <Field
          label="Amount (₹)"
          htmlFor="sav-amount"
          error={errors.amount}
          hint={type === 'withdrawal' ? `Available: ${formatINR(balance)}` : undefined}
        >
          <Input
            id="sav-amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            invalid={!!errors.amount}
            autoFocus
          />
        </Field>
        <Field label="Date" htmlFor="sav-date" error={errors.date}>
          <DatePicker id="sav-date" value={date} onChange={setDate} invalid={!!errors.date} />
        </Field>
        <Field label="Note (optional)" htmlFor="sav-note">
          <Input id="sav-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
        </Field>
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {initial ? 'Save changes' : 'Save entry'}
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
