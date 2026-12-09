import { describe, expect, it } from "vitest";
import {
  isThemePreference,
  readStoredTheme,
  resolveTheme,
  storeTheme,
  THEME_STORAGE_KEY,
} from "./theme";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(values.keys())[index] ?? null;
    },
    removeItem(key: string) {
      values.delete(key);
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}

describe("isThemePreference", () => {
  it("accepts only known preferences", () => {
    expect(isThemePreference("light")).toBe(true);
    expect(isThemePreference("dark")).toBe(true);
    expect(isThemePreference("system")).toBe(true);
    expect(isThemePreference("sepia")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });
});

describe("resolveTheme", () => {
  it("follows the system preference only in system mode", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });
});

describe("theme storage", () => {
  it("defaults to the system preference when nothing is stored", () => {
    expect(readStoredTheme(memoryStorage())).toBe("system");
  });

  it("ignores unknown stored values", () => {
    const storage = memoryStorage({ [THEME_STORAGE_KEY]: "sepia" });

    expect(readStoredTheme(storage)).toBe("system");
  });

  it("round-trips a stored preference", () => {
    const storage = memoryStorage();

    storeTheme("dark", storage);

    expect(readStoredTheme(storage)).toBe("dark");
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    } as unknown as Storage;

    expect(readStoredTheme(broken)).toBe("system");
    expect(() => storeTheme("light", broken)).not.toThrow();
  });
});
