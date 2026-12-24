import { useEffect, useState } from "react";
import { prefersReducedMotion } from "./scrollReveal";
import { formatTileValue } from "./tileData";

export const DEFAULT_COUNT_DURATION = 520;

/** Ease-out-expo interpolation shared by the number tween and its tests. */
export function tweenValue(from: number, to: number, progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  const eased = clamped === 1 ? 1 : 1 - Math.pow(2, -10 * clamped);
  return from + (to - from) * eased;
}

interface AnimatedNumberProps {
  value: number;
  format?: (value: number) => string;
  duration?: number;
}

/** Counts numeric tile values into place without announcing intermediate frames. */
export default function AnimatedNumber({
  value,
  format = formatTileValue,
  duration = DEFAULT_COUNT_DURATION,
}: AnimatedNumberProps) {
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const reduced =
      prefersReducedMotion() ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function";
    if (reduced || duration <= 0 || !Number.isFinite(value)) {
      setShown(value);
      return;
    }

    const from = shown;
    const start = performance.now();
    let frame = 0;

    const step = (now: number) => {
      const progress = duration > 0 ? (now - start) / duration : 1;
      if (progress >= 1) {
        setShown(value);
        return;
      }
      setShown(tweenValue(from, value, progress));
      frame = window.requestAnimationFrame(step);
    };

    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
    // The animation starts from whatever value was on screen when `value` changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  return <span aria-hidden="true">{format(shown)}</span>;
}
