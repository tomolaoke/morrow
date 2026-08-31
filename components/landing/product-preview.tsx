import { Badge } from "@/components/ui/badge";

/**
 * A framed mockup of the real Today page, for the landing page.
 *
 * Static, hand-coded content — not a screenshot and not the live app in an
 * iframe. This is deliberate: a screenshot goes stale the moment the real UI
 * changes, and an iframe would load the real app (with its own state, fonts,
 * and network requests) just to sit inside a marketing page. This mockup
 * reuses the actual Badge component and the same design tokens as the real
 * Today page, so it looks right in both themes and never drifts far from
 * what visiting /today actually shows — but it is explicitly illustrative,
 * not a live view.
 */
export function ProductPreview() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
    >
      {/* Window chrome — signals "this is a real app", not a diagram. */}
      <div className="flex items-center gap-2 border-b border-line bg-elevated px-4 py-3">
        <span className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
        </span>
        <span className="ml-2 rounded-sm bg-card px-2.5 py-1 text-[11px] text-ink-muted">
          morrow.app/today
        </span>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        <div>
          <p className="text-[11px] font-medium tracking-widest text-ink-muted uppercase">
            Good morning
          </p>
          <p className="mt-0.5 text-sm font-medium text-ink">
            2 things need your attention
          </p>
        </div>

        <article className="rounded-lg border border-line bg-card p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="danger">Yesterday</Badge>
            <Badge>Payment</Badge>
          </div>
          <p className="mt-2 text-sm font-medium text-ink">Pay electricity bill</p>
          <p className="mt-0.5 font-mono text-base font-semibold text-ink">
            ₦38,400.00
          </p>
          <p className="mt-1.5 text-xs text-ink-muted">
            &ldquo;Payment is due no later than 3 September…&rdquo;
          </p>
        </article>

        <article className="rounded-lg border border-line bg-card p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="warn">Tomorrow</Badge>
            <Badge>Decision</Badge>
          </div>
          <p className="mt-2 text-sm font-medium text-ink">
            Accept or decline the Northbridge offer
          </p>
          <p className="mt-1.5 text-xs text-ink-muted">
            &ldquo;This offer remains open for acceptance until…&rdquo;
          </p>
        </article>

        <div className="rounded-lg border border-dashed border-line p-3.5 text-center">
          <p className="text-xs text-ink-muted">4 more actions this week</p>
        </div>
      </div>
    </div>
  );
}
