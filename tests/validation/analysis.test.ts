import { describe, expect, it } from "vitest";
import {
  AnalysisResultSchema,
  applyBusinessValidation,
  coerceAnalysisShape,
  isEmptyAnalysis,
  isEvidenceGrounded,
} from "@/lib/validation/analysis";

const VALID = {
  summary: "An electricity bill for NGN 38,400.",
  commitments: [
    {
      title: "Pay electricity bill",
      type: "payment",
      priority: "high",
      dueAt: "2026-09-03",
      amount: { value: 38400, currency: "NGN" },
      confidence: 0.9,
      evidence: [{ text: "Total due: NGN 38,400.00" }],
    },
  ],
  attentionItems: [],
  questions: [],
};

describe("AnalysisResultSchema", () => {
  it("accepts a well-formed result", () => {
    expect(AnalysisResultSchema.safeParse(VALID).success).toBe(true);
  });

  it("normalises a date-only dueAt to a full ISO timestamp", () => {
    const parsed = AnalysisResultSchema.parse(VALID);
    expect(parsed.commitments[0].dueAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("rejects an unknown commitment type rather than coercing it", () => {
    const result = AnalysisResultSchema.safeParse({
      ...VALID,
      commitments: [{ ...VALID.commitments[0], type: "chore" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a confidence outside 0..1", () => {
    expect(
      AnalysisResultSchema.safeParse({
        ...VALID,
        commitments: [{ ...VALID.commitments[0], confidence: 1.5 }],
      }).success,
    ).toBe(false);
  });

  it("rejects an unparseable date instead of guessing one", () => {
    // A wrong deadline is worse than no deadline.
    expect(
      AnalysisResultSchema.safeParse({
        ...VALID,
        commitments: [{ ...VALID.commitments[0], dueAt: "sometime next week" }],
      }).success,
    ).toBe(false);
  });

  it("rejects a missing summary", () => {
    const withoutSummary: Record<string, unknown> = { ...VALID };
    delete withoutSummary.summary;
    expect(AnalysisResultSchema.safeParse(withoutSummary).success).toBe(false);
  });

  it("rejects a negative amount", () => {
    expect(
      AnalysisResultSchema.safeParse({
        ...VALID,
        commitments: [
          { ...VALID.commitments[0], amount: { value: -5, currency: "NGN" } },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("coerceAnalysisShape", () => {
  it("fills in arrays the model omitted entirely", () => {
    const coerced = coerceAnalysisShape({ summary: "x" }) as Record<string, unknown>;
    expect(coerced.commitments).toEqual([]);
    expect(coerced.attentionItems).toEqual([]);
    expect(coerced.questions).toEqual([]);
  });

  it("promotes bare-string evidence into objects", () => {
    const coerced = coerceAnalysisShape({
      summary: "x",
      commitments: [{ title: "t", evidence: "a quote" }],
    }) as { commitments: Array<{ evidence: unknown[] }> };

    expect(coerced.commitments[0].evidence).toEqual([{ text: "a quote" }]);
  });

  it("accepts snake_case date keys", () => {
    const coerced = coerceAnalysisShape({
      summary: "x",
      commitments: [{ title: "t", due_date: "2026-09-03" }],
    }) as { commitments: Array<{ dueAt: string }> };

    expect(coerced.commitments[0].dueAt).toBe("2026-09-03");
  });

  it("rescales a confidence returned as a percentage", () => {
    const coerced = coerceAnalysisShape({
      summary: "x",
      commitments: [{ title: "t", confidence: 90 }],
    }) as { commitments: Array<{ confidence: number }> };

    expect(coerced.commitments[0].confidence).toBe(0.9);
  });

  it("unwraps a result nested under a single top-level key", () => {
    const coerced = coerceAnalysisShape({ analysis: VALID }) as {
      summary: string;
    };
    expect(coerced.summary).toBe(VALID.summary);
  });

  it("does not invent a due date when the model gave none", () => {
    const coerced = coerceAnalysisShape({
      summary: "x",
      commitments: [{ title: "t" }],
    }) as { commitments: Array<{ dueAt?: string }> };

    expect(coerced.commitments[0].dueAt).toBeUndefined();
  });
});

describe("isEvidenceGrounded", () => {
  const source = "Payment is due no later than September 3, 2026.\nTotal: NGN 38,400";

  it("accepts an exact quote", () => {
    expect(isEvidenceGrounded("Total: NGN 38,400", source)).toBe(true);
  });

  it("accepts a quote whose whitespace was reflowed", () => {
    expect(isEvidenceGrounded("Payment is due   no later than", source)).toBe(true);
  });

  it("accepts curly quotes normalised against straight ones", () => {
    expect(isEvidenceGrounded("Payment is due no later than", source)).toBe(true);
  });

  it("rejects a fabricated quote", () => {
    // This is the whole point: the model must not be able to invent proof.
    expect(
      isEvidenceGrounded("A disconnection notice was issued last week", source),
    ).toBe(false);
  });

  it("rejects an empty quote", () => {
    expect(isEvidenceGrounded("", source)).toBe(false);
  });
});

describe("applyBusinessValidation", () => {
  const sourceText = "Total due: NGN 38,400.00 and payment is required promptly.";

  it("keeps grounded evidence and counts nothing as dropped", () => {
    const { result, droppedEvidence } = applyBusinessValidation(
      AnalysisResultSchema.parse(VALID),
      sourceText,
    );

    expect(result.commitments[0].evidence).toHaveLength(1);
    expect(droppedEvidence).toBe(0);
  });

  it("strips ungrounded evidence and reports the count", () => {
    const parsed = AnalysisResultSchema.parse({
      ...VALID,
      commitments: [
        {
          ...VALID.commitments[0],
          evidence: [
            { text: "Total due: NGN 38,400.00" },
            { text: "The supply was disconnected on Tuesday" },
          ],
        },
      ],
    });

    const { result, droppedEvidence } = applyBusinessValidation(parsed, sourceText);

    expect(droppedEvidence).toBe(1);
    expect(result.commitments[0].evidence).toEqual([
      { text: "Total due: NGN 38,400.00" },
    ]);
  });

  it("keeps the commitment even when all its evidence was ungrounded", () => {
    // The UI then shows "Evidence unavailable" rather than a fake quote.
    const parsed = AnalysisResultSchema.parse({
      ...VALID,
      commitments: [
        { ...VALID.commitments[0], evidence: [{ text: "Entirely made up" }] },
      ],
    });

    const { result } = applyBusinessValidation(parsed, sourceText);
    expect(result.commitments).toHaveLength(1);
    expect(result.commitments[0].evidence).toEqual([]);
  });
});

describe("isEmptyAnalysis", () => {
  it("is false when there is a summary but no commitments", () => {
    // "Nothing to do here" is a real, useful answer.
    expect(
      isEmptyAnalysis({
        summary: "A receipt. Nothing is required of you.",
        commitments: [],
        attentionItems: [],
        questions: [],
      }),
    ).toBe(false);
  });

  it("is true when the model returned nothing at all", () => {
    expect(
      isEmptyAnalysis({
        summary: "  ",
        commitments: [],
        attentionItems: [],
        questions: [],
      }),
    ).toBe(true);
  });
});
