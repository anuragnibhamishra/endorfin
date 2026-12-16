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
    expect(routeFromPath('/privacy-policy')).toBe('privacy-policy');
    expect(routeFromPath('/terms-of-service')).toBe('terms-of-service');
    expect(routeFromPath('/statement/abc123')).toBe('statement');
  });

  it('maps the root to dashboard and unsupported paths to not found', () => {
    expect(routeFromPath('/')).toBe('dashboard');
    expect(routeFromPath('/budgets/')).toBe('budgets');
    expect(routeFromPath('/unknown')).toBe('not-found');
    expect(routeFromPath('/unknown/deep-link')).toBe('not-found');
    expect(routeFromPath('/budgets/other')).toBe('not-found');
  });
});
