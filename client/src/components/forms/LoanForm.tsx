import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, FormActions, Input, Select, Textarea } from '../ui/Field';
import { DatePicker } from '../ui/DatePicker';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import type { Direction, InterestType, Loan, RatePeriod } from '../../types';
import { today } from '../../lib/dates';
import { formatINR } from '../../lib/format';
import { formatPaiseInput } from '../../domain/money';
import { loanFormSchema, zodFieldErrors } from '../../schemas';

export function LoanForm({
  direction,
  initial,
  onClose,
}: {
  direction: Direction;
  initial?: Loan;
  onClose: () => void;
}) {
  const { data, actions } = useStore();
  const notify = useToast();
  const lent = direction === 'lent';

  const [person, setPerson] = useState(initial?.person ?? '');
  const [principal, setPrincipal] = useState(initial ? formatPaiseInput(initial.principal) : '');
  const [startDate, setStartDate] = useState(initial?.startDate ?? today());
  const [interestType, setInterestType] = useState<InterestType>(initial?.interestType ?? 'simple');
  const [rate, setRate] = useState(initial && initial.rate > 0 ? String(initial.rate) : '');
  const [ratePeriod, setRatePeriod] = useState<RatePeriod>(initial?.ratePeriod ?? 'monthly');
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // When editing, the loan can't shrink below what was already repaid or start after its first payment.
  const existing = initial ? data.payments.filter((p) => p.loanId === initial.id) : [];
  const principalRepaid = existing.filter((p) => p.kind === 'principal').reduce((s, p) => s + p.amount, 0);
  const firstPayment = existing.map((p) => p.date).sort()[0];

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = loanFormSchema.safeParse({
      person,
      principal,
      startDate,
      interestType,
      rate,
      ratePeriod,
      dueDate,
      notes,
    });
    const err: Record<string, string> = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (parsed.success && parsed.data.principal < principalRepaid) {
      err.principal = `Principal can't be below the ${formatINR(principalRepaid)} already repaid.`;
    }
    if (parsed.success && firstPayment && parsed.data.startDate > firstPayment) {
      err.startDate = 'Start date can’t be after the first recorded payment.';
    }
    if (parsed.success && interestType === 'simple' && !(parsed.data.rate > 0 && parsed.data.rate <= 1000)) {
      err.rate = 'Enter a rate greater than 0, or choose “No interest”.';
    }
    if (parsed.success && dueDate && parsed.data.dueDate && parsed.data.dueDate < parsed.data.startDate) {
      err.dueDate = 'Due date can’t be before the start date.';
    }
    setErrors(err);
    if (!parsed.success || Object.keys(err).length) return;

    try {
      await actions.saveLoan({
        ...(initial ? { id: initial.id } : {}),
        direction,
        person: parsed.data.person,
        principal: parsed.data.principal,
        startDate: parsed.data.startDate,
        interestType,
        rate: interestType === 'none' ? 0 : parsed.data.rate,
        ratePeriod,
        dueDate: parsed.data.dueDate || undefined,
        notes: parsed.data.notes.trim() || undefined,
      });
      notify(initial ? 'Loan updated' : lent ? 'Loan added' : 'Borrowing added');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the loan.', 'error');
    }
  }

  return (
    <Modal title={initial ? 'Edit loan' : lent ? 'Lend money' : 'Record borrowing'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label={lent ? 'Lent to' : 'Borrowed from'} htmlFor="loan-person" error={errors.person}>
          <Input
            id="loan-person"
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            placeholder="Name"
            invalid={!!errors.person}
            maxLength={80}
            autoFocus
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Principal (₹)" htmlFor="loan-principal" error={errors.principal}>
            <Input
              id="loan-principal"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              invalid={!!errors.principal}
            />
          </Field>
          <Field label={lent ? 'Lending date' : 'Borrowing date'} htmlFor="loan-start" error={errors.startDate}>
            <DatePicker id="loan-start" value={startDate} onChange={setStartDate} invalid={!!errors.startDate} />
          </Field>
          <Field label="Interest" htmlFor="loan-type">
            <Select id="loan-type" value={interestType} onChange={(value) => setInterestType(value as InterestType)}>
              <option value="simple">Simple interest</option>
              <option value="none">No interest</option>
            </Select>
          </Field>
          <Field label="Principal due date (optional)" htmlFor="loan-due" error={errors.dueDate}>
            <DatePicker id="loan-due" value={dueDate} onChange={setDueDate} invalid={!!errors.dueDate} />
          </Field>
          {interestType === 'simple' && (
            <>
              <Field label="Interest rate (%)" htmlFor="loan-rate" error={errors.rate}>
                <Input
                  id="loan-rate"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  invalid={!!errors.rate}
                />
              </Field>
              <Field label="Rate is charged" htmlFor="loan-period" hint="Per month, quarter or year">
                <Select id="loan-period" value={ratePeriod} onChange={(value) => setRatePeriod(value as RatePeriod)}>
                  <option value="monthly">Per month</option>
                  <option value="quarterly">Per quarter</option>
                  <option value="yearly">Per year</option>
                </Select>
              </Field>
            </>
          )}
        </div>
        <Field label={lent ? 'Notes (optional)' : 'Repayment terms (optional)'} htmlFor="loan-notes">
          <Textarea
            id="loan-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            placeholder={
              lent ? 'e.g. Interest due on the 5th of each month' : 'e.g. Interest monthly, principal after 12 months'
            }
          />
        </Field>
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {initial ? 'Save changes' : lent ? 'Add loan' : 'Add borrowing'}
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
