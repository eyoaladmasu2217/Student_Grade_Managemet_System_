import { useEffect, useState } from "react";

/** Fraction of the document scrolled, clamped to 0..1. */
export function scrollProgress(
  scrollY: number,
  viewportHeight: number,
  documentHeight: number,
): number {
  const scrollable = documentHeight - viewportHeight;
  if (scrollable <= 0 || !Number.isFinite(scrollable)) return 0;
  return Math.min(1, Math.max(0, scrollY / scrollable));
}

/** Tracks reading position for the topbar progress rule. */
export default function useScrollProgress(): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const update = () => {
      setProgress(
        scrollProgress(
          window.scrollY,
          window.innerHeight,
          document.documentElement.scrollHeight,
        ),
      );
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return progress;
}
