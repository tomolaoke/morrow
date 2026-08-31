import { describe, expect, it } from "vitest";
import {
  applyAnalysis,
  applyAnalysisFailure,
  commitmentsFromAnalysis,
  createSource,
  deriveTitle,
  markAnalyzing,
} from "@/lib/domain/sources";
import type { AnalysisResult } from "@/lib/domain/types";

const NOW = new Date("2026-08-29T14:00:00");

const ANALYSIS: AnalysisResult = {
  summary: "A bill.",
  commitments: [
    {
      title: "Pay the bill",
      type: "payment",
      priority: "high",
      dueAt: "2026-09-03T12:00:00.000Z",
      amount: { value: 100, currency: "NGN" },
      confidence: 0.9,
      evidence: [{ text: "Total: NGN 100" }],
    },
    {
      title: "File the receipt",
      type: "task",
      priority: "low",
      confidence: 0.4,
      evidence: [],
    },
  ],
  attentionItems: [
    { title: "Late fee", detail: "5%", severity: "medium", evidence: [] },
  ],
  questions: ["Which account?"],
};

describe("deriveTitle", () => {
  it("uses the first non-empty line", () => {
    expect(deriveTitle("\n\nElectricity bill\nTotal: 100", NOW)).toBe(
      "Electricity bill",
    );
  });

  it("strips markdown heading markers", () => {
    expect(deriveTitle("## Invoice MR-0142", NOW)).toBe("Invoice MR-0142");
  });

  it("truncates on a word boundary", () => {
    const long = `${"word ".repeat(40)}end`;
    const title = deriveTitle(long, NOW);

    expect(title.length).toBeLessThanOrEqual(74);
    expect(title.endsWith("…")).toBe(true);
    expect(title).not.toMatch(/wo…$/); // not cut mid-word
  });

  it("falls back to a dated label rather than an empty title", () => {
    expect(deriveTitle("   \n\n  ", NOW)).toMatch(/^Note from /);
  });
});

describe("createSource", () => {
  it("trims content and records an accurate character count", () => {
    const source = createSource({
      content: "  hello world  ",
      kind: "text",
      now: NOW,
    });

    expect(source.content).toBe("hello world");
    expect(source.charCount).toBe(11);
  });

  it("starts unanalyzed", () => {
    expect(createSource({ content: "x", kind: "text", now: NOW }).analysis.status).toBe(
      "not_analyzed",
    );
  });

  it("prefers an explicit title over a derived one", () => {
    const source = createSource({
      content: "First line",
      title: "My title",
      kind: "text",
      now: NOW,
    });
    expect(source.title).toBe("My title");
  });

  it("gives each source a unique id", () => {
    const a = createSource({ content: "x", kind: "text", now: NOW });
    const b = createSource({ content: "x", kind: "text", now: NOW });
    expect(a.id).not.toBe(b.id);
  });
});

describe("commitmentsFromAnalysis", () => {
  it("creates one open commitment per extracted item", () => {
    const commitments = commitmentsFromAnalysis(ANALYSIS, "src_1", NOW);

    expect(commitments).toHaveLength(2);
    expect(commitments.every((c) => c.status === "open")).toBe(true);
  });

  it("attaches the source id to every commitment so provenance survives", () => {
    const commitments = commitmentsFromAnalysis(ANALYSIS, "src_1", NOW);
    expect(commitments.every((c) => c.sourceId === "src_1")).toBe(true);
  });

  it("preserves the extracted fields exactly", () => {
    const [payment] = commitmentsFromAnalysis(ANALYSIS, "src_1", NOW);

    expect(payment.title).toBe("Pay the bill");
    expect(payment.amount).toEqual({ value: 100, currency: "NGN" });
    expect(payment.dueAt).toBe("2026-09-03T12:00:00.000Z");
    expect(payment.evidence).toEqual([{ text: "Total: NGN 100" }]);
  });

  it("keeps an undated commitment undated rather than inventing a date", () => {
    const [, task] = commitmentsFromAnalysis(ANALYSIS, "src_1", NOW);
    expect(task.dueAt).toBeUndefined();
  });

  it("gives each commitment a distinct id", () => {
    const ids = commitmentsFromAnalysis(ANALYSIS, "src_1", NOW).map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("returns nothing when the analysis found nothing actionable", () => {
    expect(
      commitmentsFromAnalysis(
        { summary: "Nothing to do.", commitments: [], attentionItems: [], questions: [] },
        "src_1",
        NOW,
      ),
    ).toEqual([]);
  });
});

describe("applyAnalysis", () => {
  const source = createSource({ content: "Total: NGN 100", kind: "text", now: NOW });

  it("stores the summary, attention items and provenance metadata", () => {
    const analyzed = applyAnalysis(
      source,
      ANALYSIS,
      { model: "test-model", promptVersion: "analyze-source@1" },
      NOW,
    );

    expect(analyzed.analysis.status).toBe("analyzed");
    expect(analyzed.analysis.summary).toBe("A bill.");
    expect(analyzed.analysis.attentionItems).toHaveLength(1);
    expect(analyzed.analysis.model).toBe("test-model");
    expect(analyzed.analysis.promptVersion).toBe("analyze-source@1");
  });

  it("clears a previous error on a successful re-analysis", () => {
    const failed = applyAnalysisFailure(source, {
      code: "network",
      message: "offline",
    });
    const recovered = applyAnalysis(
      failed,
      ANALYSIS,
      { model: "m", promptVersion: "p" },
      NOW,
    );

    expect(recovered.analysis.error).toBeUndefined();
  });

  it("never alters the original content", () => {
    const analyzed = applyAnalysis(
      source,
      ANALYSIS,
      { model: "m", promptVersion: "p" },
      NOW,
    );
    expect(analyzed.content).toBe(source.content);
  });
});

describe("applyAnalysisFailure", () => {
  it("records the failure while keeping the source intact", () => {
    const source = createSource({ content: "text", kind: "text", now: NOW });
    const failed = applyAnalysisFailure(source, {
      code: "rate_limited",
      message: "Too many requests",
    });

    expect(failed.analysis.status).toBe("failed");
    expect(failed.analysis.error?.code).toBe("rate_limited");
    expect(failed.content).toBe("text");
  });
});

describe("markAnalyzing", () => {
  it("clears any stale error so the UI does not show it mid-retry", () => {
    const source = applyAnalysisFailure(
      createSource({ content: "x", kind: "text", now: NOW }),
      { code: "network", message: "offline" },
    );

    const analyzing = markAnalyzing(source);
    expect(analyzing.analysis.status).toBe("analyzing");
    expect(analyzing.analysis.error).toBeUndefined();
  });
});
