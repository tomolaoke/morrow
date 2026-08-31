/**
 * POST /api/analyze
 *
 * Text in, validated structured analysis out. Stateless: nothing about the
 * request is stored server-side.
 */

import { analyzeSource } from "@/lib/ai/analyze";
import { getAiConfig } from "@/lib/ai/config";
import {
  errorResponse,
  handleRouteError,
  logAiSuccess,
  userMessageFor,
} from "@/lib/api/responses";
import { clientKey, rateLimit } from "@/lib/api/rate-limit";
import { isEmptyAnalysis } from "@/lib/validation/analysis";
import { AnalyzeRequestSchema } from "@/lib/validation/requests";

export const runtime = "nodejs";
/** Analysis is per-request and must never be cached or statically evaluated. */
export const dynamic = "force-dynamic";

const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

export async function POST(request: Request): Promise<Response> {
  const limit = rateLimit(clientKey(request, "analyze"), RATE_LIMIT, RATE_WINDOW_MS);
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

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    const tooLong = parsed.error.issues.some((i) => i.code === "too_big");
    return tooLong
      ? errorResponse("content_too_large", userMessageFor("content_too_large"), 413)
      : errorResponse("unknown", "That request was missing a title or content.", 400);
  }

  try {
    const outcome = await analyzeSource({
      title: parsed.data.title,
      content: parsed.data.content,
      config,
      signal: request.signal,
    });

    if (isEmptyAnalysis(outcome.result)) {
      return errorResponse("empty_result", userMessageFor("empty_result"), 502);
    }

    // Counts only — never the content itself.
    logAiSuccess("analyze", {
      model: outcome.model,
      commitments: outcome.result.commitments.length,
      attentionItems: outcome.result.attentionItems.length,
      droppedEvidence: outcome.droppedEvidence,
      repaired: outcome.repaired,
      chars: parsed.data.content.length,
    });

    return Response.json({
      result: outcome.result,
      model: outcome.model,
      promptVersion: outcome.promptVersion,
    });
  } catch (error) {
    return handleRouteError(error, "analyze");
  }
}
