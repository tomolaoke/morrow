/**
 * Deterministic temporal logic.
 *
 * The AI extracts dates. This module — and only this module — decides what
 * "overdue" or "today" means. No component may re-derive it.
 */

import type { Commitment } from "./types";

export const TEMPORAL_BUCKETS = [
  "overdue",
  "today",
  "tomorrow",
  "this_week",
  "upcoming",
  "no_date",
] as const;

export type TemporalBucket = (typeof TEMPORAL_BUCKETS)[number];

export const BUCKET_LABELS: Record<TemporalBucket, string> = {
  overdue: "Overdue",
  today: "Today",
  tomorrow: "Tomorrow",
  this_week: "This week",
  upcoming: "Upcoming",
  no_date: "No date",
};

/** Midnight local time on the calendar day containing `date`. */
export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Whole calendar days from `now` to `target`, ignoring time of day.
 * Yesterday is -1, today 0, tomorrow 1.
 */
export function calendarDaysBetween(now: Date, target: Date): number {
  const a = startOfDay(now).getTime();
  const b = startOfDay(target).getTime();
  // Divide before rounding so DST transitions (23h/25h days) still land on
  // a whole number rather than drifting a day.
  return Math.round((b - a) / 86_400_000);
}

/** Parses an ISO string, returning null for absent or unparseable values. */
export function parseDate(iso: string | undefined | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Which temporal bucket a due date falls into.
 *
 * "This week" means the next 2–7 days, so it never overlaps today/tomorrow.
 */
export function getTemporalBucketForDate(
  dueAt: string | undefined | null,
  now: Date = new Date(),
): TemporalBucket {
  const due = parseDate(dueAt);
  if (!due) return "no_date";

  const days = calendarDaysBetween(now, due);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days <= 7) return "this_week";
  return "upcoming";
}

/**
 * A commitment's bucket. Snoozed commitments report against the date they
 * resurface, so snoozing genuinely moves them out of Today.
 */
export function getTemporalBucket(
  commitment: Pick<Commitment, "dueAt" | "status" | "snoozedUntil">,
  now: Date = new Date(),
): TemporalBucket {
  if (commitment.status === "snoozed" && commitment.snoozedUntil) {
    const resurfaces = parseDate(commitment.snoozedUntil);
    // A snooze that has already elapsed falls back to the real due date.
    if (resurfaces && resurfaces.getTime() > now.getTime()) {
      return getTemporalBucketForDate(commitment.snoozedUntil, now);
    }
  }
  return getTemporalBucketForDate(commitment.dueAt, now);
}

/** True once a snooze has elapsed and the commitment should act as open. */
export function isSnoozeElapsed(
  commitment: Pick<Commitment, "status" | "snoozedUntil">,
  now: Date = new Date(),
): boolean {
  if (commitment.status !== "snoozed") return false;
  const until = parseDate(commitment.snoozedUntil);
  return until === null || until.getTime() <= now.getTime();
}

/* -------------------------------------------------------------------------
   Formatting
   ------------------------------------------------------------------------- */

const DATE_FMT = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
});

const DATE_FMT_WITH_YEAR = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function formatDueDate(
  dueAt: string | undefined | null,
  now: Date = new Date(),
): string {
  const due = parseDate(dueAt);
  if (!due) return "No date";

  const days = calendarDaysBetween(now, due);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days < 0) return `${Math.abs(days)} days overdue`;
  if (days <= 7) return `In ${days} days`;

  const fmt =
    due.getFullYear() === now.getFullYear() ? DATE_FMT : DATE_FMT_WITH_YEAR;
  return fmt.format(due);
}

export function formatAbsoluteDate(iso: string | undefined | null): string {
  const d = parseDate(iso);
  return d ? DATE_FMT_WITH_YEAR.format(d) : "Unknown date";
}

/** "Good morning" / "Good afternoon" / "Good evening". */
export function greetingFor(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** ISO timestamp for a snooze N days out, at 9am local. */
export function snoozeUntil(days: number, now: Date = new Date()): string {
  const d = addDays(startOfDay(now), days);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}
