import { useEffect, useRef, type RefObject } from "react";

export const REVEAL_ARM_CLASS = "reveal-observer";
export const REVEAL_VISIBLE_CLASS = "is-visible";
export const REVEAL_SELECTOR = "[data-reveal]";

interface ClassListLike {
  add(name: string): void;
  remove(name: string): void;
  contains(name: string): boolean;
}

export interface RevealElementLike {
  classList: ClassListLike;
}

export interface RevealRootLike {
  classList: ClassListLike;
  querySelectorAll(selector: string): Iterable<RevealElementLike>;
}

interface IntersectionObserverLike {
  observe(target: RevealElementLike): void;
  unobserve(target: RevealElementLike): void;
  disconnect(): void;
}

interface IntersectionObserverConstructorLike {
  new (
    callback: (entries: { target: RevealElementLike; isIntersecting: boolean }[]) => void,
    options?: { rootMargin?: string; threshold?: number },
  ): IntersectionObserverLike;
}

export interface ScrollRevealOptions {
  rootMargin?: string;
  threshold?: number;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Enables reveal styles on a root only when an observer will actually drive them. */
export function armReveal(root: RevealRootLike): void {
  root.classList.add(REVEAL_ARM_CLASS);
}

export function disarmReveal(root: RevealRootLike): void {
  root.classList.remove(REVEAL_ARM_CLASS);
}

/** Marks one element visible; repeated calls are harmless. */
export function showReveal(target: RevealElementLike): boolean {
  if (target.classList.contains(REVEAL_VISIBLE_CLASS)) return false;
  target.classList.add(REVEAL_VISIBLE_CLASS);
  return true;
}

/**
 * Wires IntersectionObserver to every [data-reveal] descendant of a container.
 * Reduced-motion users and browsers without IntersectionObserver never get the
 * hidden pre-reveal state, so content stays immediately readable.
 */
export function connectReveal(
  root: RevealRootLike,
  options: ScrollRevealOptions = {},
): (() => void) | null {
  const Observer: IntersectionObserverConstructorLike | undefined =
    typeof window !== "undefined" ? (window as unknown as { IntersectionObserver?: IntersectionObserverConstructorLike }).IntersectionObserver : undefined;
  if (!Observer || prefersReducedMotion()) return null;

  const targets = Array.from(root.querySelectorAll(REVEAL_SELECTOR));
  if (targets.length === 0) return null;

  armReveal(root);
  const observer = new Observer(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        showReveal(entry.target);
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: options.rootMargin ?? "0px 0px -8% 0px", threshold: options.threshold ?? 0.08 },
  );

  const observeNewTargets = () => {
    for (const target of Array.from(root.querySelectorAll(REVEAL_SELECTOR))) {
      if (!target.classList.contains(REVEAL_VISIBLE_CLASS)) {
        observer.observe(target);
      }
    }
  };

  observeNewTargets();

  const MutationObserverCtor =
    typeof window !== "undefined"
      ? (window as unknown as { MutationObserver?: new (cb: () => void) => { observe: (n: Node, o: { childList: boolean; subtree: boolean }) => void; disconnect: () => void } }).MutationObserver
      : undefined;
  const mutations = MutationObserverCtor
    ? new MutationObserverCtor(() => observeNewTargets())
    : null;
  if (mutations && typeof (root as unknown as Node).nodeType === "number") {
    mutations.observe(root as unknown as Node, { childList: true, subtree: true });
  }

  return () => {
    mutations?.disconnect();
    observer.disconnect();
    disarmReveal(root);
  };
}

/** Attaches the scroll-reveal observer to a workspace section or list container. */
export function useScrollReveal<T extends HTMLElement>(
  options: ScrollRevealOptions = {},
  refreshKey: unknown = "",
): RefObject<T> {
  const ref = useRef<T>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    return connectReveal(node as unknown as RevealRootLike, options) ?? undefined;
  }, [options.rootMargin, options.threshold, refreshKey]);

  return ref;
}
