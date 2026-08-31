/**
 * Shared route-handler helpers: one error envelope, one logging convention.
 */

import "server-only";
import { AiError } from "@/lib/ai/groq";
import type { AnalysisErrorCode } from "@/lib/domain/types";

export function errorResponse(
  code: AnalysisErrorCode,
  message: string,
  status: number,
  headers?: HeadersInit,
): Response {
  return Response.json({ error: { code, message } }, { status, headers });
}

/** Messages written for the person using Morrow, not for a developer. */
const USER_MESSAGES: Record<AnalysisErrorCode, string> = {
  missing_api_key:
    "Morrow's AI is not configured on this deployment. Your text was not sent anywhere and nothing was lost.",
  provider_unavailable:
    "The AI service did not respond. Your content is safe — try analyzing again in a moment.",
  rate_limited:
    "Too many requests in a short time. Wait a moment, then try again. Nothing was lost.",
  invalid_structure:
    "The AI returned a response Morrow could not read reliably, so nothing was saved. Try again, or shorten the text.",
  empty_result:
    "The AI returned nothing usable. Your content is unchanged — try again.",
  content_too_large:
    "That content is too long to analyze in one go. Split it into smaller pieces.",
  network: "Could not reach the AI service. Check the connection and try again.",
  unknown: "Something failed while analyzing. Your content was preserved — try again.",
};

const STATUS_FOR_CODE: Record<AnalysisErrorCode, number> = {
  missing_api_key: 503,
  provider_unavailable: 502,
  rate_limited: 429,
  invalid_structure: 502,
  empty_result: 502,
  content_too_large: 413,
  network: 502,
  unknown: 500,
};

/**
 * Turns any thrown value into a safe response.
 *
 * Provider text and stack traces stay in the server log; the client only ever
 * receives one of the vetted messages above.
 */
export function handleRouteError(error: unknown, route: string): Response {
  const code: AnalysisErrorCode = error instanceof AiError ? error.code : "unknown";
  logAiFailure(route, code, error);
  return errorResponse(code, USER_MESSAGES[code], STATUS_FOR_CODE[code]);
}

export function userMessageFor(code: AnalysisErrorCode): string {
  return USER_MESSAGES[code];
}

/**
 * Logs a failure without leaking user content.
 *
 * Only the route, our own error code and the error's own message are logged.
 * Document text and prompts are never written to logs.
 */
export function logAiFailure(
  route: string,
  code: AnalysisErrorCode,
  error: unknown,
): void {
  const detail =
    error instanceof Error ? error.message : "non-error thrown value";
  console.error(
    JSON.stringify({
      event: "ai_failure",
      route,
      code,
      detail: detail.slice(0, 500),
      at: new Date().toISOString(),
    }),
  );
}

/** Structured success logging, again with no user content. */
export function logAiSuccess(
  route: string,
  fields: Record<string, string | number | boolean>,
): void {
  console.info(
    JSON.stringify({ event: "ai_success", route, ...fields, at: new Date().toISOString() }),
  );
}
