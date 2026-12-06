import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, FormActions, Input, Select } from '../ui/Field';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { EXPENSE_CATEGORIES } from '../../types';
import type { Budget, ExpenseCategory } from '../../types';
import { formatPaiseInput } from '../../domain/money';
import { budgetFormSchema, zodFieldErrors } from '../../schemas';

export function BudgetForm({ initial, onClose }: { initial?: Budget; onClose: () => void }) {
  const { data, actions } = useStore();
  const notify = useToast();
  const taken = new Set(data.budgets.filter((b) => b.id !== initial?.id).map((b) => b.category));
  const available = EXPENSE_CATEGORIES.filter((c) => !taken.has(c));
  const [category, setCategory] = useState<ExpenseCategory>(initial?.category ?? available[0] ?? 'Food');
  const [limit, setLimit] = useState(initial ? formatPaiseInput(initial.limit) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = budgetFormSchema.safeParse({ category, limit });
    const errors = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (taken.has(category)) errors.category = 'This category already has a budget.';
    setErrors(errors);
    if (!parsed.success || Object.keys(errors).length) return;
    try {
      await actions.saveBudget({
        ...(initial ? { id: initial.id } : {}),
        category: parsed.data.category,
        limit: parsed.data.limit,
      });
      notify(initial ? 'Budget updated' : 'Budget added');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the budget.', 'error');
    }
  }

  return (
    <Modal title={initial ? 'Edit budget' : 'Add budget'} onClose={onClose} size="sm">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Category" htmlFor="bud-cat" error={errors.category}>
          <Select
            id="bud-cat"
            value={category}
            onChange={(value) => setCategory(value as ExpenseCategory)}
            disabled={!!initial}
          >
            {(initial ? EXPENSE_CATEGORIES : available).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Monthly limit (₹)" htmlFor="bud-limit" error={errors.limit}>
          <Input
            id="bud-limit"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            invalid={!!errors.limit}
            autoFocus
          />
        </Field>
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {initial ? 'Save changes' : 'Add budget'}
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
