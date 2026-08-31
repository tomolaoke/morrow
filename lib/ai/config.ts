/**
 * AI provider configuration.
 *
 * Server-only. Nothing here may be imported from a client component — the
 * API key must never reach the browser, so there is no NEXT_PUBLIC_ variable
 * anywhere in this file by design.
 */

import "server-only";

export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

/**
 * Groq's free tier carries several models. `llama-3.3-70b-versatile` is the
 * default because it handles JSON-mode structured extraction reliably at no
 * cost. Override with GROQ_MODEL without touching code.
 */
const DEFAULT_MODEL = "llama-3.3-70b-versatile";

export type AiConfig = {
  apiKey: string;
  model: string;
  baseUrl: string;
  /** Low temperature: extraction should be reproducible, not creative. */
  analysisTemperature: number;
  chatTemperature: number;
  maxAnalysisTokens: number;
  maxChatTokens: number;
  requestTimeoutMs: number;
};

export function getModelName(): string {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
}

export function hasApiKey(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

/**
 * Returns the config, or null when no key is configured.
 *
 * Callers surface a specific "not configured" state to the user rather than a
 * generic failure, so a reviewer running without a key understands why.
 */
export function getAiConfig(): AiConfig | null {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    apiKey,
    model: getModelName(),
    baseUrl: process.env.GROQ_BASE_URL?.trim() || GROQ_BASE_URL,
    analysisTemperature: 0.1,
    chatTemperature: 0.4,
    maxAnalysisTokens: 4096,
    maxChatTokens: 1536,
    requestTimeoutMs: 60_000,
  };
}
