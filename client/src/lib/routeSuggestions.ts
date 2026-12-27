export type KnownRoute = {
  label: string;
  path: string;
};

export const KNOWN_ROUTES: KnownRoute[] = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Money Lent', path: '/lent' },
  { label: 'Money Borrowed', path: '/borrowed' },
  { label: 'Expenses', path: '/expenses' },
  { label: 'Budgets', path: '/budgets' },
  { label: 'Savings', path: '/savings' },
  { label: 'Transactions', path: '/transactions' },
  { label: 'Settings', path: '/settings' },
];

export function editDistance(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const next = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      next[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        next[rightIndex - 1] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...next);
  }
  return previous[right.length];
}

export function closestKnownRoutes(attemptedPath: string, limit = 3): KnownRoute[] {
  const attempted = attemptedPath
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();
  if (!attempted) return [];
  return KNOWN_ROUTES.map((route) => {
    const candidate = route.path.slice(1).toLowerCase();
    const distance = editDistance(attempted, candidate);
    const threshold = Math.max(2, Math.floor(candidate.length * 0.45));
    return { route, distance, threshold };
  })
    .filter(({ distance, threshold }) => distance <= threshold)
    .sort((left, right) => left.distance - right.distance)
    .slice(0, limit)
    .map(({ route }) => route);
}
