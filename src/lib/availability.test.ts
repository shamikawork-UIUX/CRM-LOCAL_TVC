import { describe, expect, it } from "vitest";
import { dayStatus, eligibility, workloadLine, type StaffDay } from "./availability";
import { PRESETS } from "./access";

const mon = (h: number, m = 0) => new Date(2026, 10, 16, h, m); // Monday 16 Nov 2026
const slot = (h: number) => ({ start: mon(h), end: mon(h + 1) });
const base = (over: Partial<StaffDay> = {}): StaffDay => ({
  id: "u1", name: "Sara", active: true,
  access: { preset: "SALES_PERSON", scope: "OWN", perms: PRESETS.SALES_PERSON.perms },
  workDays: [1, 2, 3, 4, 5], workStart: "09:00", workEnd: "17:00",
  appointments: [], unavailable: [], openItems: 2, ...over,
});

describe("eligibility", () => {
  it("is eligible when free, working and permitted", () => {
    const r = eligibility(base(), slot(10));
    expect(r.status).toBe("ELIGIBLE");
    expect(r.facts.map((f) => f.text)).toEqual(["Free 10:00–11:00", "Works 09:00–17:00", "Can conduct consultations"]);
  });
  it("flags a clashing appointment", () => {
    const r = eligibility(base({ appointments: [{ ...slot(10), with: "Tomasz", bookingId: "b" }] }), { start: mon(10, 30), end: mon(11, 30) });
    expect(r.status).toBe("CONFLICT");
    expect(r.facts[0]).toEqual({ ok: false, text: "Appointment 10:00–11:00 with Tomasz" });
  });
  it("is a conflict outside working hours", () => {
    expect(eligibility(base(), slot(17)).status).toBe("CONFLICT");
  });
  it("is unavailable on leave and on non-working days", () => {
    const leave = { start: new Date(2026, 10, 16), end: new Date(2026, 10, 18), type: "LEAVE", allDay: true };
    const r = eligibility(base({ unavailable: [leave] }), slot(10));
    expect(r.status).toBe("UNAVAILABLE");
    expect(r.facts[0].text).toBe("On leave 16–17 Nov");
    expect(eligibility(base({ workDays: [2, 3] }), slot(10)).facts[1].text).toBe("Doesn't work Mondays");
  });
  it("needs the consultation permission", () => {
    const r = eligibility(base({ access: { preset: "READ_ONLY", scope: "OWN", perms: PRESETS.READ_ONLY.perms } }), slot(10));
    expect(r.status).toBe("NOT_PERMITTED");
  });
  it("inactive staff are unavailable", () => {
    expect(eligibility(base({ active: false }), slot(10)).status).toBe("UNAVAILABLE");
  });
});

describe("dayStatus / workloadLine", () => {
  it("computes the booked share of the working day", () => {
    const appts = [0, 1, 2, 3].map((i) => ({ ...slot(9 + i * 2), with: "x", bookingId: String(i) }));
    expect(dayStatus(base({ appointments: appts }), mon(0))).toMatchObject({ status: "AVAILABLE", percent: 50 });
    const full = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ ...slot(9 + i), with: "x", bookingId: String(i) }));
    expect(dayStatus(base({ appointments: full }), mon(0)).status).toBe("FULL");
    expect(dayStatus(base({ workDays: [2] }), mon(0)).status).toBe("UNAVAILABLE");
  });
  it("describes the workload", () => {
    expect(workloadLine(base({ appointments: [{ ...slot(13), with: "x", bookingId: "b" }] }), mon(0))).toBe("2 open items · 1 consultation that day (13:00)");
  });
});
