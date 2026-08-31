/**
 * Source construction and the analysis -> commitment conversion.
 *
 * This is the join between what the AI understood and what becomes real,
 * user-owned application state.
 */

import { newCommitmentId, newSourceId } from "@/lib/utils/id";
import type {
  AnalysisError,
  AnalysisResult,
  Commitment,
  ExtractionMethod,
  Source,
  SourceKind,
} from "./types";

/** Longest title we will derive before truncating. */
const MAX_DERIVED_TITLE = 72;

/**
 * Derives a readable title from pasted text.
 *
 * Uses the first non-empty line, since notices and invoices almost always
 * lead with their subject. Falls back to a dated label rather than an empty
 * string so a source is never unidentifiable in a list.
 */
export function deriveTitle(content: string, now: Date = new Date()): string {
  const firstLine = content
    .split("\n")
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .find((line) => line.length > 0);

  if (!firstLine) {
    return `Note from ${now.toLocaleDateString("en", {
      month: "short",
      day: "numeric",
    })}`;
  }

  if (firstLine.length <= MAX_DERIVED_TITLE) return firstLine;
  // Cut on a word boundary so titles do not end mid-word.
  const cut = firstLine.slice(0, MAX_DERIVED_TITLE);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export type CreateSourceInput = {
  content: string;
  title?: string;
  kind: SourceKind;
  fileName?: string;
  mimeType?: string;
  extractionMethod?: ExtractionMethod;
  now?: Date;
};

export function createSource({
  content,
  title,
  kind,
  fileName,
  mimeType,
  extractionMethod,
  now = new Date(),
}: CreateSourceInput): Source {
  const trimmed = content.trim();
  return {
    id: newSourceId(),
    title: title?.trim() || deriveTitle(trimmed, now),
    kind,
    fileName,
    mimeType,
    content: trimmed,
    charCount: trimmed.length,
    createdAt: now.toISOString(),
    analysis: { status: "not_analyzed" },
    extractionMethod,
  };
}

/**
 * Turns a validated AnalysisResult into persistable commitments.
 *
 * Every commitment is created "open" and carries its source id, so provenance
 * survives for the life of the record.
 */
export function commitmentsFromAnalysis(
  result: AnalysisResult,
  sourceId: string,
  now: Date = new Date(),
): Commitment[] {
  const timestamp = now.toISOString();

  return result.commitments.map((candidate) => ({
    ...candidate,
    id: newCommitmentId(),
    sourceId,
    status: "open" as const,
    createdAt: timestamp,
    updatedAt: timestamp,
  }));
}

/** Applies a successful analysis to a source record. */
export function applyAnalysis(
  source: Source,
  result: AnalysisResult,
  meta: { model: string; promptVersion: string },
  now: Date = new Date(),
): Source {
  return {
    ...source,
    analysis: {
      status: "analyzed",
      summary: result.summary,
      attentionItems: result.attentionItems,
      questions: result.questions,
      model: meta.model,
      promptVersion: meta.promptVersion,
      analyzedAt: now.toISOString(),
      error: undefined,
    },
  };
}

/** Marks a source as failed, preserving the reason for the UI to explain. */
export function applyAnalysisFailure(
  source: Source,
  error: AnalysisError,
): Source {
  return {
    ...source,
    analysis: { ...source.analysis, status: "failed", error },
  };
}

export function markAnalyzing(source: Source): Source {
  return {
    ...source,
    analysis: { ...source.analysis, status: "analyzing", error: undefined },
  };
}

/** Human-readable size for the source list. */
export function formatCharCount(count: number): string {
  if (count < 1000) return `${count} characters`;
  return `${(count / 1000).toFixed(1)}k characters`;
}

/**
 * False for a source whose file was accepted but could not be turned into
 * text (an image, a legacy office format). Callers use this to avoid
 * offering "Analyze" on a source with nothing to analyze, and to show an
 * honest explanation instead of a stalled "not analyzed yet" state.
 */
export function hasExtractableContent(source: Source): boolean {
  return source.content.trim().length > 0;
}
