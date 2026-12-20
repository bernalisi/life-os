import { describe, expect, it } from "vitest";
import { dueOptions, isoDay, parseDay } from "./shortcuts";

describe("due date shortcuts", () => {
  const values = (now: Date) => Object.fromEntries(dueOptions(now).map((o) => [o.id, o.value]));

  it("computes today, tomorrow, the weekend and next Monday", () => {
    // Wednesday 16 Dec 2026
    expect(values(new Date(2026, 11, 16, 10))).toEqual({
      today: "2026-12-16",
      tomorrow: "2026-12-17",
      weekend: "2026-12-19",
      "next-week": "2026-12-21",
      none: null,
    });
  });

  it("on Sunday, 'this weekend' is the next one and next week is the coming Monday", () => {
    // Sunday 20 Dec 2026
    const v = values(new Date(2026, 11, 20, 23));
    expect(v.weekend).toBe("2026-12-26");
    expect(v["next-week"]).toBe("2026-12-21");
    // Saturday 19 Dec 2026: this weekend is today
    expect(values(new Date(2026, 11, 19)).weekend).toBe("2026-12-19");
  });

  it("formats local days", () => {
    expect(isoDay(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
  });
});

describe("typed due dates", () => {
  const now = new Date(2026, 11, 20, 15); // Sunday 20 Dec 2026

  it("reads ISO and day-first dates", () => {
    expect(parseDay("2027-01-05", now)).toBe("2027-01-05");
    expect(parseDay("5/1/2027", now)).toBe("2027-01-05");
    expect(parseDay("05.01.27", now)).toBe("2027-01-05");
  });

  it("without a year picks the next occurrence, today included", () => {
    expect(parseDay("24/12", now)).toBe("2026-12-24");
    expect(parseDay("20/12", now)).toBe("2026-12-20");
    expect(parseDay("5/1", now)).toBe("2027-01-05");
  });

  it("rejects text and impossible dates", () => {
    expect(parseDay("tomorrow", now)).toBeNull();
    expect(parseDay("31/2/2027", now)).toBeNull();
    expect(parseDay("", now)).toBeNull();
  });
});
