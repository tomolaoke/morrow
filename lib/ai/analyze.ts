/**
 * Source analysis pipeline.
 *
 *   prompt -> model -> JSON -> schema validation -> business validation
 *
 * On a schema failure the model gets exactly one repair attempt with the
 * validation error fed back. A second failure becomes a typed error the UI
 * can explain, never a silent empty result.
 */

import "server-only";
import type { AiConfig } from "./config";
import { AiError, complete, type ChatTurn } from "./groq";
import {
  ANALYZE_PROMPT_VERSION,
  ANALYZE_SYSTEM_PROMPT,
  buildAnalyzeUserPrompt,
  buildRepairPrompt,
} from "./prompts/analyze-source";
import {
  AnalysisResultSchema,
  applyBusinessValidation,
  coerceAnalysisShape,
} from "@/lib/validation/analysis";
import type { AnalysisResult } from "@/lib/domain/types";

export type AnalyzeOutcome = {
  result: AnalysisResult;
  model: string;
  promptVersion: string;
  /** How many evidence quotes were rejected as ungrounded. */
  droppedEvidence: number;
  /** True when the first response failed validation and a repair was needed. */
  repaired: boolean;
};

export type AnalyzeInput = {
  title: string;
  content: string;
  config: AiConfig;
  now?: Date;
  signal?: AbortSignal;
};

/**
 * Strips markdown fences and surrounding prose that models add despite JSON
 * mode, then parses. Returns null when there is no JSON object at all.
 */
export function extractJsonObject(raw: string): unknown | null {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");

  try {
    return JSON.parse(text);
  } catch {
    // Fall back to the outermost braces, which handles a model that prefixed
    // or suffixed the object with commentary.
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

/** Condenses Zod issues into a short instruction the model can act on. */
function summarizeIssues(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "issues" in error &&
    Array.isArray((error as { issues: unknown[] }).issues)
  ) {
    const issues = (error as { issues: Array<{ path?: unknown[]; message?: string }> })
      .issues;
    return issues
      .slice(0, 5)
      .map((i) => `${(i.path ?? []).join(".") || "root"}: ${i.message ?? "invalid"}`)
      .join("; ");
  }
  return "Response was not valid JSON matching the required schema.";
}

export async function analyzeSource({
  title,
  content,
  config,
  now = new Date(),
  signal,
}: AnalyzeInput): Promise<AnalyzeOutcome> {
  const messages: ChatTurn[] = [
    { role: "system", content: ANALYZE_SYSTEM_PROMPT },
    {
      role: "user",
      content: buildAnalyzeUserPrompt({
        title,
        content,
        currentDate: now.toISOString().slice(0, 10),
      }),
    },
  ];

  let lastIssue = "";

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await complete({
      config,
      messages,
      temperature: config.analysisTemperature,
      maxTokens: config.maxAnalysisTokens,
      json: true,
      signal,
    });

    const json = extractJsonObject(raw);
    if (json === null) {
      lastIssue = "Response was not parseable JSON.";
    } else {
      const parsed = AnalysisResultSchema.safeParse(coerceAnalysisShape(json));
      if (parsed.success) {
        const { result, droppedEvidence } = applyBusinessValidation(
          parsed.data,
          content,
        );
        return {
          result,
          model: config.model,
          promptVersion: ANALYZE_PROMPT_VERSION,
          droppedEvidence,
          repaired: attempt > 0,
        };
      }
      lastIssue = summarizeIssues(parsed.error);
    }

    // Feed the failure back and let the model correct itself once.
    if (attempt === 0) {
      messages.push({ role: "assistant", content: raw });
      messages.push({ role: "user", content: buildRepairPrompt(lastIssue) });
    }
  }

  throw new AiError(
    "invalid_structure",
    `Model output failed validation after repair attempt: ${lastIssue}`,
  );
}
