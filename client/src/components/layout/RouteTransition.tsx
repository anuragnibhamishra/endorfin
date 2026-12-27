import { useEffect, useRef, useState, type ReactNode } from 'react';

type RouteTransitionProps = {
  navigationKey: number;
  isPending: boolean;
  children: ReactNode;
};

export function RouteTransition({ navigationKey, isPending, children }: RouteTransitionProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const previousNavigationKey = useRef(navigationKey);
  const [rulePhase, setRulePhase] = useState<'hidden' | 'holding' | 'complete'>('hidden');

  useEffect(() => {
    if (previousNavigationKey.current !== navigationKey) {
      previousNavigationKey.current = navigationKey;
      const timer = window.setTimeout(() => setRulePhase('hidden'), 0);
      return () => window.clearTimeout(timer);
    }

    if (!isPending || navigationKey === 0) {
      if (rulePhase === 'holding') {
        const timer = window.setTimeout(() => setRulePhase('complete'), 0);
        return () => window.clearTimeout(timer);
      } else if (rulePhase === 'complete') {
        const timer = window.setTimeout(() => setRulePhase('hidden'), 200);
        return () => window.clearTimeout(timer);
      }
      return;
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = window.setTimeout(() => setRulePhase('hidden'), 0);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => setRulePhase('holding'), 120);
    return () => window.clearTimeout(timer);
  }, [isPending, navigationKey, rulePhase]);

  useEffect(() => {
    if (navigationKey === 0) return;
    window.scrollTo(0, 0);

    const frame = window.requestAnimationFrame(() => {
      const heading = wrapperRef.current?.querySelector<HTMLElement>('h1');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }

      const pageName =
        heading?.textContent?.trim() ||
        (document.title.endsWith('· EndorFin') ? document.title.replace(/ · EndorFin$/, '') : document.title);
      document.title = pageName ? `${pageName} · EndorFin` : 'EndorFin';

      const liveRegion = document.getElementById('route-announcement');
      if (liveRegion) liveRegion.textContent = `${pageName || 'Page'} loaded`;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [navigationKey]);

  useEffect(() => {
    if (navigationKey === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const blocks = Array.from(
      wrapper.querySelectorAll<HTMLElement>(
        ':scope > [data-route-block], :scope > article, :scope > section, :scope > header, :scope > div',
      ),
    ).slice(0, 6);
    blocks.forEach((block, index) => block.style.setProperty('--post-index', String(index)));
  }, [navigationKey, children]);

  return (
    <div className="route-transition-root">
      <div
        className={`ledger-rule ledger-rule-${rulePhase}`}
        aria-hidden="true"
        data-navigation-pending={rulePhase === 'holding' ? 'true' : 'false'}
      />
      <div ref={wrapperRef} key={navigationKey} className="route-post-wrapper route-root">
        {children}
      </div>
      <div id="route-announcement" className="sr-only" aria-live="polite" aria-atomic="true" />
    </div>
  );
}
