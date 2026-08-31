/**
 * POST /api/extract
 *
 * Turns an uploaded file into plain text. Runs server-side because document
 * parsing is a Node concern and we do not want these parsers in the client
 * bundle.
 *
 * The file is read into memory, converted, and discarded. Nothing is written
 * to disk or stored.
 *
 * Upload acceptance and content extraction are treated as separate problems:
 * a broad set of ordinary document formats is accepted (see
 * lib/validation/requests.ts), but only formats with a real extraction path
 * produce text. Anything else is stored as a source with an honest
 * "extraction unavailable" response rather than pretending the AI read it.
 */

import { extractText, getDocumentProxy } from "unpdf";
import * as mammoth from "mammoth";
import * as XLSX from "xlsx";
import { errorResponse } from "@/lib/api/responses";
import { clientKey, rateLimit } from "@/lib/api/rate-limit";
import { getOcrConfig } from "@/lib/ocr/config";
import { runOcr } from "@/lib/ocr/client";
import { classifyFile, REQUEST_LIMITS } from "@/lib/validation/requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;

export async function POST(request: Request): Promise<Response> {
  const limit = rateLimit(clientKey(request, "extract"), RATE_LIMIT, RATE_WINDOW_MS);
  if (!limit.allowed) {
    return errorResponse(
      "rate_limited",
      "Too many uploads in a short time. Wait a moment and try again.",
      429,
      { "Retry-After": String(limit.retryAfter) },
    );
  }

  let file: File | null = null;
  try {
    const form = await request.formData();
    const candidate = form.get("file");
    if (candidate instanceof File) file = candidate;
  } catch {
    return errorResponse("unknown", "That upload could not be read. Try again.", 400);
  }

  if (!file) {
    return errorResponse("unknown", "No file was included in the upload.", 400);
  }

  if (file.size === 0) {
    return errorResponse("unknown", "That file is empty, so there is nothing to analyze.", 400);
  }

  if (file.size > REQUEST_LIMITS.maxFileBytes) {
    const mb = (REQUEST_LIMITS.maxFileBytes / 1024 / 1024).toFixed(0);
    return errorResponse(
      "content_too_large",
      `That file is larger than ${mb}MB. Try a smaller file, or paste the relevant section as text.`,
      413,
    );
  }

  const kind = classifyFile(file.name, file.type);
  if (!kind) {
    return errorResponse(
      "unknown",
      "Morrow cannot accept that file type. Audio and video are out of scope for now — try a document, spreadsheet, image or plain text, or paste the content instead.",
      415,
    );
  }

  const title = file.name.replace(/\.[^.]+$/, "");

  // Accepted, but no extraction path exists yet (images, legacy/proprietary
  // office formats). This is success, not an error: the upload is kept, the
  // limitation is stated honestly.
  if (kind === "unextractable") {
    return Response.json({
      text: "",
      title,
      extracted: false,
      reason:
        "Content extraction isn't currently available for this file type. The file was still captured as a source.",
    });
  }

  try {
    const buffer = await file.arrayBuffer();

    switch (kind) {
      case "text": {
        const text = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
        return respondWithText(text, title);
      }

      case "pdf": {
        const pdf = await getDocumentProxy(new Uint8Array(buffer));
        const { text, totalPages } = await extractText(pdf, { mergePages: true });
        return respondWithText(text, title, { pages: totalPages });
      }

      case "docx": {
        const { value } = await mammoth.extractRawText({
          buffer: Buffer.from(buffer),
        });
        return respondWithText(value, title);
      }

      case "spreadsheet": {
        const workbook = XLSX.read(buffer, { type: "buffer" });
        const text = spreadsheetToText(workbook);
        return respondWithText(text, title);
      }

      case "image": {
        const ocrConfig = getOcrConfig();

        // No key configured: the same honest "captured, not readable yet"
        // shape as an unextractable file, worded for images specifically —
        // this is the state Morrow ships in without OCR_SPACE_API_KEY set.
        if (!ocrConfig) {
          return Response.json({
            text: "",
            title,
            extracted: false,
            reason:
              "Morrow can read photographed documents once an OCR key is configured. The file was still captured as a source — paste the text instead for now.",
          });
        }

        const outcome = await runOcr(ocrConfig, file);

        if (!outcome.ok) {
          // A transient provider failure (timeout, 5xx, rate limit) is worth
          // retrying, so it becomes a real error the client's retry affordance
          // can act on — not a silent "no text found".
          if (outcome.retryable) {
            console.error(
              JSON.stringify({
                event: "ocr_failure",
                detail: outcome.reason,
                at: new Date().toISOString(),
              }),
            );
            return errorResponse(
              "provider_unavailable",
              "Morrow could not reach the OCR provider just now. Try again in a moment.",
              502,
            );
          }

          // A real answer from the provider ("no text found", "unreadable
          // image") — the file is still captured, same as any other
          // unextractable upload.
          return Response.json({
            text: "",
            title,
            extracted: false,
            reason: `${outcome.reason} The file was still captured as a source — paste the text instead, or try a clearer photo.`,
          });
        }

        return respondWithText(outcome.text, title, { method: "ocr" });
      }
    }
  } catch (error) {
    // Log the shape of the failure, never the file contents.
    console.error(
      JSON.stringify({
        event: "extract_failure",
        kind,
        detail: error instanceof Error ? error.message.slice(0, 300) : "unknown",
        at: new Date().toISOString(),
      }),
    );
    return errorResponse(
      "unknown",
      "Morrow could not read that file. It may be corrupted, scanned, image-only or password protected. Try pasting the text instead.",
      422,
    );
  }
}

/**
 * Renders every sheet as a simple delimited table in reading order.
 * Good enough for an LLM to interpret; not a spreadsheet formula engine.
 */
function spreadsheetToText(workbook: XLSX.WorkBook): string {
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    if (csv.trim().length === 0) continue;
    parts.push(workbook.SheetNames.length > 1 ? `Sheet: ${sheetName}\n${csv}` : csv);
  }
  return parts.join("\n\n");
}

/** Normalises whitespace and rejects files that yielded no readable text. */
function respondWithText(
  raw: string,
  title: string,
  extra: { pages?: number; method?: "ocr" } = {},
): Response {
  const text = raw.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  if (text.length === 0) {
    return errorResponse(
      "unknown",
      "No readable text was found in that file.",
      422,
    );
  }

  const truncated = text.length > REQUEST_LIMITS.maxContentChars;

  return Response.json({
    text: truncated ? text.slice(0, REQUEST_LIMITS.maxContentChars) : text,
    title,
    extracted: true,
    ...(extra.pages !== undefined ? { pages: extra.pages } : {}),
    ...(extra.method !== undefined ? { method: extra.method } : {}),
    ...(truncated ? { truncated: true } : {}),
  });
}
