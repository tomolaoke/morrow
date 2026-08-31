/**
 * POST /api/chat
 *
 * Streams a Morrow reply grounded in the workspace slice the client selected.
 * Real provider token streaming — no simulated typing anywhere in this path.
 */

import { getAiConfig } from "@/lib/ai/config";
import { AiError, streamCompletion, type ChatTurn } from "@/lib/ai/groq";
import {
  buildContextBlock,
  CHAT_SYSTEM_PROMPT,
} from "@/lib/ai/prompts/chat-system";
import { clientKey, rateLimit } from "@/lib/api/rate-limit";
import {
  errorResponse,
  logAiFailure,
  userMessageFor,
} from "@/lib/api/responses";
import { ChatRequestSchema } from "@/lib/validation/requests";
import type { AnalysisErrorCode } from "@/lib/domain/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;

export async function POST(request: Request): Promise<Response> {
  const limit = rateLimit(clientKey(request, "chat"), RATE_LIMIT, RATE_WINDOW_MS);
  if (!limit.allowed) {
    return errorResponse("rate_limited", userMessageFor("rate_limited"), 429, {
      "Retry-After": String(limit.retryAfter),
    });
  }

  const config = getAiConfig();
  if (!config) {
    return errorResponse("missing_api_key", userMessageFor("missing_api_key"), 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("unknown", "Request body was not valid JSON.", 400);
  }

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "unknown",
      "That message could not be sent — it was too long or malformed.",
      400,
    );
  }

  const messages: ChatTurn[] = [
    { role: "system", content: CHAT_SYSTEM_PROMPT },
    { role: "system", content: buildContextBlock(parsed.data.context) },
    ...parsed.data.messages,
  ];

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        for await (const delta of streamCompletion({
          config,
          messages,
          temperature: config.chatTemperature,
          maxTokens: config.maxChatTokens,
          // The caller's signal aborts the upstream request when the user
          // presses Stop, so we do not keep burning provider tokens.
          signal: request.signal,
        })) {
          send({ type: "token", value: delta });
        }

        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch (error) {
        // The user stopped generation: close quietly, the client already has
        // its partial text and treats it as a preserved answer.
        if (request.signal.aborted) {
          controller.close();
          return;
        }

        const code: AnalysisErrorCode =
          error instanceof AiError ? error.code : "unknown";
        logAiFailure("chat", code, error);

        // Headers are already sent, so the failure has to travel in-band.
        send({ type: "error", code, message: userMessageFor(code) });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed by the abort path above.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Stops proxies (notably nginx) buffering the stream into one chunk.
      "X-Accel-Buffering": "no",
    },
  });
}
