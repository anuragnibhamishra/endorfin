import { startTransition, useEffect, useState } from 'react';
import { NAV } from '../components/layout/nav';
import type { Route } from '../components/layout/nav';

export type AppPath = Route | 'transactions/import' | 'login' | 'register' | 'privacy-policy' | 'terms-of-service';
export type AppRoute = AppPath | 'transactions-import' | 'statement' | 'not-found';

export interface BrowserLocation {
  route: AppRoute;
  pathname: string;
  navigationKey: number;
}

let navigationGuard: (() => boolean) | null = null;
let ignoreRestoredPopState = false;

export function registerNavigationGuard(guard: () => boolean): () => void {
  navigationGuard = guard;
  return () => {
    if (navigationGuard === guard) navigationGuard = null;
  };
}

export function routeFromPath(pathname: string): AppRoute {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '/') return 'dashboard';
  if (path === '/transactions/import') return 'transactions-import';
  if (/^\/statement\/[^/]+$/.test(path)) return 'statement';
  const route = path.slice(1);
  if (route === 'login' || route === 'register' || route === 'privacy-policy' || route === 'terms-of-service') {
    return route;
  }
  return /^\/[a-z-]+$/.test(path) ? (NAV.find((item) => item.route === route)?.route ?? 'not-found') : 'not-found';
}

function navigateToPath(path: string, replace = false): void {
  const destination = new URL(path, window.location.href);
  if (window.location.pathname === destination.pathname) return;
  if (navigationGuard && !navigationGuard()) return;
  startTransition(() => {
    const url = `${destination.pathname}${destination.search}${destination.hash}`;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

export function navigateTo(route: AppPath, replace = false): void {
  navigateToPath(`/${route}`, replace);
}

export function useBrowserLocation(): BrowserLocation {
  const [location, setLocation] = useState<BrowserLocation>(() => {
    const pathname = window.location.pathname === '/' ? '/dashboard' : window.location.pathname;
    return { route: routeFromPath(pathname), pathname, navigationKey: 0 };
  });

  useEffect(() => {
    if (window.location.pathname === '/') {
      window.history.replaceState(null, '', '/dashboard');
    }

    const onChange = (event: PopStateEvent) => {
      if (ignoreRestoredPopState) {
        ignoreRestoredPopState = false;
        return;
      }
      if (event.isTrusted && navigationGuard && !navigationGuard()) {
        ignoreRestoredPopState = true;
        window.history.forward();
        return;
      }
      const pathname = window.location.pathname;
      startTransition(() =>
        setLocation((current) => ({
          route: routeFromPath(pathname),
          pathname,
          navigationKey: current.navigationKey + Number(current.pathname !== pathname),
        })),
      );
      window.scrollTo(0, 0);
    };
    const onDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      const anchor = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
      if (
        !anchor ||
        anchor.hasAttribute('download') ||
        (anchor.target && anchor.target !== '_self') ||
        anchor.relList.contains('external')
      ) {
        return;
      }

      const destination = new URL(anchor.href, window.location.href);
      if (
        destination.origin !== window.location.origin ||
        destination.pathname === window.location.pathname ||
        destination.pathname.startsWith('/api/')
      ) {
        return;
      }

      event.preventDefault();
      navigateToPath(`${destination.pathname}${destination.search}${destination.hash}`);
    };

    window.addEventListener('popstate', onChange);
    document.addEventListener('click', onDocumentClick);
    return () => {
      window.removeEventListener('popstate', onChange);
      document.removeEventListener('click', onDocumentClick);
    };
  }, []);

  return location;
}

export function useBrowserRoute(): AppRoute {
  return useBrowserLocation().route;
}
