import { describe, expect, it } from 'vitest';
import { closestKnownRoutes, editDistance } from './routeSuggestions';

describe('route suggestions', () => {
  it('finds close known routes', () => {
    expect(closestKnownRoutes('/setings').map((route) => route.path)).toContain('/settings');
    expect(closestKnownRoutes('/dashboard')).toEqual([
      { label: 'Dashboard', path: '/dashboard' },
    ]);
  });

  it('does not suggest unrelated routes', () => {
    expect(closestKnownRoutes('/abcdefgh')).toEqual([]);
  });

  it('calculates a basic edit distance', () => {
    expect(editDistance('setings', 'settings')).toBe(1);
  });
});
