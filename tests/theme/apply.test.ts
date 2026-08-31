import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyTheme, resolveTheme, THEME_STORAGE_KEY } from "@/lib/theme/apply";

function mockMatchMedia(prefersDark: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("dark") ? prefersDark : !prefersDark,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

/**
 * A minimal in-memory localStorage.
 *
 * Node 26 ships an experimental native `localStorage` global gated behind
 * `--localstorage-file`, which shadows jsdom's own implementation in this
 * test environment and leaves `window.localStorage` undefined. Stubbing it
 * explicitly sidesteps that Node-version quirk rather than depending on
 * whichever implementation happens to win.
 */
function fakeLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, String(value)),
    removeItem: (key) => void store.delete(key),
    clear: () => store.clear(),
    key: (index) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", fakeLocalStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-theme");
});

describe("resolveTheme", () => {
  it("passes explicit light/dark through unchanged", () => {
    expect(resolveTheme("light")).toBe("light");
    expect(resolveTheme("dark")).toBe("dark");
  });

  it("resolves system against the OS preference", () => {
    mockMatchMedia(true);
    expect(resolveTheme("system")).toBe("dark");

    mockMatchMedia(false);
    expect(resolveTheme("system")).toBe("light");
  });
});

describe("applyTheme", () => {
  it("sets the resolved theme on the document element", () => {
    mockMatchMedia(false);
    applyTheme("system");
    expect(document.documentElement.dataset.theme).toBe("light");

    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("mirrors the raw preference (not the resolved theme) to localStorage", () => {
    mockMatchMedia(true);
    applyTheme("system");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("system");

    applyTheme("light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("does not throw when storage is unavailable", () => {
    const original = window.localStorage.setItem;
    window.localStorage.setItem = () => {
      throw new Error("storage disabled");
    };
    expect(() => applyTheme("dark")).not.toThrow();
    window.localStorage.setItem = original;
  });
});
