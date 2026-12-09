import { afterEach, describe, expect, it, vi } from "vitest";
import { isOnline } from "./useOnlineStatus";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isOnline", () => {
  it("reports offline when the browser does", () => {
    vi.stubGlobal("navigator", { onLine: false });

    expect(isOnline()).toBe(false);
  });

  it("assumes online when the browser has no signal", () => {
    vi.stubGlobal("navigator", {});

    expect(isOnline()).toBe(true);
  });
});
