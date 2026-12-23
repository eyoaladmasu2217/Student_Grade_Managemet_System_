export type TileTone = "cyan" | "cobalt" | "lime" | "amber" | "magenta" | "neutral";

export type WorkflowState = "done" | "active" | "attention" | "pending";

export interface WorkflowStation {
  id: string;
  label: string;
  state: WorkflowState;
}

const TONE_ORDER: TileTone[] = [
  "cyan",
  "cobalt",
  "lime",
  "amber",
  "magenta",
  "neutral",
];

/** Assigns a distinct flat field to each tile in a band without repeating adjacent tones. */
export function toneForPosition(index: number, preferred?: TileTone): TileTone {
  if (preferred) return preferred;
  return TONE_ORDER[index % TONE_ORDER.length];
}

/** Compact numeral formatting for live tile figures. */
export function formatTileValue(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  }
  return String(Math.round(value * 10) / 10);
}

export const WORKFLOW_LABELS: Record<WorkflowState, string> = {
  done: "complete",
  active: "in progress",
  attention: "needs attention",
  pending: "not started",
};

export function workflowStateLabel(state: WorkflowState): string {
  return WORKFLOW_LABELS[state];
}

/** Derives the first station still awaiting work, or the last when all are complete. */
export function activeStationId(stations: WorkflowStation[]): string | null {
  const attention = stations.find((station) => station.state === "attention");
  if (attention) return attention.id;
  const active = stations.find((station) => station.state === "active");
  if (active) return active.id;
  const pending = stations.find((station) => station.state === "pending");
  if (pending) return pending.id;
  return stations.length > 0 ? stations[stations.length - 1].id : null;
}

/** Moves focus to a workspace panel without fighting reduced-motion preferences. */
export function jumpToSection(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  const reduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  if (!target.hasAttribute("tabindex")) {
    target.setAttribute("tabindex", "-1");
  }
  target.focus({ preventScroll: true });
}
