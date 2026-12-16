type ThemeTransitionOrigin = {
  x: number;
  y: number;
};

type ViewTransition = {
  finished: Promise<void>;
};

type DocumentWithViewTransition = Document & {
  startViewTransition?: (update: () => void) => ViewTransition;
};

let transitionActive = false;

export function transitionThemeAtPoint(origin: ThemeTransitionOrigin, updateTheme: () => void): boolean {
  if (transitionActive) return false;

  const viewTransitionDocument = document as DocumentWithViewTransition;
  const startViewTransition = viewTransitionDocument.startViewTransition;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  if (reducedMotion || typeof startViewTransition !== 'function') {
    updateTheme();
    return true;
  }

  const root = document.documentElement;
  const radius =
    Math.ceil(
      Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)),
    ) + 1;
  root.style.setProperty('--theme-transition-x', `${origin.x}px`);
  root.style.setProperty('--theme-transition-y', `${origin.y}px`);
  root.style.setProperty('--theme-transition-radius', `${radius}px`);
  transitionActive = true;

  let updateInvoked = false;
  const applyTheme = () => {
    if (updateInvoked) return;
    updateInvoked = true;
    updateTheme();
  };
  const finishTransition = () => {
    root.style.removeProperty('--theme-transition-x');
    root.style.removeProperty('--theme-transition-y');
    root.style.removeProperty('--theme-transition-radius');
    transitionActive = false;
  };

  try {
    const transition = startViewTransition.call(viewTransitionDocument, applyTheme);
    void transition.finished.then(finishTransition, finishTransition);
  } catch (error) {
    finishTransition();
    console.error('Could not start the theme transition; applying the theme without animation.', error);
    applyTheme();
  }

  return true;
}
