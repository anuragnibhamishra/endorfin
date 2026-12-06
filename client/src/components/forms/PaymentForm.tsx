import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, FormActions, Input, Segmented } from '../ui/Field';
import { DatePicker } from '../ui/DatePicker';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import type { Loan, Payment, PaymentKind } from '../../types';
import { computeLoanStats } from '../../lib/finance';
import { today } from '../../lib/dates';
import { formatDate, formatINR } from '../../lib/format';
import { formatPaiseInput } from '../../domain/money';
import { paymentFormSchema, zodFieldErrors } from '../../schemas';
import { useLanguage } from '../../context/LanguageContext';

export function PaymentForm({
  loan,
  initial,
  defaultKind = 'interest',
  onClose,
}: {
  loan: Loan;
  initial?: Payment;
  defaultKind?: PaymentKind;
  onClose: () => void;
}) {
  const { data, actions } = useStore();
  const { t } = useLanguage();
  const notify = useToast();
  const lent = loan.direction === 'lent';
  const hasInterest = loan.interestType === 'simple' && loan.rate > 0;

  const [kind, setKind] = useState<PaymentKind>(initial?.kind ?? (hasInterest ? defaultKind : 'principal'));
  const [amount, setAmount] = useState(initial ? formatPaiseInput(initial.amount) : '');
  const [date, setDate] = useState(initial?.date ?? today());
  const [note, setNote] = useState(initial?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Figures for this loan without the payment being edited, so the hints stay accurate.
  const others = useMemo(
    () => data.payments.filter((p) => p.loanId === loan.id && p.id !== initial?.id),
    [data.payments, loan.id, initial?.id],
  );
  const stats = useMemo(() => computeLoanStats(loan, others), [loan, others]);
  const suggested = kind === 'principal' ? stats.outstanding : stats.interestDue;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = paymentFormSchema.safeParse({ amount, date, note, kind });
    const err: Record<string, string> = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (parsed.success && kind === 'principal' && parsed.data.amount > stats.outstanding) {
      err.amount = `Principal payment can’t exceed the ${formatINR(stats.outstanding)} still outstanding.`;
    }
    if (parsed.success && parsed.data.date < loan.startDate)
      err.date = `Payment can’t be before the loan start (${formatDate(loan.startDate)}).`;
    setErrors(err);
    if (!parsed.success || Object.keys(err).length) return;
    try {
      await actions.savePayment({
        ...(initial ? { id: initial.id } : {}),
        loanId: loan.id,
        kind: parsed.data.kind,
        amount: parsed.data.amount,
        date: parsed.data.date,
        note: parsed.data.note.trim() || undefined,
      });
      notify(initial ? 'Payment updated' : lent ? 'Payment received' : 'Payment recorded');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the payment.', 'error');
    }
  }

  return (
    <Modal
      title={`${initial ? 'Edit payment' : lent ? 'Record payment received' : 'Record payment made'} · ${loan.person}`}
      onClose={onClose}
      size="sm"
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {hasInterest && (
          <Segmented
            label="Payment type"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'interest', label: 'Interest' },
              { value: 'principal', label: 'Principal' },
            ]}
          />
        )}
        <Field
          label="Amount (₹)"
          htmlFor="pay-amount"
          error={errors.amount}
          hint={
            <span>
              {t(kind === 'principal' ? 'Outstanding principal' : 'Interest due now')}: {formatINR(suggested)}
              {suggested > 0 && (
                <>
                  {' · '}
                  <button
                    type="button"
                    onClick={() => setAmount(formatPaiseInput(suggested))}
                    className="inline-flex min-h-10 items-center font-medium text-pink-600 hover:underline dark:text-pink-400"
                  >
                    {t('Use this amount')}
                  </button>
                </>
              )}
            </span>
          }
        >
          <Input
            id="pay-amount"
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
        <Field label="Date" htmlFor="pay-date" error={errors.date}>
          <DatePicker id="pay-date" value={date} onChange={setDate} invalid={!!errors.date} />
        </Field>
        <Field label="Note (optional)" htmlFor="pay-note">
          <Input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
        </Field>
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {initial ? 'Save changes' : 'Save payment'}
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
