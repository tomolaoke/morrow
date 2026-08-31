/**
 * Commitment state transitions and ordering.
 *
 * Every status change in the app goes through these functions so that
 * timestamps and invariants stay consistent.
 */

import {
  getTemporalBucket,
  isSnoozeElapsed,
  parseDate,
  snoozeUntil,
  TEMPORAL_BUCKETS,
  type TemporalBucket,
} from "./dates";
import type { Commitment, CommitmentType, Priority } from "./types";

export const TYPE_LABELS: Record<CommitmentType, string> = {
  task: "Task",
  deadline: "Deadline",
  payment: "Payment",
  follow_up: "Follow-up",
  decision: "Decision",
  appointment: "Appointment",
  renewal: "Renewal",
  review: "Review",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low priority",
  medium: "Medium priority",
  high: "High priority",
};

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

const BUCKET_RANK = Object.fromEntries(
  TEMPORAL_BUCKETS.map((b, i) => [b, i]),
) as Record<TemporalBucket, number>;

/* -------------------------------------------------------------------------
   Transitions
   ------------------------------------------------------------------------- */

function touch(commitment: Commitment, now: Date): Commitment {
  return { ...commitment, updatedAt: now.toISOString() };
}

export function completeCommitment(
  commitment: Commitment,
  now: Date = new Date(),
): Commitment {
  return {
    ...touch(commitment, now),
    status: "completed",
    completedAt: now.toISOString(),
    // Completing cancels any pending snooze.
    snoozedUntil: undefined,
  };
}

export function reopenCommitment(
  commitment: Commitment,
  now: Date = new Date(),
): Commitment {
  return {
    ...touch(commitment, now),
    status: "open",
    completedAt: undefined,
    snoozedUntil: undefined,
  };
}

export function snoozeCommitment(
  commitment: Commitment,
  days: number,
  now: Date = new Date(),
): Commitment {
  return {
    ...touch(commitment, now),
    status: "snoozed",
    snoozedUntil: snoozeUntil(days, now),
    completedAt: undefined,
  };
}

export function dismissCommitment(
  commitment: Commitment,
  now: Date = new Date(),
): Commitment {
  return {
    ...touch(commitment, now),
    status: "dismissed",
    snoozedUntil: undefined,
  };
}

/* -------------------------------------------------------------------------
   Predicates
   ------------------------------------------------------------------------- */

/**
 * Whether a commitment should appear in the working set: open, or snoozed
 * past its resurface time. Completed and dismissed are excluded.
 */
export function isActive(
  commitment: Commitment,
  now: Date = new Date(),
): boolean {
  if (commitment.status === "open") return true;
  if (commitment.status === "snoozed") return isSnoozeElapsed(commitment, now);
  return false;
}

/** Still snoozed and therefore deliberately hidden from Today. */
export function isResting(
  commitment: Commitment,
  now: Date = new Date(),
): boolean {
  return commitment.status === "snoozed" && !isSnoozeElapsed(commitment, now);
}

/** Needs attention today: active and due today or already overdue. */
export function needsAttentionNow(
  commitment: Commitment,
  now: Date = new Date(),
): boolean {
  if (!isActive(commitment, now)) return false;
  const bucket = getTemporalBucket(commitment, now);
  return bucket === "overdue" || bucket === "today";
}

/* -------------------------------------------------------------------------
   Ordering and grouping
   ------------------------------------------------------------------------- */

/**
 * Urgency order: soonest bucket first, then priority, then due date, then
 * title so the sort is total and rendering is stable across reloads.
 */
export function compareByUrgency(
  a: Commitment,
  b: Commitment,
  now: Date = new Date(),
): number {
  const bucketDelta =
    BUCKET_RANK[getTemporalBucket(a, now)] -
    BUCKET_RANK[getTemporalBucket(b, now)];
  if (bucketDelta !== 0) return bucketDelta;

  const priorityDelta = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (priorityDelta !== 0) return priorityDelta;

  const aDue = parseDate(a.dueAt)?.getTime() ?? Number.POSITIVE_INFINITY;
  const bDue = parseDate(b.dueAt)?.getTime() ?? Number.POSITIVE_INFINITY;
  if (aDue !== bDue) return aDue - bDue;

  return a.title.localeCompare(b.title);
}

export function sortByUrgency(
  commitments: Commitment[],
  now: Date = new Date(),
): Commitment[] {
  return [...commitments].sort((a, b) => compareByUrgency(a, b, now));
}

export type TemporalGroup = {
  bucket: TemporalBucket;
  commitments: Commitment[];
};

/**
 * Groups active commitments into temporal buckets, preserving bucket order
 * and omitting empty buckets so the UI never renders a hollow heading.
 */
export function groupByTemporalBucket(
  commitments: Commitment[],
  now: Date = new Date(),
): TemporalGroup[] {
  const groups = new Map<TemporalBucket, Commitment[]>();

  for (const commitment of sortByUrgency(commitments, now)) {
    const bucket = getTemporalBucket(commitment, now);
    const existing = groups.get(bucket);
    if (existing) existing.push(commitment);
    else groups.set(bucket, [commitment]);
  }

  return TEMPORAL_BUCKETS.filter((b) => groups.has(b)).map((bucket) => ({
    bucket,
    commitments: groups.get(bucket)!,
  }));
}

/* -------------------------------------------------------------------------
   Formatting
   ------------------------------------------------------------------------- */

/**
 * Formats an amount using the source's currency. Falls back to a plain
 * number with the raw currency string when it is not a valid ISO code,
 * rather than throwing or silently dropping the currency.
 */
export function formatAmount(amount: Commitment["amount"]): string | null {
  if (!amount) return null;
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: amount.currency,
      maximumFractionDigits: 2,
    }).format(amount.value);
  } catch {
    return `${amount.currency} ${amount.value.toLocaleString("en")}`;
  }
}

/** Confidence as a coarse, honest label rather than false precision. */
export function confidenceLabel(confidence: number): string {
  if (confidence >= 0.8) return "High confidence";
  if (confidence >= 0.5) return "Medium confidence";
  return "Low confidence";
}
