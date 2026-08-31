import { describe, expect, it } from "vitest";
import {
  calendarDaysBetween,
  formatDueDate,
  getTemporalBucket,
  getTemporalBucketForDate,
  greetingFor,
  isSnoozeElapsed,
  snoozeUntil,
} from "@/lib/domain/dates";

/** Fixed reference point so these assertions never depend on the real clock. */
const NOW = new Date("2026-08-29T14:00:00");

/** Local-time ISO offset from NOW, avoiding UTC drift across timezones. */
function daysFromNow(days: number, hour = 12): string {
  const d = new Date(NOW);
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

describe("calendarDaysBetween", () => {
  it("counts whole calendar days, ignoring time of day", () => {
    // 23:59 today and 00:01 tomorrow are two minutes apart but one day.
    const lateToday = new Date(NOW);
    lateToday.setHours(23, 59, 0, 0);
    const earlyTomorrow = new Date(NOW);
    earlyTomorrow.setDate(earlyTomorrow.getDate() + 1);
    earlyTomorrow.setHours(0, 1, 0, 0);

    expect(calendarDaysBetween(lateToday, earlyTomorrow)).toBe(1);
  });

  it("is negative for past dates", () => {
    expect(calendarDaysBetween(NOW, new Date(daysFromNow(-3)))).toBe(-3);
  });
});

describe("getTemporalBucketForDate", () => {
  it.each([
    [-10, "overdue"],
    [-1, "overdue"],
    [0, "today"],
    [1, "tomorrow"],
    [2, "this_week"],
    [7, "this_week"],
    [8, "upcoming"],
    [400, "upcoming"],
  ])("puts a date %i days out in %s", (offset, expected) => {
    expect(getTemporalBucketForDate(daysFromNow(offset), NOW)).toBe(expected);
  });

  it("returns no_date when there is no due date", () => {
    expect(getTemporalBucketForDate(undefined, NOW)).toBe("no_date");
    expect(getTemporalBucketForDate(null, NOW)).toBe("no_date");
  });

  it("returns no_date rather than throwing on an unparseable value", () => {
    expect(getTemporalBucketForDate("not a date", NOW)).toBe("no_date");
  });

  it("treats earlier today as overdue only once the day has passed", () => {
    // 9am when it is 2pm is still "today", not overdue — the unit is the day.
    expect(getTemporalBucketForDate(daysFromNow(0, 9), NOW)).toBe("today");
  });
});

describe("getTemporalBucket", () => {
  const base = { dueAt: daysFromNow(-2), status: "open" as const };

  it("uses the due date for open commitments", () => {
    expect(getTemporalBucket(base, NOW)).toBe("overdue");
  });

  it("reports against the resurface date while snoozed", () => {
    // Snoozing genuinely moves an overdue item out of Today.
    expect(
      getTemporalBucket(
        { ...base, status: "snoozed", snoozedUntil: daysFromNow(3) },
        NOW,
      ),
    ).toBe("this_week");
  });

  it("falls back to the due date once the snooze has elapsed", () => {
    expect(
      getTemporalBucket(
        { ...base, status: "snoozed", snoozedUntil: daysFromNow(-1) },
        NOW,
      ),
    ).toBe("overdue");
  });
});

describe("isSnoozeElapsed", () => {
  it("is false for a snooze still in the future", () => {
    expect(
      isSnoozeElapsed({ status: "snoozed", snoozedUntil: daysFromNow(1) }, NOW),
    ).toBe(false);
  });

  it("is true once the resurface time has passed", () => {
    expect(
      isSnoozeElapsed({ status: "snoozed", snoozedUntil: daysFromNow(-1) }, NOW),
    ).toBe(true);
  });

  it("treats a snoozed commitment with no date as already elapsed", () => {
    expect(isSnoozeElapsed({ status: "snoozed" }, NOW)).toBe(true);
  });

  it("is false for anything not snoozed", () => {
    expect(isSnoozeElapsed({ status: "open" }, NOW)).toBe(false);
  });
});

describe("formatDueDate", () => {
  it("uses relative language near today", () => {
    expect(formatDueDate(daysFromNow(0), NOW)).toBe("Today");
    expect(formatDueDate(daysFromNow(1), NOW)).toBe("Tomorrow");
    expect(formatDueDate(daysFromNow(-1), NOW)).toBe("Yesterday");
    expect(formatDueDate(daysFromNow(4), NOW)).toBe("In 4 days");
  });

  it("counts overdue days explicitly", () => {
    expect(formatDueDate(daysFromNow(-5), NOW)).toBe("5 days overdue");
  });

  it("says No date rather than showing an empty string", () => {
    expect(formatDueDate(undefined, NOW)).toBe("No date");
  });
});

describe("snoozeUntil", () => {
  it("resurfaces at 9am on the target day", () => {
    const result = new Date(snoozeUntil(1, NOW));
    expect(result.getHours()).toBe(9);
    expect(calendarDaysBetween(NOW, result)).toBe(1);
  });
});

describe("greetingFor", () => {
  it.each([
    [8, "Good morning"],
    [13, "Good afternoon"],
    [21, "Good evening"],
  ])("returns the right greeting at %i:00", (hour, expected) => {
    const at = new Date(NOW);
    at.setHours(hour);
    expect(greetingFor(at)).toBe(expected);
  });
});
