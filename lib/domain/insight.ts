/**
 * The daily insight shown at the top of Today.
 *
 * Deliberately NOT a live AI call: Today has to render instantly, work
 * without an API key, and never fail because Groq is unreachable — it is the
 * first thing a user sees, and the retention loop depends on it always being
 * there. So this is Morrow's voice, not Morrow's model: a deterministic
 * summary built from the same domain queries the rest of the app uses,
 * nothing inferred beyond arithmetic. It is one honest way to make
 * intelligence visible throughout the product without hitting the model on
 * every page load.
 */

import { formatAmount } from "./commitments";
import { formatDueDate, getTemporalBucket } from "./dates";
import { getNextDeadline, getTodayActions, type Workspace } from "./queries";
import type { Commitment } from "./types";

export type DailyInsightTone = "urgent" | "calm";

export type DailyInsight = {
  tone: DailyInsightTone;
  headline: string;
  /** A second line naming money at risk or what's coming next, if useful. */
  detail: string | null;
};

function isOverdue(commitment: Commitment, now: Date): boolean {
  return getTemporalBucket(commitment, now) === "overdue";
}

/** Sums overdue money, but only when every item shares one currency. */
function overdueMoneyDetail(overdue: Commitment[]): string | null {
  const priced = overdue.filter((c) => c.amount);
  if (priced.length === 0) return null;

  const currencies = new Set(priced.map((c) => c.amount!.currency));
  if (currencies.size > 1) return null; // summing mixed currencies would lie

  const total = priced.reduce((sum, c) => sum + c.amount!.value, 0);
  const formatted = formatAmount({ value: total, currency: [...currencies][0] });
  if (!formatted) return null;

  return `${formatted} ${priced.length === 1 ? "is" : "in total is"} overdue.`;
}

export function buildDailyInsight(
  ws: Workspace,
  now: Date = new Date(),
): DailyInsight {
  const dueNow = getTodayActions(ws, now);

  if (dueNow.length === 0) {
    const next = getNextDeadline(ws, now);
    return {
      tone: "calm",
      headline: "Nothing needs you right now.",
      detail: next
        ? `Next up: "${next.title}" — ${formatDueDate(next.dueAt, now)}.`
        : null,
    };
  }

  const overdue = dueNow.filter((c) => isOverdue(c, now));
  const todayCount = dueNow.length - overdue.length;

  const headline =
    overdue.length > 0 && todayCount > 0
      ? `${overdue.length} ${overdue.length === 1 ? "thing is" : "things are"} overdue, and ${todayCount} more ${todayCount === 1 ? "is" : "are"} due today.`
      : overdue.length > 0
        ? `${overdue.length} ${overdue.length === 1 ? "thing is" : "things are"} overdue.`
        : `${todayCount} ${todayCount === 1 ? "thing needs" : "things need"} attention today.`;

  return {
    tone: overdue.length > 0 ? "urgent" : "calm",
    headline,
    detail: overdueMoneyDetail(overdue),
  };
}
