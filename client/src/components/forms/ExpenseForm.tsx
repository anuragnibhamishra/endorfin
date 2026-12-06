import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, FormActions, Input, Select } from '../ui/Field';
import { DatePicker } from '../ui/DatePicker';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '../../types';
import type { Expense, ExpenseCategory, PaymentMethod } from '../../types';
import { today } from '../../lib/dates';
import { formatPaiseInput } from '../../domain/money';
import { expenseFormSchema, zodFieldErrors } from '../../schemas';

export function ExpenseForm({ initial, onClose }: { initial?: Expense; onClose: () => void }) {
  const { actions } = useStore();
  const notify = useToast();
  const [amount, setAmount] = useState(initial ? formatPaiseInput(initial.amount) : '');
  const [category, setCategory] = useState<ExpenseCategory>(initial?.category ?? 'Food');
  const [date, setDate] = useState(initial?.date ?? today());
  const [method, setMethod] = useState<PaymentMethod>(initial?.method ?? 'UPI');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = expenseFormSchema.safeParse({ amount, date, category, method, description });
    setErrors(parsed.success ? {} : zodFieldErrors(parsed.error));
    if (!parsed.success) return;
    try {
      await actions.saveExpense({
        ...(initial ? { id: initial.id } : {}),
        date: parsed.data.date,
        amount: parsed.data.amount,
        category: parsed.data.category,
        method: parsed.data.method,
        description: parsed.data.description.trim(),
      });
      notify(initial ? 'Expense updated' : 'Expense added');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the expense.', 'error');
    }
  }

  return (
    <Modal title={initial ? 'Edit expense' : 'Add expense'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₹)" htmlFor="exp-amount" error={errors.amount}>
            <Input
              id="exp-amount"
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
          <Field label="Date" htmlFor="exp-date" error={errors.date}>
            <DatePicker id="exp-date" value={date} onChange={setDate} invalid={!!errors.date} />
          </Field>
          <Field label="Category" htmlFor="exp-cat">
            <Select id="exp-cat" value={category} onChange={(value) => setCategory(value as ExpenseCategory)}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="Payment method" htmlFor="exp-method">
            <Select id="exp-method" value={method} onChange={(value) => setMethod(value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description (optional)" htmlFor="exp-desc">
          <Input
            id="exp-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Groceries"
            maxLength={120}
          />
        </Field>
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {initial ? 'Save changes' : 'Add expense'}
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
