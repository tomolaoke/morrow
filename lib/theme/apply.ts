/**
 * Theme resolution and application to the DOM.
 *
 * The logic here is intentionally small and dependency-free because a copy
 * of it also has to run as an inline script in <head>, before React
 * hydrates, to avoid a flash of the wrong theme. See
 * `components/theme/theme-script.tsx` for that copy — keep the two in sync
 * if this changes.
 */

import type { ThemePreference } from "@/lib/storage/repository";

export const THEME_STORAGE_KEY = "morrow-theme";

/** "system" resolves against the OS/browser preference at call time. */
export function resolveTheme(preference: ThemePreference): "light" | "dark" {
  if (preference !== "system") return preference;
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Applies a resolved theme to <html> and mirrors the preference for next load's inline script. */
export function applyTheme(preference: ThemePreference): void {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(preference);
  document.documentElement.dataset.theme = resolved;
  try {
    // Single, documented use of localStorage: it is the only storage that
    // can be read synchronously by the anti-flash script before the app's
    // real preferences load from IndexedDB. The repository stays the source
    // of truth; this is a mirror, not a second store of user data.
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be unavailable (private browsing); the app still renders
    // correctly, it just may flash on the next load.
  }
}
