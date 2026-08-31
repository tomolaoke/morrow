import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Shared empty / loading / error presentation.
 *
 * Every error state answers the three questions the spec requires: what
 * happened, whether the data survived, and what to do next. `ErrorState`
 * makes the second and third mandatory rather than optional.
 */

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line px-6 py-14 text-center">
      {icon ? <div className="mb-4 text-ink-muted">{icon}</div> : null}
      {/* h2, not h3: every current call site renders this as the page's main
          content directly under the h1 (no intervening h2), so h3 skipped a
          level — caught by a real Lighthouse accessibility audit, not by
          reading the code. */}
      <h2 className="text-base font-medium text-ink">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
        {description}
      </p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title,
  what,
  dataStatus,
  next,
  action,
  className,
}: {
  title: string;
  /** What actually happened, in plain language. */
  what: string;
  /** Whether the user's data was preserved. */
  dataStatus: string;
  /** What they can do about it. */
  next: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border border-danger/40 bg-danger-wash/60 p-5",
        className,
      )}
    >
      <h3 className="flex items-center gap-2 text-sm font-semibold text-danger">
        <WarningIcon />
        {title}
      </h3>
      <dl className="mt-3 space-y-2 text-sm leading-relaxed text-ink-soft">
        <div>
          <dt className="sr-only">What happened</dt>
          <dd>{what}</dd>
        </div>
        <div>
          <dt className="sr-only">Your data</dt>
          <dd className="text-ink-muted">{dataStatus}</dd>
        </div>
        <div>
          <dt className="sr-only">What to do next</dt>
          <dd className="text-ink-muted">{next}</dd>
        </div>
      </dl>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Inline notice for non-blocking information. */
export function Notice({
  tone = "info",
  children,
  action,
}: {
  tone?: "info" | "warn";
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-md border p-4 text-sm leading-relaxed sm:flex-row sm:items-center sm:justify-between",
        tone === "warn"
          ? "border-warn/40 bg-warn-wash/60 text-ink-soft"
          : "border-line bg-elevated text-ink-soft",
      )}
    >
      <div>{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/**
 * Skeleton placeholder.
 *
 * `aria-hidden` because the surrounding region announces the loading state;
 * screen readers should not hear a list of empty boxes.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse-soft rounded-md bg-card", className)}
    />
  );
}

export function LoadingRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full" />
      ))}
    </div>
  );
}

function WarningIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 5.5v3.2M8 11.2h.01M6.9 2.2 1.6 11.4a1.3 1.3 0 0 0 1.1 1.9h10.6a1.3 1.3 0 0 0 1.1-1.9L9.1 2.2a1.3 1.3 0 0 0-2.2 0Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
