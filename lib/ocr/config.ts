/**
 * OCR provider configuration.
 *
 * Server-only, mirroring lib/ai/config.ts: the key must never reach the
 * browser, so there is no NEXT_PUBLIC_ variable for it.
 */

import "server-only";

export const OCR_SPACE_ENDPOINT = "https://api.ocr.space/parse/image";

export type OcrConfig = {
  apiKey: string;
  endpoint: string;
  requestTimeoutMs: number;
};

export function hasOcrApiKey(): boolean {
  return Boolean(process.env.OCR_SPACE_API_KEY?.trim());
}

/**
 * Returns the config, or null when no key is configured.
 *
 * Callers treat "no key" as a normal, expected state — an image upload with
 * OCR unconfigured is captured successfully and explained honestly, the same
 * shape as any other unextractable file. See getAiConfig() for the same
 * pattern applied to Groq.
 */
export function getOcrConfig(): OcrConfig | null {
  const apiKey = process.env.OCR_SPACE_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    apiKey,
    endpoint: OCR_SPACE_ENDPOINT,
    requestTimeoutMs: 25_000,
  };
}
