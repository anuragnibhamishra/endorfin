import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiAuthRepository, ApiRepository } from './repositories';

const emptyApiData = {
  loans: [],
  payments: [],
  expenses: [],
  incomes: [],
  budgets: [],
  goals: [],
  savingEntries: [],
  settings: { theme: 'dark', name: 'Test User' },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('API repository', () => {
  it('validates API data and converts decimal paise strings at the UI boundary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ...emptyApiData,
            expenses: [
              {
                id: 'expense-id',
                date: '2026-04-03',
                amount: '2500',
                category: 'Food',
                method: 'UPI',
                description: 'Groceries',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const data = await new ApiRepository().getAppData();
    expect(data.expenses[0].amount).toBe(2500);
    expect(data.settings.name).toBe('Test User');
  });

  it('posts validated records as paise strings with credentialed requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await new ApiRepository().saveExpense({
      date: '2026-04-03',
      amount: 2500,
      category: 'Food',
      method: 'UPI',
      description: 'Groceries',
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/expenses');
    expect(options.credentials).toBe('include');
    expect(JSON.parse(String(options.body))).toEqual({
      date: '2026-04-03',
      amountPaise: '2500',
      category: 'Food',
      method: 'UPI',
      description: 'Groceries',
    });
  });

  it('refreshes an expired access session once before retrying the current-user query', async () => {
    let currentUserRequests = 0;
    const fetchMock = vi.fn().mockImplementation((input: string) => {
      if (input.endsWith('/auth/refresh')) return Promise.resolve(new Response('{"ok":true}', { status: 200 }));
      currentUserRequests += 1;
      if (currentUserRequests === 1) return Promise.resolve(new Response(null, { status: 401 }));
      return Promise.resolve(
        new Response(
          JSON.stringify({
            user: {
              id: 'f5f93d72-c94a-4b6a-9c75-386287ca9e13',
              email: 'user@example.test',
              displayName: 'Test User',
              theme: 'dark',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = await new ApiAuthRepository().currentUser();
    expect(user?.email).toBe('user@example.test');
    expect(currentUserRequests).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
