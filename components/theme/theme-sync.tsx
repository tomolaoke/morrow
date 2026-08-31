"use client";

import { useEffect } from "react";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { applyTheme } from "@/lib/theme/apply";

/**
 * Reconciles the DOM theme with the real preference once it has loaded from
 * IndexedDB, and keeps "system" mode live against OS changes.
 *
 * The inline ThemeScript already applied a best-guess theme (from the
 * localStorage mirror) before first paint, so there is normally nothing
 * visible for this to correct — it only matters the first time Morrow runs
 * in a browser, or if the mirror and the real preference ever drift.
 */
export function ThemeSync() {
  const { status, preferences } = useWorkspace();

  useEffect(() => {
    if (status !== "ready") return;
    applyTheme(preferences.theme);
  }, [status, preferences.theme]);

  useEffect(() => {
    if (preferences.theme !== "system") return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [preferences.theme]);

  return null;
}
