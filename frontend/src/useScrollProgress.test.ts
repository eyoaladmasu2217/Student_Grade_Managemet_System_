import { describe, expect, it } from "vitest";
import { scrollProgress } from "./useScrollProgress";

describe("scroll progress", () => {
  it("is zero at the top of a scrollable page", () => {
    expect(scrollProgress(0, 800, 2400)).toBe(0);
  });

  it("is one at the bottom of a scrollable page", () => {
    expect(scrollProgress(1600, 800, 2400)).toBe(1);
  });

  it("maps intermediate positions linearly", () => {
    expect(scrollProgress(400, 800, 2400)).toBeCloseTo(0.25);
    expect(scrollProgress(1200, 800, 2400)).toBeCloseTo(0.75);
  });

  it("clamps overscroll and negative values", () => {
    expect(scrollProgress(-120, 800, 2400)).toBe(0);
    expect(scrollProgress(5000, 800, 2400)).toBe(1);
  });

  it("stays zero when the page fits in the viewport", () => {
    expect(scrollProgress(0, 900, 900)).toBe(0);
    expect(scrollProgress(40, 900, 800)).toBe(0);
  });

  it("handles non-finite measurements safely", () => {
    expect(scrollProgress(100, 800, Number.NaN)).toBe(0);
  });
});
