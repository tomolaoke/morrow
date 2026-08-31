/**
 * Core Morrow domain types.
 *
 * The fundamental unit is the Commitment: something a person must do, pay,
 * decide or follow up on, which emerged from a Source.
 */

export const COMMITMENT_TYPES = [
  "task",
  "deadline",
  "payment",
  "follow_up",
  "decision",
  "appointment",
  "renewal",
  "review",
] as const;

export type CommitmentType = (typeof COMMITMENT_TYPES)[number];

export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const COMMITMENT_STATUSES = [
  "open",
  "completed",
  "snoozed",
  "dismissed",
] as const;
export type CommitmentStatus = (typeof COMMITMENT_STATUSES)[number];

/** A verbatim quote from the source that justifies an AI conclusion. */
export type Evidence = {
  /** Must be text the model found in the source. Never fabricated. */
  text: string;
  /** Optional human-readable locator, e.g. "paragraph 3". */
  sourceReference?: string;
};

export type Money = {
  value: number;
  /** ISO 4217 where the source made it determinable, else the raw symbol. */
  currency: string;
};

export type Commitment = {
  id: string;
  sourceId: string;
  title: string;
  description?: string;
  type: CommitmentType;
  priority: Priority;
  /** ISO 8601. Absent when the source gave no date — never guessed. */
  dueAt?: string;
  amount?: Money;
  /** Model's own 0..1 confidence. Surfaced to the user, never hidden. */
  confidence: number;
  evidence: Evidence[];
  status: CommitmentStatus;
  /** ISO 8601. Set when status is "snoozed". */
  snoozedUntil?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
};

export type AttentionItem = {
  title: string;
  detail: string;
  severity: Priority;
  evidence: Evidence[];
};

export type AnalysisStatus =
  | "not_analyzed"
  | "analyzing"
  | "analyzed"
  | "failed";

export type AnalysisErrorCode =
  | "missing_api_key"
  | "provider_unavailable"
  | "rate_limited"
  | "invalid_structure"
  | "empty_result"
  | "content_too_large"
  | "network"
  | "unknown";

export type AnalysisError = {
  code: AnalysisErrorCode;
  message: string;
};

export type SourceAnalysis = {
  status: AnalysisStatus;
  summary?: string;
  attentionItems?: AttentionItem[];
  questions?: string[];
  /** Which model and prompt produced this, for reproducibility. */
  model?: string;
  promptVersion?: string;
  analyzedAt?: string;
  error?: AnalysisError;
};

export type SourceKind = "text" | "file";

/**
 * How `content` was obtained, when it matters. Absent for pasted text and
 * directly-parsed files (PDF/DOCX/XLSX/plain text) — those are a direct
 * read, which is the default and needs no label.
 *
 * "ocr" means the text is OCR's interpretation of a photographed or scanned
 * image, not a direct read of the document. Evidence grounding still checks
 * every AI quote against this text and will pass a quote that OCR itself
 * misread — grounding proves the model didn't invent the quote, not that the
 * quote matches what the original document actually said. `extractionMethod`
 * is what lets the UI flag that gap honestly instead of presenting an
 * OCR-sourced figure with the same confidence as a direct PDF read.
 */
export type ExtractionMethod = "ocr";

export type Source = {
  id: string;
  title: string;
  kind: SourceKind;
  fileName?: string;
  mimeType?: string;
  /** Plain-text content. Files are reduced to text before storage. */
  content: string;
  charCount: number;
  createdAt: string;
  analysis: SourceAnalysis;
  extractionMethod?: ExtractionMethod;
};

/** The AI's structured output for one source, after validation. */
export type AnalysisResult = {
  summary: string;
  commitments: Array<
    Omit<
      Commitment,
      | "id"
      | "sourceId"
      | "status"
      | "createdAt"
      | "updatedAt"
      | "completedAt"
      | "snoozedUntil"
    >
  >;
  attentionItems: AttentionItem[];
  questions: string[];
};

/* -------------------------------------------------------------------------
   Chat
   ------------------------------------------------------------------------- */

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  /** True when the user stopped generation mid-stream. */
  stopped?: boolean;
  /** Which workspace records informed this answer, for provenance. */
  references?: ChatReference[];
  error?: string;
};

export type ChatReference = {
  kind: "source" | "commitment";
  id: string;
  label: string;
};

/* -------------------------------------------------------------------------
   Community workflows
   ------------------------------------------------------------------------- */

export type WorkflowStep = {
  title: string;
  note?: string;
};

export type Workflow = {
  id: string;
  title: string;
  description: string;
  category: string;
  steps: WorkflowStep[];
  /** "morrow" for bundled templates, "you" for ones the user published. */
  author: string;
  createdAt: string;
  builtIn: boolean;
};
