import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

const SCRAMBLE_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*+-=?';
const TEXT_GROUP_SELECTOR =
  'h1,h2,h3,h4,h5,h6,p,li,a,button,label,td,th,dt,dd,legend,summary,figcaption,[role="button"],[role="link"],[role="tab"],[role="heading"]';

type ScrambleTextNode = {
  node: Text;
  characters: string[];
};

type ScrambleGroup = {
  nodes: ScrambleTextNode[];
  characterCount: number;
  delay: number;
};

function collectScrambleGroups(root: HTMLElement): ScrambleGroup[] {
  const groupedNodes = new Map<Element, ScrambleTextNode[]>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement;
    const characters = Array.from(node.data);
    const excludedAncestor = parent?.closest('script,style,noscript,template,[hidden],[aria-hidden="true"]');
    if (
      !parent ||
      !characters.some((character) => !/\s/u.test(character)) ||
      (excludedAncestor && root.contains(excludedAncestor))
    ) {
      continue;
    }

    const groupElement = parent.closest(TEXT_GROUP_SELECTOR) ?? parent;
    const nodes = groupedNodes.get(groupElement) ?? [];
    nodes.push({ node, characters });
    groupedNodes.set(groupElement, nodes);
  }

  return Array.from(groupedNodes.values(), (nodes, index) => ({
    nodes,
    characterCount: nodes.reduce(
      (count, textNode) => count + textNode.characters.filter((character) => !/\s/u.test(character)).length,
      0,
    ),
    delay: Math.min(index * 10, 180),
  })).filter((group) => group.characterCount > 0);
}

function scrambledCharacter(groupIndex: number, characterIndex: number, tick: number): string {
  let value =
    Math.imul(groupIndex + 1, 0x45d9f3b) ^ Math.imul(characterIndex + 1, 0x119de1f3) ^ Math.imul(tick + 1, 0x3449);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return SCRAMBLE_CHARACTERS[(value >>> 0) % SCRAMBLE_CHARACTERS.length];
}

function renderScrambledFrame(groups: ScrambleGroup[], startTime: number, now: number): void {
  const elapsed = Math.max(0, now - startTime);
  const tick = Math.floor(elapsed / 48);

  groups.forEach((group, groupIndex) => {
    const progress = Math.max(0, Math.min(1, (elapsed - group.delay) / 620));
    const resolvedCount = Math.floor(group.characterCount * progress);
    let characterIndex = 0;

    for (const textNode of group.nodes) {
      textNode.node.data = textNode.characters
        .map((character) => {
          if (/\s/u.test(character)) return character;
          const output =
            characterIndex < resolvedCount ? character : scrambledCharacter(groupIndex, characterIndex, tick);
          characterIndex += 1;
          return output;
        })
        .join('');
    }
  });
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function RouteScramble({ navigationKey, children }: { navigationKey: number; children: ReactNode }) {
  const sourceRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [activeNavigationKey, setActiveNavigationKey] = useState<number | null>(null);
  const isScrambling = activeNavigationKey === navigationKey;

  useLayoutEffect(() => {
    if (!isScrambling) overlayRef.current?.replaceChildren();
  }, [isScrambling]);

  useLayoutEffect(() => {
    const source = sourceRef.current;
    const overlay = overlayRef.current;
    if (navigationKey === 0 || prefersReducedMotion() || !source || !overlay) return;
    const contentSource = source;
    const transitionOverlay = overlay;

    let frameId: number | undefined;
    let stopped = false;
    let finished = false;
    let groups: ScrambleGroup[] = [];

    function runScramble() {
      if (stopped || finished) return;
      if (frameId !== undefined) cancelAnimationFrame(frameId);

      const clone = contentSource.cloneNode(true) as HTMLDivElement;
      clone.classList.remove('route-scramble-content-hidden');
      clone.classList.add('route-scramble-snapshot');
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
      clone.querySelectorAll('input,textarea,select,[contenteditable="true"],canvas').forEach((element) => {
        (element as HTMLElement).style.visibility = 'hidden';
      });

      transitionOverlay.replaceChildren(clone);
      groups = collectScrambleGroups(clone);
      if (groups.length === 0) {
        setActiveNavigationKey(null);
        observer.disconnect();
        return;
      }

      setActiveNavigationKey(navigationKey);
      const startTime = performance.now();
      const duration = 620 + Math.min((groups.length - 1) * 10, 180);
      renderScrambledFrame(groups, startTime, startTime);

      const animate = (now: number) => {
        if (stopped) return;
        renderScrambledFrame(groups, startTime, now);
        if (now - startTime >= duration) {
          finished = true;
          observer.disconnect();
          setActiveNavigationKey(null);
          return;
        }
        frameId = requestAnimationFrame(animate);
      };

      frameId = requestAnimationFrame(animate);
    }

    const observer = new MutationObserver(runScramble);
    runScramble();
    observer.observe(contentSource, { childList: true, characterData: true, subtree: true });

    return () => {
      stopped = true;
      if (frameId !== undefined) cancelAnimationFrame(frameId);
      observer.disconnect();
      transitionOverlay.replaceChildren();
    };
  }, [navigationKey]);

  const scrambleEnabled = navigationKey > 0 && !prefersReducedMotion();
  return (
    <div className="route-scramble-container">
      <div
        ref={sourceRef}
        className={`route-scramble-content${scrambleEnabled && isScrambling ? ' route-scramble-content-hidden' : ''}`}
      >
        {children}
      </div>
      <div
        ref={overlayRef}
        aria-hidden="true"
        className={`route-scramble-overlay${scrambleEnabled && isScrambling ? ' route-scramble-overlay-active' : ''}`}
      />
    </div>
  );
}
