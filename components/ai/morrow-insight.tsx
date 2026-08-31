import Link from "next/link";
import type { DailyInsight } from "@/lib/domain/insight";
import { cn } from "@/lib/utils/cn";

/**
 * Surfaces Morrow's read on the day at the top of Today.
 *
 * This is the single most visible place intelligence shows up in the
 * product outside of Ask Morrow itself — the goal is a reader immediately
 * feeling "this understood my situation", not a chatbot bolted onto a list.
 *
 * Rendered on the dark "panel" surface used everywhere Morrow is actively
 * reasoning (this, Ask Morrow) so that register reads consistently across
 * the product rather than as an ordinary card.
 */
export function MorrowInsight({
  insight,
  hasAttention,
}: {
  insight: DailyInsight;
  hasAttention: boolean;
}) {
  const urgent = insight.tone === "urgent";

  return (
    <section
      aria-label="Morrow's read on your day"
      className="relative overflow-hidden rounded-2xl bg-panel p-6 text-panel-ink"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:radial-gradient(currentColor_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_left,black,transparent)]"
      />

      <div className="relative flex flex-col gap-4">
        <div className="flex items-center gap-2 text-[10.5px] font-semibold tracking-widest text-panel-ink/65 uppercase">
          <span
            className={cn(
              "size-2.5 rounded-[3px]",
              urgent ? "bg-danger" : "bg-accent",
            )}
          />
          Morrow&rsquo;s read on your day
        </div>

        <p className="max-w-2xl text-xl leading-snug font-semibold text-balance sm:text-2xl">
          {insight.headline}
        </p>
        {insight.detail ? (
          <p className="text-sm text-panel-ink/70">{insight.detail}</p>
        ) : null}

        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            href="/ask"
            className="inline-flex min-h-10 items-center rounded-lg bg-panel-ink px-4 text-sm font-semibold text-panel transition-opacity hover:opacity-90"
          >
            Ask why
          </Link>
          {hasAttention ? (
            <Link
              href="/actions"
              className="inline-flex min-h-10 items-center rounded-lg bg-white/[0.13] px-4 text-sm font-semibold text-panel-ink transition-colors hover:bg-white/20"
            >
              Open what needs attention
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
