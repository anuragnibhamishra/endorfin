import { afterEach, describe, expect, it, vi } from 'vitest';
import { transitionThemeAtPoint } from './themeTransition';

function installBrowserMocks({
  reducedMotion = false,
  startViewTransition,
}: {
  reducedMotion?: boolean;
  startViewTransition?: (updateTheme: () => void) => { finished: Promise<void> };
} = {}) {
  const style = {
    setProperty: vi.fn(),
    removeProperty: vi.fn(),
  };
  vi.stubGlobal('document', {
    documentElement: { style },
    startViewTransition,
  });
  vi.stubGlobal('window', {
    innerWidth: 1200,
    innerHeight: 800,
    matchMedia: vi.fn(() => ({ matches: reducedMotion })),
  });
  return style;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('theme circular transition', () => {
  it('uses the clicked coordinates and blocks overlapping transitions', async () => {
    const finishers: (() => void)[] = [];
    const updateTheme = vi.fn();
    const startViewTransition = vi.fn((update: () => void) => {
      update();
      let finish!: () => void;
      const finished = new Promise<void>((resolve) => {
        finish = resolve;
      });
      finishers.push(finish);
      return { finished };
    });
    const style = installBrowserMocks({ startViewTransition });

    expect(transitionThemeAtPoint({ x: 32, y: 48 }, updateTheme)).toBe(true);
    expect(startViewTransition).toHaveBeenCalledOnce();
    expect(style.setProperty).toHaveBeenCalledWith('--theme-transition-x', '32px');
    expect(style.setProperty).toHaveBeenCalledWith('--theme-transition-y', '48px');
    expect(style.setProperty).toHaveBeenCalledWith('--theme-transition-radius', expect.any(String));
    expect(updateTheme).toHaveBeenCalledOnce();

    const ignoredUpdate = vi.fn();
    expect(transitionThemeAtPoint({ x: 200, y: 200 }, ignoredUpdate)).toBe(false);
    expect(ignoredUpdate).not.toHaveBeenCalled();

    finishers[0]();
    await Promise.resolve();
    expect(style.removeProperty).toHaveBeenCalledWith('--theme-transition-x');
    expect(transitionThemeAtPoint({ x: 200, y: 200 }, ignoredUpdate)).toBe(true);
    finishers[1]();
    await Promise.resolve();
  });

  it('switches immediately when reduced motion is preferred', () => {
    const startViewTransition = vi.fn(() => ({ finished: Promise.resolve() }));
    installBrowserMocks({ reducedMotion: true, startViewTransition });
    const updateTheme = vi.fn();

    expect(transitionThemeAtPoint({ x: 20, y: 20 }, updateTheme)).toBe(true);
    expect(updateTheme).toHaveBeenCalledOnce();
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it('switches immediately when the View Transitions API is unavailable', () => {
    installBrowserMocks();
    const updateTheme = vi.fn();

    expect(transitionThemeAtPoint({ x: 20, y: 20 }, updateTheme)).toBe(true);
    expect(updateTheme).toHaveBeenCalledOnce();
  });
});
