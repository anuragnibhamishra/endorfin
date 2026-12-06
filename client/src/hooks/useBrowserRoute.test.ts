import { describe, expect, it } from 'vitest';
import { routeFromPath } from './useBrowserRoute';

describe('pathname routing', () => {
  it('resolves every supported application route', () => {
    expect(routeFromPath('/dashboard')).toBe('dashboard');
    expect(routeFromPath('/lent')).toBe('lent');
    expect(routeFromPath('/borrowed')).toBe('borrowed');
    expect(routeFromPath('/expenses')).toBe('expenses');
    expect(routeFromPath('/budgets')).toBe('budgets');
    expect(routeFromPath('/savings')).toBe('savings');
    expect(routeFromPath('/transactions')).toBe('transactions');
    expect(routeFromPath('/settings')).toBe('settings');
    expect(routeFromPath('/login')).toBe('login');
    expect(routeFromPath('/register')).toBe('register');
  });

  it('maps the root to dashboard and unsupported paths to not found', () => {
    expect(routeFromPath('/')).toBe('dashboard');
    expect(routeFromPath('/budgets/')).toBe('budgets');
    expect(routeFromPath('/unknown')).toBe('not-found');
    expect(routeFromPath('/budgets/other')).toBe('not-found');
  });
});
