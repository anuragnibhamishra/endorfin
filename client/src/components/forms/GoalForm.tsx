import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, FormActions, Input } from '../ui/Field';
import { DatePicker } from '../ui/DatePicker';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import type { Goal } from '../../types';
import { addMonthsISO, today } from '../../lib/dates';
import { formatPaiseInput } from '../../domain/money';
import { goalFormSchema, zodFieldErrors } from '../../schemas';

export function GoalForm({ initial, onClose }: { initial?: Goal; onClose: () => void }) {
  const { actions } = useStore();
  const notify = useToast();
  const [name, setName] = useState(initial?.name ?? '');
  const [target, setTarget] = useState(initial ? formatPaiseInput(initial.target) : '');
  const [deadline, setDeadline] = useState(initial?.deadline ?? addMonthsISO(today(), 6));
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = goalFormSchema.safeParse({ name, target, deadline });
    setErrors(parsed.success ? {} : zodFieldErrors(parsed.error));
    if (!parsed.success) return;
    try {
      await actions.saveGoal({
        ...(initial ? { id: initial.id } : {}),
        name: parsed.data.name,
        target: parsed.data.target,
        deadline: parsed.data.deadline,
      });
      notify(initial ? 'Goal updated' : 'Goal added');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the goal.', 'error');
    }
  }

  return (
    <Modal title={initial ? 'Edit goal' : 'Add savings goal'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Goal name" htmlFor="goal-name" error={errors.name}>
          <Input
            id="goal-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Emergency fund"
            invalid={!!errors.name}
            maxLength={60}
            autoFocus
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Target amount (₹)" htmlFor="goal-target" error={errors.target}>
            <Input
              id="goal-target"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              invalid={!!errors.target}
            />
          </Field>
          <Field label="Deadline" htmlFor="goal-deadline" error={errors.deadline}>
            <DatePicker id="goal-deadline" value={deadline} onChange={setDeadline} invalid={!!errors.deadline} />
          </Field>
        </div>
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {initial ? 'Save changes' : 'Add goal'}
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
