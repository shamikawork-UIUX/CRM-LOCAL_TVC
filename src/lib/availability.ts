// Pure availability rules for staff (assignment dialog, dashboard workload, calendar). Unit tested.
import { format, isSameDay } from "date-fns";
import { canConsult, type Access } from "./access";

export type Interval = { start: Date; end: Date };
export type StaffDay = {
  id: string;
  name: string;
  active: boolean;
  access: Access;
  workDays: number[];
  workStart: string;
  workEnd: string;
  appointments: (Interval & { with: string; bookingId: string })[];
  unavailable: (Interval & { type: string; allDay: boolean })[];
  openItems: number;
};

export type Fact = { ok: boolean; text: string };
export type Eligibility = { status: "ELIGIBLE" | "CONFLICT" | "UNAVAILABLE" | "NOT_PERMITTED"; facts: Fact[] };

const hm = (d: Date) => format(d, "HH:mm");
const range = (i: Interval) => `${hm(i.start)}–${hm(i.end)}`;
const isoDay = (d: Date) => ((d.getDay() + 6) % 7) + 1; // 1 = Mon … 7 = Sun
const at = (day: Date, t: string) => {
  const [h, m] = t.split(":").map(Number);
  const d = new Date(day);
  d.setHours(h, m, 0, 0);
  return d;
};
const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;
export const workingHours = (s: Pick<StaffDay, "workStart" | "workEnd">) => `${s.workStart}–${s.workEnd}`;
const DAY_NAMES = ["", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];

function leaveText(u: StaffDay["unavailable"][number]) {
  const label = u.type === "LEAVE" ? "On leave" : "Unavailable";
  if (u.allDay) {
    const last = new Date(u.end.getTime() - 1);
    return isSameDay(u.start, last) ? `${label} ${format(u.start, "d MMM")}` : `${label} ${format(u.start, "d")}–${format(last, "d MMM")}`;
  }
  return `${label} ${range(u)}`;
}

/** Can this person take a consultation in this slot? */
export function eligibility(s: StaffDay, slot: Interval | null): Eligibility {
  const facts: Fact[] = [];
  const permitted = s.active && canConsult(s.access);
  if (!s.active) return { status: "UNAVAILABLE", facts: [{ ok: false, text: "Account inactive" }] };

  if (!slot) {
    facts.push({ ok: true, text: `Works ${workingHours(s)}` }, { ok: permitted, text: permitted ? "Can conduct consultations" : "Cannot conduct consultations" });
    return { status: permitted ? "ELIGIBLE" : "NOT_PERMITTED", facts };
  }

  const leave = s.unavailable.find((u) => overlaps(u, slot));
  const clash = s.appointments.find((a) => overlaps(a, slot));
  const worksDay = s.workDays.includes(isoDay(slot.start));
  const withinHours = worksDay && slot.start >= at(slot.start, s.workStart) && slot.end <= at(slot.start, s.workEnd);

  if (leave) facts.push({ ok: false, text: leaveText(leave) });
  else if (clash) facts.push({ ok: false, text: `Appointment ${range(clash)} with ${clash.with}` });
  else facts.push({ ok: true, text: `Free ${range(slot)}` });
  facts.push(worksDay ? { ok: withinHours, text: `Works ${workingHours(s)}` } : { ok: false, text: `Doesn't work ${DAY_NAMES[isoDay(slot.start)]}` });
  facts.push({ ok: permitted, text: permitted ? "Can conduct consultations" : "Cannot conduct consultations" });

  const status = leave || !worksDay ? "UNAVAILABLE" : clash || !withinHours ? "CONFLICT" : !permitted ? "NOT_PERMITTED" : "ELIGIBLE";
  return { status, facts };
}

/** "4 open items · 1 consultation that day (13:00)" */
export function workloadLine(s: StaffDay, day: Date | null) {
  const parts = [s.openItems ? `${s.openItems} open item${s.openItems === 1 ? "" : "s"}` : "No open work"];
  if (day) {
    const same = s.appointments.filter((a) => isSameDay(a.start, day));
    if (same.length) parts.push(`${same.length} consultation${same.length === 1 ? "" : "s"} that day (${same.map((a) => hm(a.start)).join(", ")})`);
    else if (s.openItems) parts.push("no consultations that day");
  }
  return parts.join(" · ");
}

export type DayStatus = { status: "AVAILABLE" | "FULL" | "UNAVAILABLE"; label: string; percent: number };

/** Today's status and booked share of working hours (dashboard "Staff workload"). */
export function dayStatus(s: StaffDay, day: Date): DayStatus {
  const start = at(day, s.workStart);
  const end = at(day, s.workEnd);
  const total = Math.max(1, end.getTime() - start.getTime());
  if (!s.active) return { status: "UNAVAILABLE", label: "Unavailable · inactive", percent: 0 };
  const allDayOff = s.unavailable.some((u) => u.allDay && overlaps(u, { start, end }));
  if (allDayOff) return { status: "UNAVAILABLE", label: "Unavailable · on leave", percent: 0 };
  if (!s.workDays.includes(isoDay(day))) return { status: "UNAVAILABLE", label: "Not working today", percent: 0 };
  const busy = [...s.appointments, ...s.unavailable]
    .filter((i) => overlaps(i, { start, end }))
    .reduce((n, i) => n + (Math.min(i.end.getTime(), end.getTime()) - Math.max(i.start.getTime(), start.getTime())), 0);
  const percent = Math.min(100, Math.round((busy / total) * 100));
  return percent >= 100 ? { status: "FULL", label: "Fully Booked", percent } : { status: "AVAILABLE", label: "Available today", percent };
}
