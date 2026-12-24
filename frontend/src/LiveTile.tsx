import { CSSProperties, PointerEvent, useCallback, useRef, useState } from "react";
import AnimatedNumber from "./AnimatedNumber";
import { TileTone, toneForPosition } from "./tileData";

interface LiveTileProps {
  label: string;
  value: string | number;
  detail: string;
  caption?: string;
  tone?: TileTone;
  index?: number;
  onActivate?: () => void;
}

/**
 * A flat color field that tilts toward the pointer and flips to reveal its detail.
 * Both faces stay in the accessibility tree only on the visible side via aria-hidden.
 */
export default function LiveTile({
  label,
  value,
  detail,
  caption,
  tone,
  index = 0,
  onActivate,
}: LiveTileProps) {
  const [flipped, setFlipped] = useState(false);
  const tileRef = useRef<HTMLButtonElement>(null);
  const resolvedTone = toneForPosition(index, tone);

  const handlePointerMove = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    event.currentTarget.style.setProperty("--tilt-y", `${x * 7}deg`);
    event.currentTarget.style.setProperty("--tilt-x", `${-y * 7}deg`);
  }, []);

  const resetTilt = useCallback(() => {
    const node = tileRef.current;
    if (!node) return;
    node.style.setProperty("--tilt-y", "0deg");
    node.style.setProperty("--tilt-x", "0deg");
  }, []);

  function toggle() {
    setFlipped((current) => !current);
    onActivate?.();
  }

  return (
    <button
      ref={tileRef}
      type="button"
      className={`live-tile live-tile--${resolvedTone}${flipped ? " is-flipped" : ""}`}
      style={{ "--tile-stagger": `${Math.min(index, 6) * 45}ms` } as CSSProperties}
      onClick={toggle}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      aria-expanded={flipped}
      aria-label={`${label}: ${value}. ${flipped ? detail : "Activate for detail."}`}
    >
      <span className="live-tile__inner">
        <span className="live-tile__face live-tile__front" aria-hidden={flipped}>
          <span className="live-tile__top">
            <span className="live-tile__label">{label}</span>
            <span className="live-tile__cue" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
                <path d="M4 12 12 4M5 4h7v7" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </span>
          </span>
          <strong className="live-tile__value">
            {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
          </strong>
          {caption && <span className="live-tile__caption">{caption}</span>}
        </span>
        <span className="live-tile__face live-tile__back" aria-hidden={!flipped}>
          <span className="live-tile__label">{label}</span>
          <span className="live-tile__detail">{detail}</span>
          <span className="live-tile__cue live-tile__cue--back" aria-hidden="true">
            flip back
          </span>
        </span>
      </span>
    </button>
  );
}
