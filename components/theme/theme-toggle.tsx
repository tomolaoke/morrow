"use client";

import { useContext, useId, useState, useSyncExternalStore } from "react";
import { WorkspaceContext } from "@/components/workspace/workspace-context";
import { applyTheme, resolveTheme } from "@/lib/theme/apply";
import type { ThemePreference } from "@/lib/storage/repository";
import { cn } from "@/lib/utils/cn";

const OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

/**
 * Explicit three-way theme control (Light / Dark / System), for Settings.
 *
 * Requires a WorkspaceProvider — the persisted preference is what it
 * displays. For a control that works on pages without one (the landing
 * page), use ThemeQuickToggle instead.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const workspace = useContext(WorkspaceContext);
  const groupId = useId();

  if (!workspace) return null;
  const { preferences, setPreferences } = workspace;

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      id={groupId}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md border border-line bg-elevated p-0.5",
        className,
      )}
    >
      {OPTIONS.map((option) => {
        const selected = preferences.theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => {
              applyTheme(option.value);
              void setPreferences({ theme: option.value });
            }}
            className={cn(
              "min-h-8 rounded-sm px-3 text-[13px] font-medium transition-colors",
              selected
                ? "bg-card text-ink shadow-sm"
                : "text-ink-muted hover:text-ink-soft",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

const CYCLE: ThemePreference[] = ["light", "dark", "system"];

/** No true cross-tab reactivity needed — see the comment on ThemeQuickToggle. */
function subscribe(): () => void {
  return () => {};
}

function readStoredPreference(): ThemePreference {
  try {
    return (localStorage.getItem("morrow-theme") as ThemePreference | null) ?? "system";
  } catch {
    return "system";
  }
}

/** Matches the inline ThemeScript's default assumption for server rendering. */
function readServerPreference(): ThemePreference {
  return "system";
}

/**
 * Compact icon toggle that cycles Light -> Dark -> System.
 *
 * Works with or without a WorkspaceProvider in the tree: it always applies
 * the change immediately via localStorage + the DOM attribute (so it works
 * on the plain-server-component landing page), and additionally persists
 * through workspace preferences when one is available, so the two controls
 * never disagree inside the app.
 *
 * The initial value is read with useSyncExternalStore rather than an effect:
 * localStorage does not exist during server rendering, so the value has to
 * differ between the server pass and the client's first read. That is
 * exactly the divergence useSyncExternalStore exists to handle safely —
 * doing the same read+setState in a useEffect would need a synchronous
 * setState in an effect body, which risks a cascading extra render.
 */
export function ThemeQuickToggle({ className }: { className?: string }) {
  const workspace = useContext(WorkspaceContext);
  const stored = useSyncExternalStore(subscribe, readStoredPreference, readServerPreference);

  // A click overrides the stored read immediately, without waiting for the
  // async workspace-preferences round trip — ordinary event-driven state,
  // not an effect, so it is not subject to the same constraint.
  const [override, setOverride] = useState<ThemePreference | null>(null);

  const current = override ?? workspace?.preferences.theme ?? stored;
  const resolved = resolveTheme(current);

  function cycle() {
    const next = CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length];
    applyTheme(next);
    setOverride(next);
    if (workspace) void workspace.setPreferences({ theme: next });
  }

  const label = `Theme: ${current === "system" ? `System (${resolved})` : current}. Click to change.`;

  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={label}
      title={label}
      className={cn(
        "flex size-9 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-elevated hover:text-ink-soft",
        className,
      )}
    >
      {resolved === "dark" ? <MoonIcon /> : <SunIcon />}
    </button>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" aria-hidden="true">
      <path
        d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
