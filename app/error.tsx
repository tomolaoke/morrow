"use client";

import { useEffect } from "react";

/**
 * Route-level error boundary.
 *
 * Catches render failures so a bug in one surface cannot blank the whole app.
 * It states plainly that the workspace is untouched, because the data lives in
 * IndexedDB and a render crash cannot have damaged it.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Morrow render error:", error.message, error.digest ?? "");
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-5">
      <div
        role="alert"
        className="w-full max-w-md rounded-lg border border-danger/40 bg-danger-wash/60 p-6"
      >
        <h1 className="text-base font-semibold text-danger">
          This screen failed to load
        </h1>

        <div className="mt-3 space-y-2 text-sm leading-relaxed text-ink-soft">
          <p>Something in Morrow&rsquo;s interface crashed while rendering.</p>
          <p className="text-ink-muted">
            Your workspace was not affected. Sources and actions are stored in
            this browser and are still there.
          </p>
          <p className="text-ink-muted">
            Try again. If it keeps happening, reload the page.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-active"
          >
            Try again
          </button>
          <a
            href="/today"
            className="inline-flex min-h-10 items-center rounded-md border border-line-strong bg-card px-4 text-sm font-medium text-ink transition-colors hover:bg-card-hover"
          >
            Go to Today
          </a>
        </div>

        {error.digest ? (
          <p className="mt-4 font-mono text-[11px] text-ink-muted">
            Reference: {error.digest}
          </p>
        ) : null}
      </div>
    </div>
  );
}
