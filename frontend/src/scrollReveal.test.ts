import { describe, expect, it, vi } from "vitest";
import {
  REVEAL_ARM_CLASS,
  REVEAL_SELECTOR,
  REVEAL_VISIBLE_CLASS,
  armReveal,
  connectReveal,
  disarmReveal,
  prefersReducedMotion,
  showReveal,
  type RevealElementLike,
  type RevealRootLike,
} from "./scrollReveal";

function fakeClassList(initial: string[] = []) {
  const names = new Set(initial);
  return {
    add: (name: string) => names.add(name),
    remove: (name: string) => names.delete(name),
    contains: (name: string) => names.has(name),
    has: (name: string) => names.has(name),
  };
}

function fakeElement(initial: string[] = []) {
  const classList = fakeClassList(initial);
  return { classList } satisfies RevealElementLike;
}

function fakeRoot(targets: RevealElementLike[]) {
  const classList = fakeClassList();
  return {
    classList,
    querySelectorAll: vi.fn((selector: string) =>
      selector === REVEAL_SELECTOR ? targets : [],
    ),
  } satisfies RevealRootLike & { querySelectorAll: ReturnType<typeof vi.fn> };
}

describe("scroll reveal", () => {
  it("arms and disarms the observer class", () => {
    const root = fakeRoot([]);
    armReveal(root);
    expect(root.classList.contains(REVEAL_ARM_CLASS)).toBe(true);
    disarmReveal(root);
    expect(root.classList.contains(REVEAL_ARM_CLASS)).toBe(false);
  });

  it("marks a target visible only once", () => {
    const target = fakeElement();
    expect(showReveal(target)).toBe(true);
    expect(target.classList.contains(REVEAL_VISIBLE_CLASS)).toBe(true);
    expect(showReveal(target)).toBe(false);
  });

  it("reveals intersecting targets and stops observing them", () => {
    const first = fakeElement();
    const second = fakeElement();
    const root = fakeRoot([first, second]);
    let callback: (entries: { target: RevealElementLike; isIntersecting: boolean }[]) => void =
      () => {};
    const observe = vi.fn();
    const unobserve = vi.fn();
    const disconnect = vi.fn();

    vi.stubGlobal("window", {
      IntersectionObserver: class {
        constructor(
          cb: (entries: { target: RevealElementLike; isIntersecting: boolean }[]) => void,
        ) {
          callback = cb;
        }
        observe = observe;
        unobserve = unobserve;
        disconnect = disconnect;
      },
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal("IntersectionObserver", window.IntersectionObserver);

    const cleanup = connectReveal(root);
    expect(cleanup).toBeTypeOf("function");
    expect(root.classList.contains(REVEAL_ARM_CLASS)).toBe(true);
    expect(root.querySelectorAll).toHaveBeenCalledWith(REVEAL_SELECTOR);
    expect(observe).toHaveBeenCalledTimes(2);

    callback([
      { target: first, isIntersecting: true },
      { target: second, isIntersecting: false },
    ]);
    expect(first.classList.contains(REVEAL_VISIBLE_CLASS)).toBe(true);
    expect(second.classList.contains(REVEAL_VISIBLE_CLASS)).toBe(false);
    expect(unobserve).toHaveBeenCalledWith(first);

    cleanup?.();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(root.classList.contains(REVEAL_ARM_CLASS)).toBe(false);
    vi.unstubAllGlobals();
  });

  it("skips arming when reduced motion is requested", () => {
    vi.stubGlobal("window", {
      IntersectionObserver: class {},
      matchMedia: () => ({ matches: true }),
    });
    expect(prefersReducedMotion()).toBe(true);
    const root = fakeRoot([fakeElement()]);
    expect(connectReveal(root)).toBeNull();
    expect(root.classList.contains(REVEAL_ARM_CLASS)).toBe(false);
    vi.unstubAllGlobals();
  });

  it("skips arming when IntersectionObserver is unavailable", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const root = fakeRoot([fakeElement()]);
    expect(connectReveal(root)).toBeNull();
    expect(root.classList.contains(REVEAL_ARM_CLASS)).toBe(false);
    vi.unstubAllGlobals();
  });
});
