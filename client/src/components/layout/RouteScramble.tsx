import type { ReactNode } from 'react';

export function RouteScramble({ navigationKey, children }: { navigationKey: number; children: ReactNode }) {
  return (
    <div key={navigationKey} className={navigationKey === 0 ? undefined : 'page-scramble-enter'}>
      {children}
    </div>
  );
}
