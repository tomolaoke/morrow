import { describe, expect, it } from "vitest";
import { buildDailyInsight } from "@/lib/domain/insight";
import type { Workspace } from "@/lib/domain/queries";
import type { Commitment } from "@/lib/domain/types";

const NOW = new Date("2026-08-29T14:00:00");

function daysFromNow(days: number): string {
  const d = new Date(NOW);
  d.setDate(d.getDate() + days);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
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

describe("buildDailyInsight", () => {
  it("is calm and names the next deadline when nothing needs attention now", () => {
    const ws: Workspace = {
      sources: [],
      commitments: [commitment({ id: "c1", title: "Renew passport", dueAt: daysFromNow(5) })],
    };

    const insight = buildDailyInsight(ws, NOW);

    expect(insight.tone).toBe("calm");
    expect(insight.headline).toBe("Nothing needs you right now.");
    expect(insight.detail).toContain("Renew passport");
  });

  it("has no detail line when there is nothing upcoming either", () => {
    const insight = buildDailyInsight({ sources: [], commitments: [] }, NOW);
    expect(insight.detail).toBeNull();
  });

  it("is urgent and distinguishes overdue from due-today counts", () => {
    const ws: Workspace = {
      sources: [],
      commitments: [
        commitment({ id: "c1", dueAt: daysFromNow(-1) }),
        commitment({ id: "c2", dueAt: daysFromNow(-3) }),
        commitment({ id: "c3", dueAt: daysFromNow(0) }),
      ],
    };

    const insight = buildDailyInsight(ws, NOW);

    expect(insight.tone).toBe("urgent");
    expect(insight.headline).toContain("2 things are overdue");
    expect(insight.headline).toContain("1 more is due today");
  });

  it("uses singular phrasing for exactly one item", () => {
    const ws: Workspace = {
      sources: [],
      commitments: [commitment({ id: "c1", dueAt: daysFromNow(0) })],
    };

    expect(buildDailyInsight(ws, NOW).headline).toBe("1 thing needs attention today.");
  });

  it("sums overdue money only when every item shares one currency", () => {
    const ws: Workspace = {
      sources: [],
      commitments: [
        commitment({
          id: "c1",
          dueAt: daysFromNow(-1),
          amount: { value: 100, currency: "USD" },
        }),
        commitment({
          id: "c2",
          dueAt: daysFromNow(-2),
          amount: { value: 50, currency: "USD" },
        }),
      ],
    };

    const insight = buildDailyInsight(ws, NOW);
    expect(insight.detail).toContain("150");
    expect(insight.detail).toContain("overdue");
  });

  it("omits a money detail when overdue amounts are in mixed currencies", () => {
    // Summing across currencies without a real exchange rate would lie.
    const ws: Workspace = {
      sources: [],
      commitments: [
        commitment({
          id: "c1",
          dueAt: daysFromNow(-1),
          amount: { value: 100, currency: "USD" },
        }),
        commitment({
          id: "c2",
          dueAt: daysFromNow(-2),
          amount: { value: 5000, currency: "NGN" },
        }),
      ],
    };

    expect(buildDailyInsight(ws, NOW).detail).toBeNull();
  });

  it("ignores active-but-not-due items and snoozed items when counting", () => {
    const ws: Workspace = {
      sources: [],
      commitments: [
        commitment({ id: "c1", dueAt: daysFromNow(10) }),
        commitment({
          id: "c2",
          dueAt: daysFromNow(-5),
          status: "snoozed",
          snoozedUntil: daysFromNow(3),
        }),
      ],
    };

    const insight = buildDailyInsight(ws, NOW);
    expect(insight.tone).toBe("calm");
    expect(insight.headline).toBe("Nothing needs you right now.");
  });
});
