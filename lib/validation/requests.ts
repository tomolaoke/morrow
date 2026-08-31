/**
 * Validation for everything crossing the network boundary into the server.
 * No route handler reads `req.json()` without passing it through here.
 */

import { z } from "zod";
import { COMMITMENT_TYPES, PRIORITIES } from "@/lib/domain/types";

/** Upper bounds on a single request. Also enforced by the UI, but never trusted from it. */
export const REQUEST_LIMITS = {
  maxContentChars: 24_000,
  maxTitleChars: 200,
  maxFileBytes: 5 * 1024 * 1024,
  maxChatMessages: 20,
  maxChatMessageChars: 4_000,
  /** Cap on the serialised workspace slice a chat request may carry. */
  maxContextChars: 12_000,
} as const;

export const AnalyzeRequestSchema = z.object({
  title: z.string().trim().min(1).max(REQUEST_LIMITS.maxTitleChars),
  content: z.string().min(1).max(REQUEST_LIMITS.maxContentChars),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

/* -------------------------------------------------------------------------
   Chat
   ------------------------------------------------------------------------- */

const ChatTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(REQUEST_LIMITS.maxChatMessageChars),
});

/**
 * The workspace slice the client selected as relevant.
 *
 * This is a projection, not the raw workspace: content bodies are excluded and
 * only the fields the assistant needs to answer are carried.
 */
const ContextCommitmentSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(REQUEST_LIMITS.maxTitleChars),
  type: z.enum(COMMITMENT_TYPES),
  priority: z.enum(PRIORITIES),
  status: z.string().max(32),
  bucket: z.string().max(32),
  dueLabel: z.string().max(64),
  amount: z.string().max(64).nullable(),
  sourceTitle: z.string().max(REQUEST_LIMITS.maxTitleChars),
});

const ContextSourceSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(REQUEST_LIMITS.maxTitleChars),
  createdLabel: z.string().max(64),
  summary: z.string().max(2000),
  excerpt: z.string().max(2000).optional(),
});

export const ChatContextSchema = z.object({
  /** Which selector rule fired, echoed back for transparency in the UI. */
  intent: z.string().max(64),
  today: z.string().max(64),
  stats: z.object({
    needsAttention: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
    upcoming: z.number().int().nonnegative(),
    completed: z.number().int().nonnegative(),
    sources: z.number().int().nonnegative(),
  }),
  commitments: z.array(ContextCommitmentSchema).max(30),
  sources: z.array(ContextSourceSchema).max(8),
});

export type ChatContextPayload = z.infer<typeof ChatContextSchema>;

export const ChatRequestSchema = z
  .object({
    messages: z.array(ChatTurnSchema).min(1).max(REQUEST_LIMITS.maxChatMessages),
    context: ChatContextSchema,
  })
  .refine(
    (body) => JSON.stringify(body.context).length <= REQUEST_LIMITS.maxContextChars,
    {
      message: "Context payload too large",
      path: ["context"],
    },
  );

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

/* -------------------------------------------------------------------------
   File extraction
   ------------------------------------------------------------------------- */

/**
 * Formats Morrow can turn into real text content.
 *
 * "Accepting a file" and "extracting its content" are different problems.
 * This list is only the formats with a genuine extraction path. Anything
 * else that looks like a reasonable document (see UPLOADABLE_EXTRA_EXTENSIONS
 * below) is still accepted as a source — see classifyFile.
 */
export const SUPPORTED_FILE_TYPES = [
  { ext: ".txt", mime: "text/plain", label: "Plain text" },
  { ext: ".md", mime: "text/markdown", label: "Markdown" },
  { ext: ".csv", mime: "text/csv", label: "CSV" },
  { ext: ".json", mime: "application/json", label: "JSON" },
  { ext: ".xml", mime: "application/xml", label: "XML" },
  { ext: ".html", mime: "text/html", label: "HTML" },
  { ext: ".pdf", mime: "application/pdf", label: "PDF" },
  { ext: ".docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", label: "Word (.docx)" },
  { ext: ".xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", label: "Excel (.xlsx)" },
  { ext: ".xls", mime: "application/vnd.ms-excel", label: "Excel (.xls)" },
] as const;

/**
 * Formats Morrow will accept and store as a source, but cannot yet turn into
 * text — legacy/proprietary office formats, HEIC/HEIF photos (a real image
 * format OCR.space's API doesn't accept — see IMAGE_EXTENSIONS below for the
 * formats it does), and anything else not in SUPPORTED_FILE_TYPES that isn't
 * audio/video. The upload succeeds and the source is kept; the UI says
 * extraction is unavailable rather than pretending the AI read it.
 *
 * This list exists for the UI hint text and the `accept` attribute — it is
 * not the boundary that decides what gets rejected. classifyFile() accepts
 * anything that isn't audio/video, matching the "upload anything reasonable,
 * extract what's realistic, say so honestly about the rest" architecture.
 */
export const ACCEPTED_UNEXTRACTABLE_EXTENSIONS = [
  ".doc",
  ".ppt",
  ".pptx",
  ".odt",
  ".rtf",
  ".svg",
  // HEIC/HEIF: real photos (the default format on recent iPhones), but not
  // a format OCR.space's API accepts — routing these to OCR would just be a
  // wasted call that always fails. Kept unextractable rather than silently
  // mis-routed; the upload still succeeds and is explained honestly.
  ".heic",
  ".heif",
] as const;

/**
 * Photographed and scanned documents — bills, receipts, screenshots. These
 * are captured exactly like any other file, but the extraction path is OCR
 * rather than a text parser, and it depends on OCR_SPACE_API_KEY being
 * configured (see lib/ocr/config.ts). Kept as its own kind rather than
 * folded into "unextractable" so the route and the UI can be honest about
 * *why* an image has no text yet, and so a configured key changes real
 * behaviour without a schema change.
 */
export const IMAGE_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".bmp",
  ".tiff",
] as const;

/**
 * No `accept` restriction beyond excluding audio/video: the file picker
 * should not filter out a format Morrow will happily accept and store, even
 * if it can't read it yet. Audio/video are excluded here as a courtesy —
 * the server is the real gatekeeper, since `accept` is a hint a browser can
 * ignore.
 */
export const ACCEPTED_FILE_ACCEPT_ATTR = "*/*";

export type FileKind =
  | "text"
  | "pdf"
  | "docx"
  | "spreadsheet"
  | "image"
  | "unextractable";

const TEXT_EXTENSIONS = [".txt", ".md", ".markdown", ".csv", ".json", ".xml", ".html", ".htm"];
const SPREADSHEET_EXTENSIONS = [".xlsx", ".xls"];

/** The one real boundary: Morrow has no reasonable way to accept these at all. */
const AUDIO_VIDEO_EXTENSIONS = [
  ".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".oga", ".wma",
  ".mp4", ".mov", ".avi", ".mkv", ".webm", ".wmv", ".flv", ".m4v", ".mpeg", ".mpg",
];

/**
 * Classifies an upload by extension, falling back to MIME type.
 * Extension wins because browsers report inconsistent MIME types for
 * several of these (.md and .json in particular).
 *
 * Returns null only for audio/video — the one category Morrow has no
 * reasonable way to accept at all. Everything else is accepted: either with
 * a real extraction path ("text"/"pdf"/"docx"/"spreadsheet"/"image"), or as
 * "unextractable" — captured as a source, read honestly reported as
 * unavailable rather than silently dropped or falsely rejected.
 *
 * "image" is a real extraction path only when OCR_SPACE_API_KEY is set (see
 * lib/ocr/config.ts) — classifyFile itself has no way to know that and does
 * not need to: /api/extract checks the config and falls back to the same
 * honest "not available" response an unconfigured OCR key would produce
 * either way.
 */
export function classifyFile(
  fileName: string,
  mimeType: string,
): FileKind | null {
  const lower = fileName.toLowerCase();

  if (AUDIO_VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext))) return null;
  if (mimeType.startsWith("audio/") || mimeType.startsWith("video/")) return null;

  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".docx")) return "docx";
  if (SPREADSHEET_EXTENSIONS.some((ext) => lower.endsWith(ext))) return "spreadsheet";
  if (TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext))) return "text";
  if (IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext))) return "image";

  if (mimeType === "application/pdf") return "pdf";
  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (mimeType.startsWith("text/") || mimeType === "application/json") return "text";
  if (
    mimeType.startsWith("image/") &&
    mimeType !== "image/heic" &&
    mimeType !== "image/heif"
  ) {
    return "image";
  }

  // Anything else — images, legacy office formats, archives, formats Morrow
  // has never heard of — is still accepted as a source. Extraction is
  // reported as unavailable rather than the upload being refused.
  return "unextractable";
}
