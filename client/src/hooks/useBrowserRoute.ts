import { startTransition, useEffect, useState } from 'react';
import { NAV } from '../components/layout/nav';
import type { Route } from '../components/layout/nav';

export type AppPath = Route | 'login' | 'register' | 'privacy-policy' | 'terms-of-service';
export type AppRoute = AppPath | 'statement' | 'not-found';

export function routeFromPath(pathname: string): AppRoute {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '/') return 'dashboard';
  if (/^\/statement\/[^/]+$/.test(path)) return 'statement';
  const route = path.slice(1);
  if (route === 'login' || route === 'register' || route === 'privacy-policy' || route === 'terms-of-service') {
    return route;
  }
  return /^\/[a-z-]+$/.test(path) ? (NAV.find((item) => item.route === route)?.route ?? 'not-found') : 'not-found';
}

export function navigateTo(route: AppPath, replace = false): void {
  const path = `/${route}`;
  if (window.location.pathname === path) return;
  startTransition(() => {
    if (replace) window.history.replaceState(null, '', path);
    else window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

export function useBrowserRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() => routeFromPath(window.location.pathname));

  useEffect(() => {
    if (window.location.pathname === '/') {
      window.history.replaceState(null, '', '/dashboard');
    }

    const onChange = () => {
      startTransition(() => setRoute(routeFromPath(window.location.pathname)));
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
  }, []);

  return route;
}
