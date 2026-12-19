import { z } from 'zod';
import {
  apiAppDataSchema,
  apiErrorSchema,
  appDataSchema,
  createImportRequestSchema,
  budgetRecordSchema,
  expenseRecordSchema,
  incomeRecordSchema,
  loanRecordSchema,
  positivePaiseStringSchema,
  repaymentRecordSchema,
  savingsEntryRecordSchema,
  savingsGoalRecordSchema,
  userPreferencesSchema,
  type ImportRow,
} from '@endorfin/shared';
import { loginFormSchema, registerFormSchema } from './schemas';
import {
  enqueuePendingExpense,
  getActiveOfflineUser,
  readPendingExpenses,
  removePendingExpense,
  OFFLINE_SYNCED_EVENT,
} from './lib/offline';
import type { AppData, Budget, Expense, Goal, Income, Loan, Payment, SavingEntry, Settings } from './types';

export interface TransactionRepo {
  listExpenses(): Promise<Expense[]>;
  listIncomes(): Promise<Income[]>;
  saveExpense(expense: NewRecord<Expense>): Promise<void>;
  removeExpense(id: string): Promise<void>;
  saveIncome(income: NewRecord<Income>): Promise<void>;
  removeIncome(id: string): Promise<void>;
}

export interface LoanRepo {
  listLoans(): Promise<Loan[]>;
  listPayments(): Promise<Payment[]>;
  saveLoan(loan: NewRecord<Loan>): Promise<void>;
  removeLoan(id: string): Promise<void>;
  savePayment(payment: NewRecord<Payment>): Promise<void>;
  removePayment(id: string): Promise<void>;
}

export interface BudgetRepo {
  listBudgets(): Promise<Budget[]>;
  saveBudget(budget: NewRecord<Budget>): Promise<void>;
  removeBudget(id: string): Promise<void>;
}

export interface SavingsRepo {
  listGoals(): Promise<Goal[]>;
  listEntries(): Promise<SavingEntry[]>;
  saveGoal(goal: NewRecord<Goal>): Promise<void>;
  removeGoal(id: string): Promise<void>;
  saveEntry(entry: NewRecord<SavingEntry>): Promise<void>;
  removeEntry(id: string): Promise<void>;
}

export interface SettingsRepo {
  updateSettings(settings: Partial<Settings>): Promise<void>;
}

export interface AppDataRepo {
  getAppData(): Promise<AppData>;
  replaceAll(data: AppData): Promise<void>;
  importLocalData(data: AppData): Promise<void>;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  theme: Settings['theme'];
}

export interface AuthRepo {
  currentUser(): Promise<AuthUser | null>;
  login(input: LoginInput): Promise<AuthUser>;
  register(input: RegisterInput): Promise<AuthUser>;
  tryDemo(): Promise<AuthUser>;
  logout(): Promise<void>;
}

export interface UiPreferencesRepo {
  getSidebarCollapsed(): boolean;
  setSidebarCollapsed(collapsed: boolean): void;
}

export interface ReminderSettings {
  timeZone: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  leadDays: number[];
  emailConfigured: boolean;
}

export interface ReminderNotification {
  id: string;
  type: 'principal' | 'interest';
  dueDate: string;
  leadDays: number;
  amountPaise: string;
  person: string;
  direction: 'lent' | 'borrowed';
  readAt: string | null;
}

export interface ReminderList {
  items: ReminderNotification[];
  unreadCount: number;
}

export type NewRecord<T extends { id: string }> = Omit<T, 'id'> & { id?: string };
export type LoginInput = z.infer<typeof loginFormSchema>;
export type RegisterInput = z.infer<typeof registerFormSchema>;

export const AUTH_EXPIRED_EVENT = 'endorfin:auth-expired';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const API_BASE = '/api/v1';
let refreshRequest: Promise<boolean> | undefined;
const authResponseSchema = z.object({
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email(),
    displayName: z.string(),
    theme: z.enum(['dark', 'light']),
  }),
});
const reminderSettingsResponseSchema = z.object({
  timeZone: z.string(),
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
  leadDays: z.array(z.number().int()),
  emailConfigured: z.boolean(),
});
const reminderSettingsPatchSchema = z
  .object({
    timeZone: z.string().trim().min(1).max(100).optional(),
    inAppEnabled: z.boolean().optional(),
    emailEnabled: z.boolean().optional(),
    leadDays: z.array(z.number().int().min(0).max(365)).max(8).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);
const reminderListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid(),
      type: z.enum(['principal', 'interest']),
      dueDate: z.string(),
      leadDays: z.number().int(),
      amountPaise: z.string(),
      person: z.string(),
      direction: z.enum(['lent', 'borrowed']),
      readAt: z.string().nullable(),
    }),
  ),
  unreadCount: z.number().int().nonnegative(),
});
const importResultSchema = z.object({
  importId: z.string().uuid(),
  rowCount: z.number().int().nonnegative(),
  insertedCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  totalIncomePaise: z.string(),
  totalExpensePaise: z.string(),
  dateFrom: z.string(),
  dateTo: z.string(),
  createdAt: z.string(),
  undoneAt: z.string().nullable(),
});
const importExistingSchema = z.object({
  fingerprints: z.array(z.string()),
  transactions: z.array(
    z.object({
      date: z.string(),
      amountPaise: z.string(),
      type: z.enum(['income', 'expense']),
    }),
  ),
});
const importHistorySchema = z.object({ items: z.array(importResultSchema) });
const importUndoSchema = z.object({
  importId: z.string().uuid(),
  deletedCount: z.number().int().nonnegative(),
  undoneAt: z.string(),
});

export type ImportResult = z.infer<typeof importResultSchema>;
export type ExistingImportTransactions = z.infer<typeof importExistingSchema>;

function canRefresh(path: string) {
  return !['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'].includes(path);
}

async function refreshSession(): Promise<boolean> {
  if (!refreshRequest) {
    refreshRequest = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((response) => response.ok)
      .finally(() => {
        refreshRequest = undefined;
      });
  }
  return refreshRequest;
}

async function fetchApi(path: string, init: RequestInit = {}): Promise<Response> {
  const options: RequestInit = {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  };
  let response = await fetch(`${API_BASE}${path}`, options);
  if (response.status === 401 && canRefresh(path)) {
    if (await refreshSession()) response = await fetch(`${API_BASE}${path}`, options);
    if (response.status === 401) window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }
  return response;
}

let outboxSync: Promise<void> | undefined;

async function syncPendingExpenses(): Promise<void> {
  const userId = getActiveOfflineUser();
  if (!userId || !navigator.onLine || outboxSync) return outboxSync;

  outboxSync = (async () => {
    let synced = false;
    for (const expense of readPendingExpenses(userId)) {
      try {
        const response = await fetchApi('/expenses', {
          method: 'POST',
          body: JSON.stringify(expense.body),
          headers: { 'Idempotency-Key': expense.id },
        });
        if (!response.ok) await throwApiError(response);
        removePendingExpense(userId, expense.id);
        synced = true;
      } catch (error) {
        console.error('Could not sync an offline expense; it remains queued.', error);
        break;
      }
    }
    if (synced) window.dispatchEvent(new Event(OFFLINE_SYNCED_EVENT));
  })().finally(() => {
    outboxSync = undefined;
  });
  return outboxSync;
}

export function syncOfflineOutbox(): Promise<void> {
  return syncPendingExpenses();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void syncPendingExpenses().catch((error: unknown) => {
      console.error('Could not read the offline outbox.', error);
    });
  });
}

async function responseJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'The server returned invalid JSON.');
  }
}

async function throwApiError(response: Response): Promise<never> {
  const body = await responseJson(response);
  const parsed = apiErrorSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(response.status, 'REQUEST_FAILED', `The request failed (${response.status}).`);
  }
  throw new ApiError(response.status, parsed.data.error.code, parsed.data.error.message);
}

async function getJson<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetchApi(path, init);
  if (!response.ok) return throwApiError(response);
  return schema.parse(await responseJson(response));
}

export class ApiAuthRepository implements AuthRepo {
  async currentUser(): Promise<AuthUser | null> {
    try {
      return (await getJson('/auth/me', authResponseSchema)).user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  }

  async login(input: LoginInput): Promise<AuthUser> {
    const body = loginFormSchema.parse(input);
    return (await getJson('/auth/login', authResponseSchema, { method: 'POST', body: JSON.stringify(body) })).user;
  }

  async register(input: RegisterInput): Promise<AuthUser> {
    const body = registerFormSchema.parse(input);
    return (await getJson('/auth/register', authResponseSchema, { method: 'POST', body: JSON.stringify(body) })).user;
  }

  async tryDemo(): Promise<AuthUser> {
    return (await getJson('/auth/demo', authResponseSchema, { method: 'POST' })).user;
  }

  logout(): Promise<void> {
    return send('/auth/logout', 'POST');
  }
}

export class ApiReminderRepository {
  getSettings(): Promise<ReminderSettings> {
    return getJson('/reminder-settings', reminderSettingsResponseSchema);
  }

  updateSettings(settings: Partial<Omit<ReminderSettings, 'emailConfigured'>>): Promise<ReminderSettings> {
    const body = reminderSettingsPatchSchema.parse(settings);
    return getJson('/reminder-settings', reminderSettingsResponseSchema, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  list(): Promise<ReminderList> {
    return getJson('/reminders', reminderListSchema);
  }

  markRead(id: string): Promise<void> {
    return send(`/reminders/${encodeURIComponent(id)}/read`, 'PATCH');
  }

  async markAllRead(): Promise<number> {
    const result = await getJson('/reminders/read-all', z.object({ updated: z.number().int().nonnegative() }), {
      method: 'POST',
    });
    return result.updated;
  }
}

export class ApiImportRepository {
  async existing(from: string, to: string): Promise<ExistingImportTransactions> {
    const query = new URLSearchParams({ from, to });
    return getJson(`/imports/existing?${query}`, importExistingSchema);
  }

  create(importId: string, rows: ImportRow[]): Promise<ImportResult> {
    if (!browserIsOnline()) {
      throw new ApiError(0, 'IMPORT_OFFLINE', 'Reconnect to import transactions. No rows were queued.');
    }
    const body = createImportRequestSchema.parse({ importId, rows });
    return getJson('/imports', importResultSchema, { method: 'POST', body: JSON.stringify(body) });
  }

  history(): Promise<ImportResult[]> {
    return getJson('/imports', importHistorySchema).then((response) => response.items);
  }

  async undo(importId: string): Promise<void> {
    if (!browserIsOnline()) {
      throw new ApiError(0, 'IMPORT_OFFLINE', 'Reconnect to undo this import.');
    }
    await getJson(`/imports/${encodeURIComponent(importId)}/undo`, importUndoSchema, { method: 'POST' });
  }
}

async function send(path: string, method: string, body?: unknown, headers?: HeadersInit): Promise<void> {
  const response = await fetchApi(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(headers ? { headers } : {}),
  });
  if (!response.ok) await throwApiError(response);
}

function paiseNumber(value: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new RangeError('This amount exceeds the safe range supported by the EndorFin interface.');
  }
  return parsed;
}

function amountString(value: number): string {
  return positivePaiseStringSchema.parse(String(value));
}

function browserIsOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export class ApiRepository implements TransactionRepo, LoanRepo, BudgetRepo, SavingsRepo, SettingsRepo, AppDataRepo {
  async getAppData(): Promise<AppData> {
    const data = await getJson('/app-data', apiAppDataSchema);
    return appDataSchema.parse({
      ...data,
      loans: data.loans.map((loan) => ({ ...loan, principal: paiseNumber(loan.principal) })),
      payments: data.payments.map((payment) => ({ ...payment, amount: paiseNumber(payment.amount) })),
      expenses: data.expenses.map((expense) => ({ ...expense, amount: paiseNumber(expense.amount) })),
      incomes: data.incomes.map((income) => ({ ...income, amount: paiseNumber(income.amount) })),
      budgets: data.budgets.map((budget) => ({ ...budget, limit: paiseNumber(budget.limit) })),
      goals: data.goals.map((goal) => ({ ...goal, target: paiseNumber(goal.target) })),
      savingEntries: data.savingEntries.map((entry) => ({ ...entry, amount: paiseNumber(entry.amount) })),
    });
  }

  async listExpenses(): Promise<Expense[]> {
    return (await this.getAppData()).expenses;
  }

  async listIncomes(): Promise<Income[]> {
    return (await this.getAppData()).incomes;
  }

  async listLoans(): Promise<Loan[]> {
    return (await this.getAppData()).loans;
  }

  async listPayments(): Promise<Payment[]> {
    return (await this.getAppData()).payments;
  }

  async listBudgets(): Promise<Budget[]> {
    return (await this.getAppData()).budgets;
  }

  async listGoals(): Promise<Goal[]> {
    return (await this.getAppData()).goals;
  }

  async listEntries(): Promise<SavingEntry[]> {
    return (await this.getAppData()).savingEntries;
  }

  async saveExpense(expense: NewRecord<Expense>): Promise<void> {
    const body = expenseRecordSchema.parse({
      date: expense.date,
      amountPaise: amountString(expense.amount),
      category: expense.category,
      method: expense.method,
      description: expense.description,
    });
    if (expense.id) {
      await send(`/expenses/${encodeURIComponent(expense.id)}`, 'PUT', body);
      return;
    }
    const id = crypto.randomUUID();
    if (browserIsOnline()) {
      try {
        await send('/expenses', 'POST', body, { 'Idempotency-Key': id });
        return;
      } catch (error) {
        if (!(error instanceof TypeError) || browserIsOnline()) throw error;
      }
    }
    const userId = getActiveOfflineUser();
    if (!userId) throw new Error('Sign in before saving an expense offline.');
    enqueuePendingExpense(userId, { id, body });
  }

  removeExpense(id: string): Promise<void> {
    return send(`/expenses/${encodeURIComponent(id)}`, 'DELETE');
  }

  async saveIncome(income: NewRecord<Income>): Promise<void> {
    const body = incomeRecordSchema.parse({
      date: income.date,
      amountPaise: amountString(income.amount),
      source: income.source,
      note: income.note,
    });
    await send(income.id ? `/incomes/${encodeURIComponent(income.id)}` : '/incomes', income.id ? 'PUT' : 'POST', body);
  }

  removeIncome(id: string): Promise<void> {
    return send(`/incomes/${encodeURIComponent(id)}`, 'DELETE');
  }

  async saveLoan(loan: NewRecord<Loan>): Promise<void> {
    const body = loanRecordSchema.parse({
      direction: loan.direction,
      person: loan.person,
      principalPaise: amountString(loan.principal),
      startDate: loan.startDate,
      interestType: loan.interestType,
      rate: loan.rate,
      ratePeriod: loan.ratePeriod,
      dueDate: loan.dueDate,
      notes: loan.notes,
    });
    await send(loan.id ? `/loans/${encodeURIComponent(loan.id)}` : '/loans', loan.id ? 'PATCH' : 'POST', body);
  }

  removeLoan(id: string): Promise<void> {
    return send(`/loans/${encodeURIComponent(id)}`, 'DELETE');
  }

  async savePayment(payment: NewRecord<Payment>): Promise<void> {
    const body = repaymentRecordSchema.parse({
      date: payment.date,
      kind: payment.kind,
      amountPaise: amountString(payment.amount),
      note: payment.note,
    });
    const path = `/loans/${encodeURIComponent(payment.loanId)}/repayments`;
    await send(payment.id ? `${path}/${encodeURIComponent(payment.id)}` : path, payment.id ? 'PATCH' : 'POST', body);
  }

  removePayment(id: string): Promise<void> {
    return send(`/repayments/${encodeURIComponent(id)}`, 'DELETE');
  }

  async saveBudget(budget: NewRecord<Budget>): Promise<void> {
    const body = budgetRecordSchema.parse({ category: budget.category, limitPaise: amountString(budget.limit) });
    await send(
      budget.id ? `/budgets/${encodeURIComponent(budget.id)}` : '/budgets',
      budget.id ? 'PATCH' : 'POST',
      body,
    );
  }

  removeBudget(id: string): Promise<void> {
    return send(`/budgets/${encodeURIComponent(id)}`, 'DELETE');
  }

  async saveGoal(goal: NewRecord<Goal>): Promise<void> {
    const body = savingsGoalRecordSchema.parse({
      name: goal.name,
      targetPaise: amountString(goal.target),
      deadline: goal.deadline,
    });
    await send(
      goal.id ? `/savings/goals/${encodeURIComponent(goal.id)}` : '/savings/goals',
      goal.id ? 'PATCH' : 'POST',
      body,
    );
  }

  removeGoal(id: string): Promise<void> {
    return send(`/savings/goals/${encodeURIComponent(id)}`, 'DELETE');
  }

  async saveEntry(entry: NewRecord<SavingEntry>): Promise<void> {
    const body = savingsEntryRecordSchema.parse({
      date: entry.date,
      amountPaise: amountString(entry.amount),
      type: entry.type,
      note: entry.note,
    });
    const path = `/savings/goals/${encodeURIComponent(entry.goalId)}/entries`;
    await send(entry.id ? `/savings/entries/${encodeURIComponent(entry.id)}` : path, entry.id ? 'PATCH' : 'POST', body);
  }

  removeEntry(id: string): Promise<void> {
    return send(`/savings/entries/${encodeURIComponent(id)}`, 'DELETE');
  }

  async updateSettings(settings: Partial<Settings>): Promise<void> {
    const body = userPreferencesSchema.parse({
      ...(settings.name === undefined ? {} : { displayName: settings.name }),
      ...(settings.theme === undefined ? {} : { theme: settings.theme }),
    });
    await send('/me', 'PATCH', body);
  }

  async replaceAll(data: AppData): Promise<void> {
    await send('/app-data', 'PUT', appDataSchema.parse(data));
  }

  async importLocalData(data: AppData): Promise<void> {
    await send('/import/local-data', 'POST', { version: 2, data: appDataSchema.parse(data) });
  }
}

export class LocalStorageUiPreferencesRepo implements UiPreferencesRepo {
  constructor(private readonly storage: Storage) {}

  getSidebarCollapsed(): boolean {
    try {
      return this.storage.getItem('endorfin:sidebar') === 'collapsed';
    } catch {
      return false;
    }
  }

  setSidebarCollapsed(collapsed: boolean): void {
    try {
      this.storage.setItem('endorfin:sidebar', collapsed ? 'collapsed' : 'expanded');
    } catch {
      // UI preference storage is optional.
    }
  }
}

export function createAppRepository(): ApiRepository {
  return new ApiRepository();
}

export function createAuthRepository(): ApiAuthRepository {
  return new ApiAuthRepository();
}

export function createReminderRepository(): ApiReminderRepository {
  return new ApiReminderRepository();
}

export const uiPreferencesRepository: UiPreferencesRepo = {
  getSidebarCollapsed() {
    try {
      return new LocalStorageUiPreferencesRepo(window.localStorage).getSidebarCollapsed();
    } catch {
      return false;
    }
  },
  setSidebarCollapsed(collapsed) {
    try {
      new LocalStorageUiPreferencesRepo(window.localStorage).setSidebarCollapsed(collapsed);
    } catch {
      // UI preference storage is optional.
    }
  },
};
