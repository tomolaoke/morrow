/**
 * Deterministic workspace queries.
 *
 * These are the single implementation used by both the UI and the AI tool
 * layer. The model never touches storage; it can only ever receive the
 * output of the functions below.
 */

import {
  compareByUrgency,
  isActive,
  isResting,
  needsAttentionNow,
  sortByUrgency,
} from "./commitments";
import { getTemporalBucket, parseDate } from "./dates";
import type { Commitment, Source } from "./types";

export type Workspace = {
  sources: Source[];
  commitments: Commitment[];
};

export const EMPTY_WORKSPACE: Workspace = { sources: [], commitments: [] };

/* -------------------------------------------------------------------------
   Commitment queries
   ------------------------------------------------------------------------- */

export function getActiveCommitments(
  ws: Workspace,
  now: Date = new Date(),
): Commitment[] {
  return sortByUrgency(
    ws.commitments.filter((c) => isActive(c, now)),
    now,
  );
}

/** Overdue or due today. This is what Today leads with. */
export function getTodayActions(
  ws: Workspace,
  now: Date = new Date(),
): Commitment[] {
  return sortByUrgency(
    ws.commitments.filter((c) => needsAttentionNow(c, now)),
    now,
  );
}

/** Active, dated, and still ahead of us. */
export function getUpcomingDeadlines(
  ws: Workspace,
  now: Date = new Date(),
  limit = 10,
): Commitment[] {
  return ws.commitments
    .filter((c) => {
      if (!isActive(c, now)) return false;
      const bucket = getTemporalBucket(c, now);
      return (
        bucket === "tomorrow" || bucket === "this_week" || bucket === "upcoming"
      );
    })
    .sort((a, b) => compareByUrgency(a, b, now))
    .slice(0, limit);
}

/** Active commitments that involve money. */
export function getOpenPayments(
  ws: Workspace,
  now: Date = new Date(),
): Commitment[] {
  return sortByUrgency(
    ws.commitments.filter(
      (c) => isActive(c, now) && (c.type === "payment" || c.amount != null),
    ),
    now,
  );
}

export function getSnoozedCommitments(
  ws: Workspace,
  now: Date = new Date(),
): Commitment[] {
  return sortByUrgency(
    ws.commitments.filter((c) => isResting(c, now)),
    now,
  );
}

export function getCompletedCommitments(ws: Workspace): Commitment[] {
  return ws.commitments
    .filter((c) => c.status === "completed")
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
}

export function getDismissedCommitments(ws: Workspace): Commitment[] {
  return ws.commitments.filter((c) => c.status === "dismissed");
}

export function getCommitmentsForSource(
  ws: Workspace,
  sourceId: string,
): Commitment[] {
  return sortByUrgency(ws.commitments.filter((c) => c.sourceId === sourceId));
}

export function getCommitmentById(
  ws: Workspace,
  id: string,
): Commitment | undefined {
  return ws.commitments.find((c) => c.id === id);
}

/* -------------------------------------------------------------------------
   Source queries
   ------------------------------------------------------------------------- */

export function getSourceById(ws: Workspace, id: string): Source | undefined {
  return ws.sources.find((s) => s.id === id);
}

/** Newest first. */
export function getRecentSources(ws: Workspace, limit = 5): Source[] {
  return [...ws.sources]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export function getUnanalyzedSources(ws: Workspace): Source[] {
  return ws.sources.filter((s) => s.analysis.status === "not_analyzed");
}

/** Analyzed sources, most recently understood first — the Inbox feed. */
export function getRecentlyAnalyzedSources(ws: Workspace, limit = 6): Source[] {
  return ws.sources
    .filter((s) => s.analysis.status === "analyzed")
    .sort((a, b) =>
      (b.analysis.analyzedAt ?? "").localeCompare(a.analysis.analyzedAt ?? ""),
    )
    .slice(0, limit);
}

/**
 * Keyword search over titles, summaries and content.
 *
 * Deliberately simple: every query term must appear somewhere in the source.
 * A vector store would be premature for a workspace of this size, and this
 * stays debuggable and free.
 */
export function searchSources(
  ws: Workspace,
  query: string,
  limit = 5,
): Source[] {
  const terms = tokenize(query);
  if (terms.length === 0) return [];

  const scored = ws.sources
    .map((source) => {
      const title = source.title.toLowerCase();
      const summary = (source.analysis.summary ?? "").toLowerCase();
      const content = source.content.toLowerCase();

      let score = 0;
      for (const term of terms) {
        // Title matches weigh most; body matches still count.
        if (title.includes(term)) score += 3;
        else if (summary.includes(term)) score += 2;
        else if (content.includes(term)) score += 1;
        else return null; // every term must match somewhere
      }
      return { source, score };
    })
    .filter((x): x is { source: Source; score: number } => x !== null);

  return scored
    .sort(
      (a, b) =>
        b.score - a.score || b.source.createdAt.localeCompare(a.source.createdAt),
    )
    .slice(0, limit)
    .map((x) => x.source);
}

export function searchCommitments(
  ws: Workspace,
  query: string,
  limit = 8,
): Commitment[] {
  const terms = tokenize(query);
  if (terms.length === 0) return [];

  return ws.commitments
    .filter((c) => {
      const haystack = `${c.title} ${c.description ?? ""}`.toLowerCase();
      return terms.every((t) => haystack.includes(t));
    })
    .sort((a, b) => compareByUrgency(a, b))
    .slice(0, limit);
}

/** Lowercased words of 3+ characters, deduplicated. */
function tokenize(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9₦$€£]+/i)
        .filter((t) => t.length >= 3),
    ),
  );
}

/* -------------------------------------------------------------------------
   Aggregates
   ------------------------------------------------------------------------- */

export type WorkspaceStats = {
  needsAttention: number;
  active: number;
  upcoming: number;
  completed: number;
  sources: number;
  unanalyzed: number;
};

export function getWorkspaceStats(
  ws: Workspace,
  now: Date = new Date(),
): WorkspaceStats {
  return {
    needsAttention: getTodayActions(ws, now).length,
    active: getActiveCommitments(ws, now).length,
    upcoming: getUpcomingDeadlines(ws, now, Number.MAX_SAFE_INTEGER).length,
    completed: ws.commitments.filter((c) => c.status === "completed").length,
    sources: ws.sources.length,
    unanalyzed: getUnanalyzedSources(ws).length,
  };
}

/** True when the user has never put anything into Morrow. */
export function isWorkspaceEmpty(ws: Workspace): boolean {
  return ws.sources.length === 0 && ws.commitments.length === 0;
}

/** Sorts sources newest-first without mutating the input. */
export function sortSourcesByRecency(sources: Source[]): Source[] {
  return [...sources].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Earliest due date among active commitments, or null. */
export function getNextDeadline(
  ws: Workspace,
  now: Date = new Date(),
): Commitment | null {
  const dated = ws.commitments
    .filter((c) => isActive(c, now) && parseDate(c.dueAt) !== null)
    .sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
  return dated[0] ?? null;
}
