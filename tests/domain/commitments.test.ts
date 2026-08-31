import { describe, expect, it } from "vitest";
import {
  completeCommitment,
  compareByUrgency,
  dismissCommitment,
  formatAmount,
  groupByTemporalBucket,
  isActive,
  isResting,
  needsAttentionNow,
  reopenCommitment,
  snoozeCommitment,
  sortByUrgency,
} from "@/lib/domain/commitments";
import type { Commitment } from "@/lib/domain/types";

const NOW = new Date("2026-08-29T14:00:00");

function daysFromNow(days: number, hour = 12): string {
  const d = new Date(NOW);
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function makeCommitment(overrides: Partial<Commitment> = {}): Commitment {
  return {
    id: "c1",
    sourceId: "s1",
    title: "Pay something",
    type: "payment",
    priority: "medium",
    confidence: 0.8,
    evidence: [],
    status: "open",
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

describe("status transitions", () => {
  it("completing records the time and clears a pending snooze", () => {
    const snoozed = snoozeCommitment(makeCommitment(), 3, NOW);
    const done = completeCommitment(snoozed, NOW);

    expect(done.status).toBe("completed");
    expect(done.completedAt).toBe(NOW.toISOString());
    expect(done.snoozedUntil).toBeUndefined();
  });

  it("reopening clears both the completion and the snooze", () => {
    const done = completeCommitment(makeCommitment(), NOW);
    const reopened = reopenCommitment(done, NOW);

    expect(reopened.status).toBe("open");
    expect(reopened.completedAt).toBeUndefined();
    expect(reopened.snoozedUntil).toBeUndefined();
  });

  it("snoozing sets a future resurface time", () => {
    const snoozed = snoozeCommitment(makeCommitment(), 2, NOW);

    expect(snoozed.status).toBe("snoozed");
    expect(new Date(snoozed.snoozedUntil!).getTime()).toBeGreaterThan(
      NOW.getTime(),
    );
  });

  it("dismissing does not set a completion time", () => {
    const dismissed = dismissCommitment(makeCommitment(), NOW);

    expect(dismissed.status).toBe("dismissed");
    expect(dismissed.completedAt).toBeUndefined();
  });

  it("every transition bumps updatedAt", () => {
    const later = new Date(NOW.getTime() + 60_000);
    expect(completeCommitment(makeCommitment(), later).updatedAt).toBe(
      later.toISOString(),
    );
  });

  it("transitions do not mutate the original record", () => {
    const original = makeCommitment();
    completeCommitment(original, NOW);
    expect(original.status).toBe("open");
  });
});

describe("isActive / isResting", () => {
  it("counts open commitments as active", () => {
    expect(isActive(makeCommitment(), NOW)).toBe(true);
  });

  it("excludes completed and dismissed commitments", () => {
    expect(isActive(makeCommitment({ status: "completed" }), NOW)).toBe(false);
    expect(isActive(makeCommitment({ status: "dismissed" }), NOW)).toBe(false);
  });

  it("treats a still-snoozed commitment as resting, not active", () => {
    const snoozed = makeCommitment({
      status: "snoozed",
      snoozedUntil: daysFromNow(2),
    });
    expect(isActive(snoozed, NOW)).toBe(false);
    expect(isResting(snoozed, NOW)).toBe(true);
  });

  it("reactivates a snooze that has elapsed", () => {
    const elapsed = makeCommitment({
      status: "snoozed",
      snoozedUntil: daysFromNow(-1),
    });
    expect(isActive(elapsed, NOW)).toBe(true);
    expect(isResting(elapsed, NOW)).toBe(false);
  });
});

describe("needsAttentionNow", () => {
  it("includes overdue and due-today items", () => {
    expect(
      needsAttentionNow(makeCommitment({ dueAt: daysFromNow(-1) }), NOW),
    ).toBe(true);
    expect(
      needsAttentionNow(makeCommitment({ dueAt: daysFromNow(0) }), NOW),
    ).toBe(true);
  });

  it("excludes future and undated items", () => {
    expect(
      needsAttentionNow(makeCommitment({ dueAt: daysFromNow(1) }), NOW),
    ).toBe(false);
    expect(needsAttentionNow(makeCommitment(), NOW)).toBe(false);
  });

  it("excludes an overdue item that has been snoozed forward", () => {
    expect(
      needsAttentionNow(
        makeCommitment({
          dueAt: daysFromNow(-2),
          status: "snoozed",
          snoozedUntil: daysFromNow(2),
        }),
        NOW,
      ),
    ).toBe(false);
  });
});

describe("compareByUrgency", () => {
  it("puts an earlier bucket before a later one regardless of priority", () => {
    const overdueLow = makeCommitment({
      id: "a",
      dueAt: daysFromNow(-1),
      priority: "low",
    });
    const upcomingHigh = makeCommitment({
      id: "b",
      dueAt: daysFromNow(20),
      priority: "high",
    });

    expect(compareByUrgency(overdueLow, upcomingHigh, NOW)).toBeLessThan(0);
  });

  it("breaks a bucket tie on priority", () => {
    const high = makeCommitment({ id: "a", dueAt: daysFromNow(0), priority: "high" });
    const low = makeCommitment({ id: "b", dueAt: daysFromNow(0), priority: "low" });

    expect(compareByUrgency(high, low, NOW)).toBeLessThan(0);
  });

  it("is stable and total, so ordering does not change between renders", () => {
    const items = [
      makeCommitment({ id: "b", title: "Beta", dueAt: daysFromNow(0) }),
      makeCommitment({ id: "a", title: "Alpha", dueAt: daysFromNow(0) }),
    ];

    const first = sortByUrgency(items, NOW).map((c) => c.id);
    const second = sortByUrgency([...items].reverse(), NOW).map((c) => c.id);
    expect(first).toEqual(second);
  });

  it("sorts undated commitments last", () => {
    const sorted = sortByUrgency(
      [makeCommitment({ id: "none" }), makeCommitment({ id: "soon", dueAt: daysFromNow(5) })],
      NOW,
    );
    expect(sorted.map((c) => c.id)).toEqual(["soon", "none"]);
  });
});

describe("groupByTemporalBucket", () => {
  it("groups in bucket order and omits empty buckets", () => {
    const groups = groupByTemporalBucket(
      [
        makeCommitment({ id: "up", dueAt: daysFromNow(30) }),
        makeCommitment({ id: "od", dueAt: daysFromNow(-3) }),
        makeCommitment({ id: "td", dueAt: daysFromNow(0) }),
      ],
      NOW,
    );

    expect(groups.map((g) => g.bucket)).toEqual(["overdue", "today", "upcoming"]);
    expect(groups.every((g) => g.commitments.length > 0)).toBe(true);
  });

  it("returns nothing for an empty list", () => {
    expect(groupByTemporalBucket([], NOW)).toEqual([]);
  });
});

describe("formatAmount", () => {
  it("formats a valid ISO currency", () => {
    // Non-breaking spaces vary by ICU build, so assert on the parts.
    const formatted = formatAmount({ value: 38400, currency: "NGN" })!;
    expect(formatted).toContain("38,400");
  });

  it("falls back rather than throwing on a non-ISO currency string", () => {
    expect(formatAmount({ value: 1500, currency: "credits" })).toBe(
      "credits 1,500",
    );
  });

  it("returns null when there is no amount", () => {
    expect(formatAmount(undefined)).toBeNull();
  });
});
