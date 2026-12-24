import { describe, expect, it } from "vitest";
import { DEFAULT_COUNT_DURATION, tweenValue } from "./AnimatedNumber";
import { formatTileValue } from "./tileData";

describe("animated number", () => {
  it("starts at the origin and lands exactly on the target", () => {
    expect(tweenValue(0, 40, 0)).toBe(0);
    expect(tweenValue(0, 40, 1)).toBe(40);
  });

  it("moves quickly early in the tween and decelerates", () => {
    const early = tweenValue(0, 100, 0.25);
    const late = tweenValue(0, 100, 0.75);
    expect(early).toBeGreaterThan(25);
    expect(early - 0).toBeGreaterThan(100 - late);
    expect(late).toBeGreaterThan(early);
  });

  it("clamps out-of-range progress", () => {
    expect(tweenValue(10, 20, -1)).toBe(10);
    expect(tweenValue(10, 20, 4)).toBe(20);
  });

  it("formats intermediate frames for tabular display", () => {
    expect(formatTileValue(tweenValue(0, 1234, 1))).toBe("1.2k");
    expect(DEFAULT_COUNT_DURATION).toBeGreaterThan(0);
  });
});
