import { describe, expect, it } from "vitest";
import {
  activeStationId,
  formatTileValue,
  toneForPosition,
  workflowStateLabel,
  WorkflowStation,
} from "./tileData";

describe("toneForPosition", () => {
  it("assigns distinct adjacent fields and honors an explicit tone", () => {
    expect(toneForPosition(0)).toBe("cyan");
    expect(toneForPosition(1)).toBe("cobalt");
    expect(toneForPosition(2)).toBe("lime");
    expect(toneForPosition(6)).toBe("cyan");
    expect(toneForPosition(2, "magenta")).toBe("magenta");
  });
});

describe("formatTileValue", () => {
  it("keeps measured numerals compact and tabular", () => {
    expect(formatTileValue(0)).toBe("0");
    expect(formatTileValue(92.44)).toBe("92.4");
    expect(formatTileValue(1200)).toBe("1.2k");
    expect(formatTileValue(1000)).toBe("1k");
    expect(formatTileValue(Number.NaN)).toBe("—");
  });
});

describe("workflow stations", () => {
  const stations: WorkflowStation[] = [
    { id: "setup", label: "setup", state: "done" },
    { id: "scores", label: "scores", state: "active" },
    { id: "approvals", label: "approvals", state: "attention" },
    { id: "audit", label: "audit", state: "pending" },
  ];

  it("labels every state in words", () => {
    expect(workflowStateLabel("done")).toBe("complete");
    expect(workflowStateLabel("active")).toBe("in progress");
    expect(workflowStateLabel("attention")).toBe("needs attention");
    expect(workflowStateLabel("pending")).toBe("not started");
  });

  it("prioritizes stations that need attention, then work in progress", () => {
    expect(activeStationId(stations)).toBe("approvals");
    expect(activeStationId(stations.slice(0, 2))).toBe("scores");
    expect(activeStationId(stations.slice(0, 1))).toBe("setup");
    expect(activeStationId([])).toBeNull();
  });
});
