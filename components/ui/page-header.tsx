import type { ReactNode } from "react";

/**
 * Page heading.
 *
 * Renders the single `h1` for each surface, which keeps the heading hierarchy
 * predictable: one h1 per page, section headings below it are h2.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-ink-muted uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink text-balance sm:text-[28px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

/** Section heading inside a page. Always an h2. */
export function SectionHeading({
  title,
  count,
  hint,
}: {
  title: string;
  count?: number;
  hint?: string;
}) {
  return (
    <div className="flex items-baseline gap-3">
      <h2 className="text-xs font-bold tracking-widest text-ink-soft uppercase">
        {title}
      </h2>
      {typeof count === "number" ? (
        <span className="rounded-md bg-elevated px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink-muted tabular-nums">
          {count}
        </span>
      ) : null}
      {hint ? <span className="text-xs text-ink-muted">{hint}</span> : null}
    </div>
  );
}
