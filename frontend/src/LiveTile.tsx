import { CSSProperties, useState } from "react";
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
  const resolvedTone = toneForPosition(index, tone);

  function toggle() {
    setFlipped((current) => !current);
    onActivate?.();
  }

  return (
    <button
      type="button"
      className={`live-tile live-tile--${resolvedTone}${flipped ? " is-flipped" : ""}`}
      style={{ "--tile-stagger": `${Math.min(index, 6) * 45}ms` } as CSSProperties}
      onClick={toggle}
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
