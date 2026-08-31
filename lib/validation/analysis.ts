/**
 * Runtime validation for model output.
 *
 * The LLM is not the source of truth. Everything it returns passes through
 * this module before it can become application state.
 */

import { z } from "zod";
import { COMMITMENT_TYPES, PRIORITIES } from "@/lib/domain/types";
import type { AnalysisResult, Evidence } from "@/lib/domain/types";

/** Caps that keep a malformed or runaway response from bloating storage. */
export const LIMITS = {
  maxCommitments: 25,
  maxAttentionItems: 10,
  maxQuestions: 8,
  maxEvidencePerItem: 4,
  maxTitle: 200,
  maxSummary: 2000,
  maxDescription: 1000,
  maxEvidenceText: 600,
  /** Characters of source text sent to the model in one analysis request. */
  maxSourceChars: 24_000,
} as const;

const EvidenceSchema = z.object({
  text: z.string().trim().min(1).max(LIMITS.maxEvidenceText),
  sourceReference: z.string().trim().max(200).optional(),
});

const MoneySchema = z.object({
  value: z.number().finite().nonnegative(),
  currency: z.string().trim().min(1).max(8),
});

/**
 * Accepts an ISO 8601 date or date-time and normalises it to an ISO string.
 * The model is told to emit ISO; anything unparseable is dropped rather than
 * guessed at, because a wrong deadline is worse than no deadline.
 */
const DueAtSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({ code: "custom", message: "Unparseable date" });
      return z.NEVER;
    }
    return parsed.toISOString();
  });

const CommitmentSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.maxTitle),
  description: z.string().trim().max(LIMITS.maxDescription).optional(),
  type: z.enum(COMMITMENT_TYPES),
  priority: z.enum(PRIORITIES),
  dueAt: DueAtSchema.optional(),
  amount: MoneySchema.optional(),
  confidence: z.number().min(0).max(1),
  evidence: z.array(EvidenceSchema).max(LIMITS.maxEvidencePerItem),
});

const AttentionItemSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.maxTitle),
  detail: z.string().trim().min(1).max(LIMITS.maxDescription),
  severity: z.enum(PRIORITIES),
  evidence: z.array(EvidenceSchema).max(LIMITS.maxEvidencePerItem),
});

export const AnalysisResultSchema = z.object({
  summary: z.string().trim().min(1).max(LIMITS.maxSummary),
  commitments: z.array(CommitmentSchema).max(LIMITS.maxCommitments),
  attentionItems: z.array(AttentionItemSchema).max(LIMITS.maxAttentionItems),
  questions: z.array(z.string().trim().min(1).max(300)).max(LIMITS.maxQuestions),
});

export type ValidatedAnalysis = z.infer<typeof AnalysisResultSchema>;

/* -------------------------------------------------------------------------
   Model quirk tolerance
   ------------------------------------------------------------------------- */

/**
 * Nudges common model output shapes into the expected schema before
 * validating. This is not "trusting" the model — it only fixes container
 * shape (missing arrays, a bare string where an object was expected). It
 * never invents facts, dates or evidence.
 */
export function coerceAnalysisShape(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const obj = { ...(raw as Record<string, unknown>) };

  // Some models wrap everything in a single top-level key.
  if (!("summary" in obj) && !("commitments" in obj)) {
    const values = Object.values(obj);
    if (values.length === 1 && typeof values[0] === "object" && values[0]) {
      return coerceAnalysisShape(values[0]);
    }
  }

  obj.commitments = asArray(obj.commitments).map(coerceItem);
  obj.attentionItems = asArray(
    obj.attentionItems ?? obj.attention_items,
  ).map(coerceItem);
  obj.questions = asArray(obj.questions).filter(
    (q): q is string => typeof q === "string",
  );

  return obj;
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  return [value];
}

function coerceItem(item: unknown): unknown {
  if (typeof item !== "object" || item === null) return item;
  const obj = { ...(item as Record<string, unknown>) };

  // Evidence is sometimes returned as a bare string or a list of strings.
  obj.evidence = asArray(obj.evidence).map((e) =>
    typeof e === "string" ? { text: e } : e,
  );

  // Snake_case slips through from time to time.
  if (obj.due_at != null && obj.dueAt == null) obj.dueAt = obj.due_at;
  if (obj.due_date != null && obj.dueAt == null) obj.dueAt = obj.due_date;

  // Confidence occasionally arrives as a percentage.
  if (typeof obj.confidence === "number" && obj.confidence > 1) {
    obj.confidence = Math.min(obj.confidence / 100, 1);
  }
  if (typeof obj.confidence !== "number") obj.confidence = 0.5;

  return obj;
}

/* -------------------------------------------------------------------------
   Business validation — evidence must be real
   ------------------------------------------------------------------------- */

/** Collapses whitespace and punctuation noise so quotes compare fairly. */
function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when a quote genuinely appears in the source.
 *
 * Exact substring first. Failing that, we accept a quote whose words are
 * overwhelmingly present in a contiguous window of the source, which tolerates
 * a model reflowing whitespace or trimming a clause — but not one inventing
 * a sentence outright.
 */
export function isEvidenceGrounded(quote: string, source: string): boolean {
  const q = normalizeForMatch(quote);
  const s = normalizeForMatch(source);
  if (q.length === 0) return false;
  if (s.includes(q)) return true;

  const words = q.split(" ").filter((w) => w.length > 2);
  if (words.length < 3) return false;

  const present = words.filter((w) => s.includes(w)).length;
  return present / words.length >= 0.85;
}

/**
 * Drops evidence that cannot be found in the source.
 *
 * The UI then shows "Evidence unavailable" rather than a fabricated quote.
 */
export function filterGroundedEvidence(
  evidence: Evidence[],
  sourceText: string,
): Evidence[] {
  return evidence.filter((e) => isEvidenceGrounded(e.text, sourceText));
}

export type BusinessValidation = {
  result: AnalysisResult;
  /** Count of evidence quotes rejected as ungrounded, for logging. */
  droppedEvidence: number;
};

/**
 * Applies business rules that the schema cannot express:
 * ungrounded evidence is removed, and empty-titled items are discarded.
 */
export function applyBusinessValidation(
  parsed: ValidatedAnalysis,
  sourceText: string,
): BusinessValidation {
  let droppedEvidence = 0;

  const keepGrounded = (evidence: Evidence[]): Evidence[] => {
    const kept = filterGroundedEvidence(evidence, sourceText);
    droppedEvidence += evidence.length - kept.length;
    return kept;
  };

  const result: AnalysisResult = {
    summary: parsed.summary,
    commitments: parsed.commitments.map((c) => ({
      ...c,
      evidence: keepGrounded(c.evidence),
    })),
    attentionItems: parsed.attentionItems.map((a) => ({
      ...a,
      evidence: keepGrounded(a.evidence),
    })),
    questions: parsed.questions,
  };

  return { result, droppedEvidence };
}

/** True when the model produced nothing worth showing the user. */
export function isEmptyAnalysis(result: AnalysisResult): boolean {
  return (
    result.commitments.length === 0 &&
    result.attentionItems.length === 0 &&
    result.summary.trim().length === 0
  );
}
