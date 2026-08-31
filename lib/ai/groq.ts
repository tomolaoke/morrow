/**
 * Minimal Groq client over the OpenAI-compatible REST API.
 *
 * Deliberately dependency-free: the surface we need is two endpoints, and a
 * vendor SDK would add weight without adding capability.
 */

import "server-only";
import type { AiConfig } from "./config";
import type { AnalysisErrorCode } from "@/lib/domain/types";

export type ChatTurn = {
  role: "system" | "user" | "assistant";
  content: string;
};

/** A failure that already knows how it should be described to a user. */
export class AiError extends Error {
  readonly code: AnalysisErrorCode;
  readonly status?: number;

  constructor(code: AnalysisErrorCode, message: string, status?: number) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.status = status;
  }
}

/** Maps provider HTTP statuses onto our own error vocabulary. */
function codeForStatus(status: number): AnalysisErrorCode {
  if (status === 401 || status === 403) return "missing_api_key";
  if (status === 429) return "rate_limited";
  if (status === 413) return "content_too_large";
  if (status >= 500) return "provider_unavailable";
  return "unknown";
}

type RequestOptions = {
  config: AiConfig;
  messages: ChatTurn[];
  temperature: number;
  maxTokens: number;
  /** Ask the provider to constrain output to a JSON object. */
  json?: boolean;
  signal?: AbortSignal;
};

function buildBody(opts: RequestOptions, stream: boolean) {
  return JSON.stringify({
    model: opts.config.model,
    messages: opts.messages,
    temperature: opts.temperature,
    max_tokens: opts.maxTokens,
    stream,
    ...(opts.json ? { response_format: { type: "json_object" } } : {}),
  });
}

/**
 * Links the caller's abort signal to a fresh controller and arms a
 * time-to-first-response timer, so a hung provider cannot pin a serverless
 * function open until the platform kills it.
 *
 * `clearTimer` is called once headers arrive. The abort link stays attached
 * for the lifetime of the request so a caller aborting mid-stream still tears
 * the connection down; `detach` releases it when the request is finished.
 */
function linkAbort(
  signal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; clearTimer: () => void; detach: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(
    () =>
      controller.abort(
        new AiError("provider_unavailable", "Request timed out"),
      ),
    timeoutMs,
  );

  const onAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort);
  }

  return {
    signal: controller.signal,
    clearTimer: () => clearTimeout(timer),
    detach: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    },
  };
}

type PostResult = {
  response: Response;
  /** Must be called once the caller is done with the response body. */
  detach: () => void;
};

async function post(
  opts: RequestOptions,
  stream: boolean,
): Promise<PostResult> {
  const { signal, clearTimer, detach } = linkAbort(
    opts.signal,
    opts.config.requestTimeoutMs,
  );

  let response: Response;
  try {
    response = await fetch(`${opts.config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: buildBody(opts, stream),
      signal,
    });
  } catch (error) {
    detach();
    if (error instanceof AiError) throw error;
    if (opts.signal?.aborted) throw error; // caller cancelled; not our failure
    throw new AiError("network", "Could not reach the AI provider");
  }

  // Headers are in, so the provider is alive; the rest is bounded by
  // max_tokens and the caller's own signal.
  clearTimer();

  if (!response.ok) {
    detach();
    // Read the body for logs, but never surface provider text to the user.
    const detail = await response.text().catch(() => "");
    throw new AiError(
      codeForStatus(response.status),
      `Provider returned ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ""}`,
      response.status,
    );
  }

  return { response, detach };
}

/** One non-streaming completion. Returns the assistant's message content. */
export async function complete(opts: RequestOptions): Promise<string> {
  const { response, detach } = await post(opts, false);
  try {
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.trim().length === 0) {
      throw new AiError("empty_result", "Provider returned no content");
    }
    return content;
  } finally {
    detach();
  }
}

/**
 * Streams assistant text as it is generated.
 *
 * Yields raw token deltas. Real provider streaming — nothing here is timed
 * or simulated.
 */
export async function* streamCompletion(
  opts: RequestOptions,
): AsyncGenerator<string, void, unknown> {
  const { response, detach } = await post(opts, true);
  if (!response.body) {
    detach();
    throw new AiError("provider_unavailable", "Provider returned no stream");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // SSE frames are separated by a blank line; a frame may span chunks.
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf("\n\n");

        const delta = parseFrame(frame);
        if (delta === DONE) return;
        if (delta) yield delta;
      }
    }
  } finally {
    // Cancelling through the reader tears the connection down when the
    // client stops generation mid-stream, rather than leaking a half-read
    // body until the provider gives up.
    await reader.cancel().catch(() => {});
    reader.releaseLock();
    detach();
  }
}

const DONE = Symbol("done");

function parseFrame(frame: string): string | typeof DONE | null {
  for (const line of frame.split("\n")) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (data === "[DONE]") return DONE;
    if (!data) continue;

    try {
      const parsed = JSON.parse(data) as {
        choices?: Array<{ delta?: { content?: string } }>;
      };
      const content = parsed.choices?.[0]?.delta?.content;
      if (typeof content === "string" && content.length > 0) return content;
    } catch {
      // A partial or malformed frame is skipped rather than killing the
      // stream; the next frame usually carries the same content forward.
    }
  }
  return null;
}
