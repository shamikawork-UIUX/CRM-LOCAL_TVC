import { describe, expect, it } from "vitest";
import { followUpDate, followUpDue } from "./follow-up";

const now = new Date("2026-12-08T14:30:00");
describe("follow-up", () => {
  it("turns presets into a 9:00 date", () => {
    expect(followUpDate("1w", null, now)).toEqual(new Date("2026-12-15T09:00:00"));
    expect(followUpDate("3m", null, now)).toEqual(new Date("2027-03-08T09:00:00"));
    expect(followUpDate("date", "2027-01-20", now)).toEqual(new Date("2027-01-20T09:00:00"));
    expect(followUpDate("none", null, now)).toBeNull();
  });
  it("rejects past, missing or far-off dates", () => {
    expect(() => followUpDate("date", "2026-12-01", now)).toThrow(/past/);
    expect(() => followUpDate("date", null, now)).toThrow(/Pick/);
    expect(() => followUpDate("date", "2030-01-01", now)).toThrow(/2 years/);
    expect(() => followUpDate("", null, now)).toThrow(/Choose/);
  });
  it("allows today", () => {
    expect(followUpDate("date", "2026-12-08", now)).toEqual(new Date("2026-12-08T09:00:00"));
  });
  it("labels urgency", () => {
    expect(followUpDue(new Date("2026-12-06T09:00:00"), now)).toEqual({ tone: "red", label: "Overdue · 2 days" });
    expect(followUpDue(new Date("2026-12-08T09:00:00"), now)?.label).toBe("Due today");
    expect(followUpDue(new Date("2026-12-12T09:00:00"), now)?.label).toBe("In 4 days");
    expect(followUpDue(null, now)).toBeNull();
  });
});
