/**
 * Minimal OCR.space client.
 *
 * Dependency-free for the same reason lib/ai/groq.ts is: the surface needed
 * is one endpoint, a multipart upload in, a JSON result out.
 *
 * OCR.space's free tier: 500 requests/day per IP, images and PDFs, no card
 * required. See https://ocr.space/ocrapi for current limits — they are not
 * hardcoded here beyond the file-size guard in app/api/extract/route.ts,
 * which is Morrow's own 5MB cap and already runs before this is called.
 */

import "server-only";
import type { OcrConfig } from "./config";

export type OcrOutcome =
  | { ok: true; text: string }
  /** A real answer from the provider: "no text found", not a failure. */
  | { ok: false; reason: string; retryable: false }
  /** Network/timeout/5xx — worth telling the user "try again" rather than
      "paste the text instead", since a retry might actually work. */
  | { ok: false; reason: string; retryable: true };

type OcrSpaceResponse = {
  ParsedResults?: Array<{ ParsedText?: string; ErrorMessage?: string | string[] }>;
  IsErroredOnProcessing?: boolean;
  ErrorMessage?: string | string[];
  OCRExitCode?: number;
};

function firstMessage(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export async function runOcr(
  config: OcrConfig,
  file: File,
  signal?: AbortSignal,
): Promise<OcrOutcome> {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("apikey", config.apiKey);
  // Engine 2 is OCR.space's better-accuracy engine for photographed
  // documents (vs. the legacy default); it is included in the free tier.
  form.append("OCREngine", "2");
  form.append("scale", "true");
  form.append("detectOrientation", "true");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  const combined = signal
    ? mergeSignals(signal, controller.signal)
    : controller.signal;

  let response: Response;
  try {
    response = await fetch(config.endpoint, {
      method: "POST",
      body: form,
      signal: combined,
    });
  } catch (error) {
    clearTimeout(timeout);
    const timedOut = error instanceof Error && error.name === "AbortError";
    return {
      ok: false,
      reason: timedOut
        ? "The OCR request timed out."
        : "Could not reach the OCR provider.",
      retryable: true,
    };
  }
  clearTimeout(timeout);

  if (!response.ok) {
    return {
      ok: false,
      reason: `OCR provider returned ${response.status}.`,
      retryable: response.status >= 500 || response.status === 429,
    };
  }

  let data: OcrSpaceResponse;
  try {
    data = await response.json();
  } catch {
    return { ok: false, reason: "OCR provider returned an unreadable response.", retryable: true };
  }

  if (data.IsErroredOnProcessing) {
    return {
      ok: false,
      reason: firstMessage(data.ErrorMessage) ?? "OCR could not process that image.",
      retryable: false,
    };
  }

  const text = (data.ParsedResults ?? [])
    .map((result) => result.ParsedText ?? "")
    .join("\n\n")
    .trim();

  if (text.length === 0) {
    return {
      ok: false,
      reason: "No readable text was found in that image.",
      retryable: false,
    };
  }

  return { ok: true, text };
}

function mergeSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  if (typeof AbortSignal.any === "function") return AbortSignal.any([a, b]);
  // Fallback for older runtimes: b (the timeout) already aborts on its own;
  // a stopping first is the rare case, so racing is an acceptable trade.
  return a.aborted ? a : b;
}
