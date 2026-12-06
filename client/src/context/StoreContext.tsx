import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppData, Budget, Expense, Goal, Income, Loan, Payment, SavingEntry, Settings } from '../types';
import { createSampleData } from '../lib/sampleData';
import { emptyData } from '../lib/storage';
import { createAppRepository, syncOfflineOutbox } from '../repositories';
import type { NewRecord } from '../repositories';
import { OFFLINE_SYNCED_EVENT, setActiveOfflineUser } from '../lib/offline';
import { useAuth } from './AuthContext';

const APP_DATA_QUERY_KEY = ['app-data'] as const;

export interface Actions {
  saveLoan(loan: NewRecord<Loan>): Promise<void>;
  removeLoan(id: string): Promise<void>;
  savePayment(payment: NewRecord<Payment>): Promise<void>;
  removePayment(id: string): Promise<void>;
  saveExpense(expense: NewRecord<Expense>): Promise<void>;
  removeExpense(id: string): Promise<void>;
  saveIncome(income: NewRecord<Income>): Promise<void>;
  removeIncome(id: string): Promise<void>;
  saveBudget(budget: NewRecord<Budget>): Promise<void>;
  removeBudget(id: string): Promise<void>;
  saveGoal(goal: NewRecord<Goal>): Promise<void>;
  removeGoal(id: string): Promise<void>;
  saveEntry(entry: NewRecord<SavingEntry>): Promise<void>;
  removeEntry(id: string): Promise<void>;
  updateSettings(settings: Partial<Settings>): Promise<void>;
  replaceAll(data: AppData): Promise<void>;
  importLocalData(data: AppData): Promise<void>;
  loadSample(): Promise<void>;
  clearAll(): Promise<void>;
}

interface Store {
  data: AppData;
  actions: Actions;
  isLoading: boolean;
  error: Error | null;
  retry(): Promise<unknown>;
}

type Command =
  | { kind: 'saveLoan'; value: NewRecord<Loan> }
  | { kind: 'removeLoan'; id: string }
  | { kind: 'savePayment'; value: NewRecord<Payment> }
  | { kind: 'removePayment'; id: string }
  | { kind: 'saveExpense'; value: NewRecord<Expense> }
  | { kind: 'removeExpense'; id: string }
  | { kind: 'saveIncome'; value: NewRecord<Income> }
  | { kind: 'removeIncome'; id: string }
  | { kind: 'saveBudget'; value: NewRecord<Budget> }
  | { kind: 'removeBudget'; id: string }
  | { kind: 'saveGoal'; value: NewRecord<Goal> }
  | { kind: 'removeGoal'; id: string }
  | { kind: 'saveEntry'; value: NewRecord<SavingEntry> }
  | { kind: 'removeEntry'; id: string }
  | { kind: 'updateSettings'; value: Partial<Settings> }
  | { kind: 'replaceAll'; value: AppData }
  | { kind: 'importLocalData'; value: AppData };

async function executeCommand(command: Command): Promise<void> {
  const repo = createAppRepository();
  switch (command.kind) {
    case 'saveLoan':
      return repo.saveLoan(command.value);
    case 'removeLoan':
      return repo.removeLoan(command.id);
    case 'savePayment':
      return repo.savePayment(command.value);
    case 'removePayment':
      return repo.removePayment(command.id);
    case 'saveExpense':
      return repo.saveExpense(command.value);
    case 'removeExpense':
      return repo.removeExpense(command.id);
    case 'saveIncome':
      return repo.saveIncome(command.value);
    case 'removeIncome':
      return repo.removeIncome(command.id);
    case 'saveBudget':
      return repo.saveBudget(command.value);
    case 'removeBudget':
      return repo.removeBudget(command.id);
    case 'saveGoal':
      return repo.saveGoal(command.value);
    case 'removeGoal':
      return repo.removeGoal(command.id);
    case 'saveEntry':
      return repo.saveEntry(command.value);
    case 'removeEntry':
      return repo.removeEntry(command.id);
    case 'updateSettings':
      return repo.updateSettings(command.value);
    case 'replaceAll':
      return repo.replaceAll(command.value);
    case 'importLocalData':
      return repo.importLocalData(command.value);
  }
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    setActiveOfflineUser(userId ?? null);
    if (userId) {
      void syncOfflineOutbox().catch((error: unknown) => {
        console.error('Could not read the offline outbox.', error);
      });
    }
    return () => setActiveOfflineUser(null);
  }, [userId]);

  useEffect(() => {
    const refreshAfterSync = () => {
      void queryClient.invalidateQueries({ queryKey: APP_DATA_QUERY_KEY });
    };
    window.addEventListener(OFFLINE_SYNCED_EVENT, refreshAfterSync);
    return () => window.removeEventListener(OFFLINE_SYNCED_EVENT, refreshAfterSync);
  }, [queryClient]);

  const query = useQuery({
    queryKey: APP_DATA_QUERY_KEY,
    queryFn: () => createAppRepository().getAppData(),
  });
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: executeCommand,
    onSuccess: async () => {
      if (navigator.onLine) await queryClient.invalidateQueries({ queryKey: APP_DATA_QUERY_KEY });
    },
  });
  const { mutateAsync } = mutation;
  const run = useCallback((command: Command) => mutateAsync(command), [mutateAsync]);

  const actions = useMemo<Actions>(
    () => ({
      saveLoan: (value) => run({ kind: 'saveLoan', value }),
      removeLoan: (id) => run({ kind: 'removeLoan', id }),
      savePayment: (value) => run({ kind: 'savePayment', value }),
      removePayment: (id) => run({ kind: 'removePayment', id }),
      saveExpense: (value) => run({ kind: 'saveExpense', value }),
      removeExpense: (id) => run({ kind: 'removeExpense', id }),
      saveIncome: (value) => run({ kind: 'saveIncome', value }),
      removeIncome: (id) => run({ kind: 'removeIncome', id }),
      saveBudget: (value) => run({ kind: 'saveBudget', value }),
      removeBudget: (id) => run({ kind: 'removeBudget', id }),
      saveGoal: (value) => run({ kind: 'saveGoal', value }),
      removeGoal: (id) => run({ kind: 'removeGoal', id }),
      saveEntry: (value) => run({ kind: 'saveEntry', value }),
      removeEntry: (id) => run({ kind: 'removeEntry', id }),
      updateSettings: (value) => run({ kind: 'updateSettings', value }),
      replaceAll: (value) => run({ kind: 'replaceAll', value }),
      importLocalData: (value) => run({ kind: 'importLocalData', value }),
      loadSample: async () => {
        const current = queryClient.getQueryData<AppData>(APP_DATA_QUERY_KEY) ?? emptyData();
        await run({ kind: 'replaceAll', value: { ...createSampleData(), settings: current.settings } });
      },
      clearAll: async () => {
        const current = queryClient.getQueryData<AppData>(APP_DATA_QUERY_KEY) ?? emptyData();
        await run({ kind: 'replaceAll', value: { ...emptyData(), settings: current.settings } });
      },
    }),
    [queryClient, run],
  );

  const value = useMemo<Store>(
    () => ({
      data: query.data ?? emptyData(),
      actions,
      isLoading: query.isPending,
      error: query.error,
      retry: query.refetch,
    }),
    [query.data, query.isPending, query.error, query.refetch, actions],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const value = useContext(Ctx);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
