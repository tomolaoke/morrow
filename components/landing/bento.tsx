import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Bento primitives for the public pages.
 *
 * One shared vocabulary — a pastel card carrying a white pill label — used by
 * the landing page and the auth pages so the two read as the same product.
 * Colours come from the fixed `bento-*` tokens rather than the themeable
 * palette, because these surfaces are always dark (see globals.css).
 */

const TONES = {
  lime: "bg-bento-lime",
  lavender: "bg-bento-lavender",
  mint: "bg-bento-mint",
  sage: "bg-bento-sage",
  white: "bg-white",
} as const;

export type BentoTone = keyof typeof TONES;

export function BentoCard({
  label,
  tone,
  className,
  children,
}: {
  label?: string;
  tone: BentoTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-3xl p-5 text-bento-ink",
        TONES[tone],
        className,
      )}
    >
      {label ? (
        <span className="inline-flex w-fit rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-bento-ink/70">
          {label}
        </span>
      ) : null}
      {children}
    </section>
  );
}

/** The reference's arrow list — used for anything enumerable. */
export function ArrowList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5 text-[13px] font-medium">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2">
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0 opacity-70"
          >
            <path
              d="M3 8h10M9 4l4 4-4 4"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A labelled spectrum with a marker.
 *
 * The reference uses these for personality traits. Here they position Morrow
 * against the alternatives it deliberately is not — each one restates a real
 * design decision documented in the codebase, not a measured score, so the
 * card is labelled "Where Morrow sits" rather than presented as data.
 */
export function Spectrum({
  from,
  to,
  /** 0-100, where 100 sits fully at `to`. */
  position,
}: {
  from: string;
  to: string;
  position: number;
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] font-medium text-bento-ink/70">
        <span>{from}</span>
        <span className="font-semibold text-bento-ink">{to}</span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/70">
        <div
          className="h-full rounded-full bg-bento-lime"
          style={{ width: `${position}%` }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-2 rounded-full bg-bento-ink"
          style={{ left: `calc(${position}% - 4px)` }}
        />
      </div>
    </div>
  );
}

/**
 * Donut showing one share of a whole.
 *
 * `value` must be a real proportion the caller can justify — the ring is a
 * restatement of the number beside it, never decoration sized to look full.
 */
export function Donut({
  value,
  caption,
}: {
  value: number;
  caption: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="relative flex size-32 items-center justify-center">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90">
          <circle
            cx="18"
            cy="18"
            r="15.9155"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            className="text-bento-ink/10"
          />
          <circle
            cx="18"
            cy="18"
            r="15.9155"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${value} 100`}
            className="text-bento-lavender"
          />
        </svg>
        <span className="absolute font-mono text-2xl font-bold text-bento-ink tabular-nums">
          {value}%
        </span>
      </div>
      <p className="text-[11px] leading-relaxed font-medium text-bento-ink/70">
        {caption}
      </p>
    </div>
  );
}

/** Small monospace chips — the honest replacement for the reference's app icons. */
export function ChipRow({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li
          key={item}
          className="rounded-full bg-white px-2.5 py-1 font-mono text-[10.5px] font-bold text-bento-ink/75"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}
