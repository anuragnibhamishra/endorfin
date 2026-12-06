import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';

/** Delete flows shared by several pages: ask for confirmation, delete, then show feedback. */
export function useRemovers() {
  const { data, actions } = useStore();
  const confirm = useConfirm();
  const notify = useToast();

  async function perform(action: () => Promise<void>, successMessage: string) {
    try {
      await action();
      notify(successMessage);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not complete the requested change.', 'error');
    }
  }

  return {
    expense: async (id: string) => {
      if (await confirm({ title: 'Delete expense?', message: 'This expense will be removed permanently.' })) {
        await perform(() => actions.removeExpense(id), 'Expense deleted');
      }
    },
    income: async (id: string) => {
      if (await confirm({ title: 'Delete income?', message: 'This income entry will be removed permanently.' })) {
        await perform(() => actions.removeIncome(id), 'Income deleted');
      }
    },
    loan: async (id: string) => {
      const loan = data.loans.find((l) => l.id === id);
      if (!loan) return;
      const count = data.payments.filter((p) => p.loanId === id).length;
      const extra = count > 0 ? ` Its ${count} recorded payment${count === 1 ? '' : 's'} will be deleted too.` : '';
      const ok = await confirm({
        title: `Delete loan with ${loan.person}?`,
        message: `This removes the loan permanently.${extra}`,
      });
      if (ok) {
        await perform(() => actions.removeLoan(id), 'Loan deleted');
      }
    },
    payment: async (id: string) => {
      if (
        await confirm({
          title: 'Delete payment?',
          message: 'Balances and interest will be recalculated without this payment.',
        })
      ) {
        await perform(() => actions.removePayment(id), 'Payment deleted');
      }
    },
    budget: async (id: string) => {
      if (await confirm({ title: 'Delete budget?', message: 'The monthly limit for this category will be removed.' })) {
        await perform(() => actions.removeBudget(id), 'Budget deleted');
      }
    },
    goal: async (id: string) => {
      const goal = data.goals.find((g) => g.id === id);
      if (!goal) return;
      const count = data.savingEntries.filter((e) => e.goalId === id).length;
      const extra =
        count > 0 ? ` Its ${count} contribution/withdrawal record${count === 1 ? '' : 's'} will be deleted too.` : '';
      if (await confirm({ title: `Delete “${goal.name}”?`, message: `This removes the goal permanently.${extra}` })) {
        await perform(() => actions.removeGoal(id), 'Goal deleted');
      }
    },
    entry: async (id: string) => {
      if (
        await confirm({ title: 'Delete entry?', message: 'The goal balance will be recalculated without this entry.' })
      ) {
        await perform(() => actions.removeEntry(id), 'Entry deleted');
      }
    },
  };
}
