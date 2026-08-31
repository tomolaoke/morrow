import { describe, expect, it } from "vitest";
import { detectIntent, planToolCalls, selectChatContext } from "@/lib/ai/context";
import { executeTool } from "@/lib/ai/tools";
import type { Workspace } from "@/lib/domain/queries";
import type { Commitment, Source } from "@/lib/domain/types";

const NOW = new Date("2026-08-29T14:00:00");

function daysFromNow(days: number): string {
  const d = new Date(NOW);
  d.setDate(d.getDate() + days);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

function source(id: string, title: string, content = "body text"): Source {
  return {
    id,
    title,
    kind: "text",
    content,
    charCount: content.length,
    createdAt: NOW.toISOString(),
    analysis: { status: "analyzed", summary: `Summary of ${title}` },
  };
}

function commitment(overrides: Partial<Commitment>): Commitment {
  return {
    id: "c",
    sourceId: "s1",
    title: "Something",
    type: "task",
    priority: "medium",
    confidence: 0.8,
    evidence: [],
    status: "open",
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

const WORKSPACE: Workspace = {
  sources: [
    source("s1", "Electricity statement", "Total due NGN 38,400 electricity"),
    source("s2", "Employment offer", "Notice period and salary terms"),
  ],
  commitments: [
    commitment({ id: "c1", title: "Pay electricity bill", type: "payment", dueAt: daysFromNow(-1), amount: { value: 38400, currency: "NGN" } }),
    commitment({ id: "c2", title: "Review contract", sourceId: "s2", type: "review", dueAt: daysFromNow(4) }),
    commitment({ id: "c3", title: "Old thing", status: "completed", dueAt: daysFromNow(-9) }),
  ],
};

describe("detectIntent", () => {
  it.each([
    ["What payments do I have outstanding?", "payments"],
    ["What needs my attention today?", "today"],
    ["Which deadlines are coming up?", "deadlines"],
    ["What did Morrow find in my latest document?", "latest_source"],
    ["Tell me about the electricity statement", "search"],
    ["hi", "overview"],
  ])("routes %j to %s", (question, expected) => {
    expect(detectIntent(question)).toBe(expected);
  });
});

describe("planToolCalls", () => {
  it("plans only read-only tools", () => {
    for (const intent of ["today", "deadlines", "payments", "search", "overview"] as const) {
      const calls = planToolCalls(intent, "anything");
      expect(calls.length).toBeGreaterThan(0);
      // There is no mutation tool in the registry at all, by design.
      expect(calls.some((c) => c.name.startsWith("create") || c.name.startsWith("complete"))).toBe(false);
    }
  });
});

describe("executeTool", () => {
  it("getTodayActions returns overdue and due-today items only", () => {
    const result = executeTool({ name: "getTodayActions" }, WORKSPACE, NOW);
    expect(result.commitments.map((c) => c.id)).toEqual(["c1"]);
  });

  it("getOpenPayments finds money-bearing commitments", () => {
    const result = executeTool({ name: "getOpenPayments" }, WORKSPACE, NOW);
    expect(result.commitments.map((c) => c.id)).toEqual(["c1"]);
  });

  it("getSource returns the source with its commitments", () => {
    const result = executeTool({ name: "getSource", sourceId: "s2" }, WORKSPACE, NOW);
    expect(result.sources.map((s) => s.id)).toEqual(["s2"]);
    expect(result.commitments.map((c) => c.id)).toEqual(["c2"]);
  });

  it("returns empty rather than throwing for a missing source", () => {
    const result = executeTool({ name: "getSource", sourceId: "nope" }, WORKSPACE, NOW);
    expect(result.sources).toEqual([]);
  });

  it("searchSources requires every term to match", () => {
    expect(
      executeTool({ name: "searchSources", query: "electricity" }, WORKSPACE, NOW)
        .sources.map((s) => s.id),
    ).toEqual(["s1"]);

    expect(
      executeTool(
        { name: "searchSources", query: "electricity spaceship" },
        WORKSPACE,
        NOW,
      ).sources,
    ).toEqual([]);
  });
});

describe("selectChatContext", () => {
  it("sends a slice, not the whole workspace", () => {
    const { payload } = selectChatContext({
      workspace: WORKSPACE,
      question: "What payments do I have outstanding?",
      now: NOW,
    });

    expect(payload.intent).toBe("payments");
    expect(payload.commitments).toHaveLength(1);
    // The unrelated contract review is not shipped for a payments question.
    expect(payload.commitments.map((c) => c.id)).not.toContain("c2");
  });

  it("never includes raw source content when a summary exists", () => {
    const { payload } = selectChatContext({
      workspace: WORKSPACE,
      question: "Tell me about the electricity statement",
      now: NOW,
    });

    for (const s of payload.sources) {
      expect(s.excerpt).toBeUndefined();
      expect(s.summary).not.toBe("");
    }
  });

  it("resolves due dates into labels so the model never recomputes them", () => {
    const { payload } = selectChatContext({
      workspace: WORKSPACE,
      question: "What needs attention today?",
      now: NOW,
    });

    const overdue = payload.commitments.find((c) => c.id === "c1");
    expect(overdue?.dueLabel).toBe("Yesterday");
    expect(overdue?.bucket).toBe("overdue");
  });

  it("carries real totals so the assistant can be accurate about scale", () => {
    const { payload } = selectChatContext({
      workspace: WORKSPACE,
      question: "hello",
      now: NOW,
    });

    expect(payload.stats.sources).toBe(2);
    expect(payload.stats.completed).toBe(1);
  });

  it("focuses a specific source when asked from its page", () => {
    const { payload, intent } = selectChatContext({
      workspace: WORKSPACE,
      question: "summarize this",
      focusedSourceId: "s2",
      now: NOW,
    });

    expect(intent).toBe("specific_source");
    expect(payload.sources.map((s) => s.id)).toEqual(["s2"]);
  });

  it("produces a valid payload for an empty workspace", () => {
    const { payload } = selectChatContext({
      workspace: { sources: [], commitments: [] },
      question: "what do I need to do?",
      now: NOW,
    });

    expect(payload.commitments).toEqual([]);
    expect(payload.stats.active).toBe(0);
  });
});
