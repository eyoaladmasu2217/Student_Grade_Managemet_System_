import { describe, expect, it } from "vitest";
import { SCROLL_TOP_THRESHOLD, shouldShowScrollTop } from "./ScrollToTop";

describe("shouldShowScrollTop", () => {
  it("stays hidden near the top of the page", () => {
    expect(shouldShowScrollTop(0)).toBe(false);
    expect(shouldShowScrollTop(SCROLL_TOP_THRESHOLD)).toBe(false);
  });

  it("appears once the page is scrolled past the threshold", () => {
    expect(shouldShowScrollTop(SCROLL_TOP_THRESHOLD + 1)).toBe(true);
    expect(shouldShowScrollTop(2400)).toBe(true);
  });
});
