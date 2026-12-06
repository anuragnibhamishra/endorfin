import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, FormActions, Input } from '../ui/Field';
import { DatePicker } from '../ui/DatePicker';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import type { Income } from '../../types';
import { today } from '../../lib/dates';
import { formatPaiseInput } from '../../domain/money';
import { incomeFormSchema, zodFieldErrors } from '../../schemas';

export function IncomeForm({ initial, onClose }: { initial?: Income; onClose: () => void }) {
  const { actions } = useStore();
  const notify = useToast();
  const [source, setSource] = useState(initial?.source ?? '');
  const [amount, setAmount] = useState(initial ? formatPaiseInput(initial.amount) : '');
  const [date, setDate] = useState(initial?.date ?? today());
  const [note, setNote] = useState(initial?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = incomeFormSchema.safeParse({ source, amount, date, note });
    setErrors(parsed.success ? {} : zodFieldErrors(parsed.error));
    if (!parsed.success) return;
    try {
      await actions.saveIncome({
        ...(initial ? { id: initial.id } : {}),
        source: parsed.data.source,
        amount: parsed.data.amount,
        date: parsed.data.date,
        note: parsed.data.note.trim() || undefined,
      });
      notify(initial ? 'Income updated' : 'Income added');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the income.', 'error');
    }
  }

  return (
    <Modal title={initial ? 'Edit income' : 'Add income'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Source" htmlFor="inc-source" error={errors.source}>
          <Input
            id="inc-source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="e.g. Salary"
            invalid={!!errors.source}
            maxLength={80}
            autoFocus
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₹)" htmlFor="inc-amount" error={errors.amount}>
            <Input
              id="inc-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              invalid={!!errors.amount}
            />
          </Field>
          <Field label="Date" htmlFor="inc-date" error={errors.date}>
            <DatePicker id="inc-date" value={date} onChange={setDate} invalid={!!errors.date} />
          </Field>
        </div>
        <Field label="Note (optional)" htmlFor="inc-note">
          <Input id="inc-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
        </Field>
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {initial ? 'Save changes' : 'Add income'}
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
