/**
 * Typed browser-side client for Morrow's own API routes.
 *
 * Every failure is normalised into an AnalysisError so the UI can render a
 * specific, actionable message rather than a generic failure.
 */

import type { AnalysisError, AnalysisErrorCode, AnalysisResult } from "@/lib/domain/types";
import type { ChatContextPayload } from "@/lib/validation/requests";

export type ApiErrorBody = { error: { code: AnalysisErrorCode; message: string } };

/** A failure that already carries a user-facing explanation. */
export class ApiError extends Error {
  readonly code: AnalysisErrorCode;

  constructor(code: AnalysisErrorCode, message: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }

  toAnalysisError(): AnalysisError {
    return { code: this.code, message: this.message };
  }
}

/** Reads our error envelope, falling back to a status-derived message. */
async function toApiError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorBody>;
    if (body.error?.code && body.error?.message) {
      return new ApiError(body.error.code, body.error.message);
    }
  } catch {
    // Non-JSON error body (a proxy or platform error page).
  }

  if (response.status === 429) {
    return new ApiError("rate_limited", "Too many requests. Wait a moment and try again.");
  }
  if (response.status >= 500) {
    return new ApiError("provider_unavailable", "Morrow's server could not complete the request.");
  }
  return new ApiError("unknown", `Request failed with status ${response.status}.`);
}

/** Converts a thrown fetch/network failure into an ApiError. */
function toNetworkError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof DOMException && error.name === "AbortError") throw error;
  return new ApiError(
    "network",
    "Could not reach Morrow. Check your connection and try again.",
  );
}

/* -------------------------------------------------------------------------
   Analysis
   ------------------------------------------------------------------------- */

export type AnalyzeResponse = {
  result: AnalysisResult;
  model: string;
  promptVersion: string;
};

export async function requestAnalysis(
  input: { title: string; content: string },
  signal?: AbortSignal,
): Promise<AnalyzeResponse> {
  let response: Response;
  try {
    response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal,
    });
  } catch (error) {
    throw toNetworkError(error);
  }

  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as AnalyzeResponse;
}

/* -------------------------------------------------------------------------
   File extraction
   ------------------------------------------------------------------------- */

export type ExtractResponse = {
  text: string;
  title: string;
  /** Pages read, for PDFs. Absent for other formats. */
  pages?: number;
  /** False when the file was accepted but has no text extraction path yet. */
  extracted: boolean;
  /** Human-readable explanation, present when extracted is false. */
  reason?: string;
  /**
   * How `text` was obtained. Only ever "ocr" today — present so the caller
   * can mark the resulting Source's provenance. A parsed PDF/DOCX/XLSX omits
   * this rather than sending "parser": the direct-parse formats are the
   * default and don't need a label; OCR is the one path where the text is an
   * interpretation of an image rather than a direct read, which is exactly
   * what the provenance badge exists to flag.
   */
  method?: "ocr";
};

export async function requestExtraction(
  file: File,
  signal?: AbortSignal,
): Promise<ExtractResponse> {
  const form = new FormData();
  form.append("file", file);

  let response: Response;
  try {
    response = await fetch("/api/extract", { method: "POST", body: form, signal });
  } catch (error) {
    throw toNetworkError(error);
  }

  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as ExtractResponse;
}

/* -------------------------------------------------------------------------
   Chat streaming
   ------------------------------------------------------------------------- */

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type StreamChatInput = {
  messages: ChatTurn[];
  context: ChatContextPayload;
  signal: AbortSignal;
  /** Called for each token delta as it arrives. */
  onToken: (delta: string) => void;
};

/**
 * Streams an assistant reply, invoking `onToken` per delta.
 *
 * Resolves when the stream ends normally. When the caller aborts, the
 * AbortError propagates so the caller can keep the partial text it already
 * received rather than discarding the turn.
 */
export async function streamChat({
  messages,
  context,
  signal,
  onToken,
}: StreamChatInput): Promise<void> {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, context }),
      signal,
    });
  } catch (error) {
    throw toNetworkError(error);
  }

  if (!response.ok) throw await toApiError(response);
  if (!response.body) {
    throw new ApiError("provider_unavailable", "Morrow returned an empty response.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  // Abort has to be raced explicitly rather than relied on implicitly. A
  // pending read() is not guaranteed to settle the instant the signal fires,
  // so without this a Stop could sit waiting on the next token before the
  // partial answer is committed.
  const aborted = new Promise<never>((_, reject) => {
    const fail = () =>
      reject(new DOMException("Stream aborted by the user", "AbortError"));
    if (signal.aborted) fail();
    else signal.addEventListener("abort", fail, { once: true });
  });
  // The race leaves this rejection unobserved on the happy path.
  aborted.catch(() => {});

  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf("\n\n");
        handleFrame(frame, onToken);
      }
    }
  } finally {
    // Cancel so stopping generation actually closes the connection instead
    // of leaving the route streaming into a reader nobody is draining.
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function handleFrame(frame: string, onToken: (delta: string) => void): void {
  for (const line of frame.split("\n")) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;

    try {
      const parsed = JSON.parse(data) as
        | { type: "token"; value: string }
        | { type: "error"; code: AnalysisErrorCode; message: string };

      if (parsed.type === "token") onToken(parsed.value);
      // An error frame mid-stream means the provider failed after we already
      // committed to a 200; surface it so partial text keeps its explanation.
      else if (parsed.type === "error") {
        throw new ApiError(parsed.code, parsed.message);
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      // Malformed frame: skip rather than aborting a working stream.
    }
  }
}
