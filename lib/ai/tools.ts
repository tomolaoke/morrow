/**
 * AI tool layer.
 *
 * Definitions are separated from execution, and execution is separated from
 * the data layer: a tool may only call `lib/domain/queries`, which reads an
 * already-loaded workspace object. The model never reaches storage.
 *
 * Every MVP tool is READ-ONLY. There is deliberately no completeAction or
 * createAction tool, which makes it structurally impossible for the model to
 * claim it changed application state.
 */

import {
  getCommitmentsForSource,
  getOpenPayments,
  getRecentSources,
  getSourceById,
  getTodayActions,
  getUpcomingDeadlines,
  searchCommitments,
  searchSources,
  type Workspace,
} from "@/lib/domain/queries";
import type { Commitment, Source } from "@/lib/domain/types";

export type ToolName =
  | "getTodayActions"
  | "getUpcomingDeadlines"
  | "getOpenPayments"
  | "getRecentSources"
  | "searchSources"
  | "searchCommitments"
  | "getSource";

export type ToolDefinition = {
  name: ToolName;
  description: string;
  /** Whether the tool can modify state. All MVP tools are false. */
  mutates: false;
};

export const TOOL_DEFINITIONS: readonly ToolDefinition[] = [
  {
    name: "getTodayActions",
    description: "Commitments that are overdue or due today.",
    mutates: false,
  },
  {
    name: "getUpcomingDeadlines",
    description: "Dated commitments still ahead, soonest first.",
    mutates: false,
  },
  {
    name: "getOpenPayments",
    description: "Active commitments that involve money.",
    mutates: false,
  },
  {
    name: "getRecentSources",
    description: "Most recently captured sources.",
    mutates: false,
  },
  {
    name: "searchSources",
    description: "Keyword search across source titles, summaries and content.",
    mutates: false,
  },
  {
    name: "searchCommitments",
    description: "Keyword search across commitment titles and descriptions.",
    mutates: false,
  },
  {
    name: "getSource",
    description: "A single source and the commitments extracted from it.",
    mutates: false,
  },
] as const;

export type ToolCall =
  | { name: "getTodayActions" }
  | { name: "getUpcomingDeadlines"; limit?: number }
  | { name: "getOpenPayments" }
  | { name: "getRecentSources"; limit?: number }
  | { name: "searchSources"; query: string; limit?: number }
  | { name: "searchCommitments"; query: string; limit?: number }
  | { name: "getSource"; sourceId: string };

export type ToolResult = {
  commitments: Commitment[];
  sources: Source[];
};

const EMPTY: ToolResult = { commitments: [], sources: [] };

/**
 * Executes one read-only tool against a workspace snapshot.
 *
 * Pure and synchronous, which makes the whole context pipeline unit-testable
 * without a network, a database or a model.
 */
export function executeTool(
  call: ToolCall,
  workspace: Workspace,
  now: Date = new Date(),
): ToolResult {
  switch (call.name) {
    case "getTodayActions":
      return { ...EMPTY, commitments: getTodayActions(workspace, now) };

    case "getUpcomingDeadlines":
      return {
        ...EMPTY,
        commitments: getUpcomingDeadlines(workspace, now, call.limit ?? 10),
      };

    case "getOpenPayments":
      return { ...EMPTY, commitments: getOpenPayments(workspace, now) };

    case "getRecentSources":
      return { ...EMPTY, sources: getRecentSources(workspace, call.limit ?? 3) };

    case "searchSources": {
      const sources = searchSources(workspace, call.query, call.limit ?? 3);
      // Carry each match's commitments so the assistant can answer
      // "what came out of this?" without a second round trip.
      const commitments = sources.flatMap((s) =>
        getCommitmentsForSource(workspace, s.id),
      );
      return { sources, commitments };
    }

    case "searchCommitments":
      return {
        ...EMPTY,
        commitments: searchCommitments(workspace, call.query, call.limit ?? 8),
      };

    case "getSource": {
      const source = getSourceById(workspace, call.sourceId);
      if (!source) return EMPTY;
      return {
        sources: [source],
        commitments: getCommitmentsForSource(workspace, source.id),
      };
    }
  }
}

/** Runs several tools and merges their results, de-duplicating by id. */
export function executeTools(
  calls: ToolCall[],
  workspace: Workspace,
  now: Date = new Date(),
): ToolResult {
  const commitments = new Map<string, Commitment>();
  const sources = new Map<string, Source>();

  for (const call of calls) {
    const result = executeTool(call, workspace, now);
    for (const c of result.commitments) commitments.set(c.id, c);
    for (const s of result.sources) sources.set(s.id, s);
  }

  return {
    commitments: [...commitments.values()],
    sources: [...sources.values()],
  };
}
