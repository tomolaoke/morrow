import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type BadgeTone = "neutral" | "accent" | "danger" | "warn" | "success";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-elevated text-ink-soft border-line",
  accent: "bg-accent-wash text-accent-soft border-accent/40",
  danger: "bg-danger-wash text-danger border-danger/40",
  warn: "bg-warn-wash text-warn border-warn/40",
  success: "bg-success-wash text-success border-success/40",
};

/**
 * A small status label.
 *
 * Tone is never the only carrier of meaning — the text inside always states
 * the status, so the badge remains readable without colour perception.
 */
export function Badge({
  tone = "neutral",
  children,
  className,
  title,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  /** Optional tooltip for extra detail. Never the only source of the badge's
      meaning — the visible text must stand on its own for touch/mobile. */
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1",
        "text-[10.5px] font-bold tracking-wide whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
