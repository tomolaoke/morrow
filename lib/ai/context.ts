/**
 * Chat context selection.
 *
 * The workspace lives in the user's browser, so the server cannot query it.
 * Selection therefore runs client-side: this module decides which small slice
 * of the workspace is relevant to a question and builds the payload that gets
 * sent. The whole workspace is never transmitted.
 *
 * Selection is deterministic keyword routing over the tool layer. A vector
 * store would be premature for a personal workspace of this size, costs money,
 * and would be far harder to explain or debug.
 */

import { formatAmount } from "@/lib/domain/commitments";
import {
  formatAbsoluteDate,
  formatDueDate,
  getTemporalBucket,
} from "@/lib/domain/dates";
import {
  getSourceById,
  getWorkspaceStats,
  type Workspace,
} from "@/lib/domain/queries";
import type { ChatContextPayload } from "@/lib/validation/requests";
import { executeTools, type ToolCall } from "./tools";

/** Which selection rule fired. Surfaced in the UI so the user can see why. */
export type ChatIntent =
  | "today"
  | "deadlines"
  | "payments"
  | "latest_source"
  | "specific_source"
  | "search"
  | "overview";

export const INTENT_LABELS: Record<ChatIntent, string> = {
  today: "what needs attention today",
  deadlines: "upcoming deadlines",
  payments: "outstanding payments",
  latest_source: "your most recent source",
  specific_source: "a specific source",
  search: "a keyword search of your workspace",
  overview: "an overview of your workspace",
};

const RULES: Array<{ intent: ChatIntent; pattern: RegExp }> = [
  { intent: "payments", pattern: /\b(pay|paid|payment|owe|owing|bill|invoice|amount|cost|money|outstanding)\b/i },
  { intent: "today", pattern: /\b(today|now|urgent|overdue|attention|right now|priorit)/i },
  { intent: "deadlines", pattern: /\b(deadline|due|upcoming|this week|next week|soon|coming up|expire|renew)\b/i },
  { intent: "latest_source", pattern: /\b(latest|last|recent|newest|just (added|uploaded)|my (latest|last) (document|file|source))\b/i },
];

/** Classifies a question into the selection rule that should run. */
export function detectIntent(question: string): ChatIntent {
  for (const rule of RULES) {
    if (rule.pattern.test(question)) return rule.intent;
  }
  // Anything with substantive words is treated as a search; a bare "hi" is not.
  return hasSearchableTerms(question) ? "search" : "overview";
}

const STOPWORDS = new Set([
  "what", "when", "which", "where", "why", "how", "who", "the", "and", "for",
  "are", "was", "were", "have", "has", "had", "did", "does", "can", "you",
  "your", "yours", "with", "from", "about", "that", "this", "these", "those",
  "there", "then", "than", "into", "any", "all", "some", "please", "tell",
  "show", "give", "list", "morrow", "need", "needs", "should", "would",
]);

function hasSearchableTerms(question: string): boolean {
  return question
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .some((w) => w.length >= 4 && !STOPWORDS.has(w));
}

/** Maps an intent to the read-only tool calls that gather its context. */
export function planToolCalls(
  intent: ChatIntent,
  question: string,
  sourceId?: string,
): ToolCall[] {
  switch (intent) {
    case "today":
      return [{ name: "getTodayActions" }, { name: "getUpcomingDeadlines", limit: 5 }];

    case "deadlines":
      return [{ name: "getUpcomingDeadlines", limit: 10 }, { name: "getTodayActions" }];

    case "payments":
      return [{ name: "getOpenPayments" }];

    case "latest_source":
      return [{ name: "getRecentSources", limit: 2 }];

    case "specific_source":
      return sourceId
        ? [{ name: "getSource", sourceId }]
        : [{ name: "getRecentSources", limit: 2 }];

    case "search":
      return [
        { name: "searchCommitments", query: question },
        { name: "searchSources", query: question, limit: 2 },
        // Today's actions are cheap and almost always useful grounding.
        { name: "getTodayActions" },
      ];

    case "overview":
      return [{ name: "getTodayActions" }, { name: "getRecentSources", limit: 2 }];
  }
}

export type SelectContextInput = {
  workspace: Workspace;
  question: string;
  /** Set when the user asked from a specific source's page. */
  focusedSourceId?: string;
  now?: Date;
};

export type SelectedContext = {
  payload: ChatContextPayload;
  intent: ChatIntent;
};

/** Hard caps so a large workspace can never blow up the request. */
const MAX_COMMITMENTS = 25;
const MAX_SOURCES = 4;
const MAX_EXCERPT_CHARS = 900;

export function selectChatContext({
  workspace,
  question,
  focusedSourceId,
  now = new Date(),
}: SelectContextInput): SelectedContext {
  const intent = focusedSourceId ? "specific_source" : detectIntent(question);
  const calls = planToolCalls(intent, question, focusedSourceId);
  const { commitments, sources } = executeTools(calls, workspace, now);

  const stats = getWorkspaceStats(workspace, now);

  const payload: ChatContextPayload = {
    intent,
    today: formatAbsoluteDate(now.toISOString()),
    stats: {
      needsAttention: stats.needsAttention,
      active: stats.active,
      upcoming: stats.upcoming,
      completed: stats.completed,
      sources: stats.sources,
    },
    commitments: commitments.slice(0, MAX_COMMITMENTS).map((c) => ({
      id: c.id,
      title: c.title,
      type: c.type,
      priority: c.priority,
      status: c.status,
      bucket: getTemporalBucket(c, now),
      dueLabel: formatDueDate(c.dueAt, now),
      amount: formatAmount(c.amount),
      sourceTitle: getSourceById(workspace, c.sourceId)?.title ?? "Unknown source",
    })),
    sources: sources.slice(0, MAX_SOURCES).map((s) => ({
      id: s.id,
      title: s.title,
      createdLabel: formatAbsoluteDate(s.createdAt),
      summary: s.analysis.summary ?? "",
      // Raw text only when there is no summary to stand in for it, so we
      // are not shipping document bodies to the provider unnecessarily.
      excerpt: s.analysis.summary
        ? undefined
        : s.content.slice(0, MAX_EXCERPT_CHARS),
    })),
  };

  return { payload, intent };
}
