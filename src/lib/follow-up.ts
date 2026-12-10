// Follow-up for customers who aren't going ahead after their consultation. Pure — safe in client components.
import { addMonths, addWeeks, differenceInCalendarDays, setHours, startOfDay } from "date-fns";

export const NOT_GOING_AHEAD_REASONS = [
  "Travel plans postponed",
  "Price or budget",
  "Needs more time to get documents ready",
  "Not eligible yet",
  "Chose another agency",
  "Other",
] as const;

export const FOLLOW_UP_PRESETS = { "1w": "In 1 week", "1m": "In 1 month", "3m": "In 3 months", date: "Pick a date", none: "Don't follow up" } as const;
export type FollowUpPreset = keyof typeof FOLLOW_UP_PRESETS;

/** The follow-up date for a preset (9:00 that day), a picked date, or null for no follow-up. */
export function followUpDate(preset: string, picked: string | null, now = new Date()): Date | null {
  const at9 = (d: Date) => setHours(startOfDay(d), 9);
  if (preset === "1w") return at9(addWeeks(now, 1));
  if (preset === "1m") return at9(addMonths(now, 1));
  if (preset === "3m") return at9(addMonths(now, 3));
  if (preset === "date") {
    if (!picked || !/^\d{4}-\d{2}-\d{2}$/.test(picked)) throw new FollowUpError("Pick the date to follow up.");
    const d = at9(new Date(`${picked}T00:00:00`));
    if (differenceInCalendarDays(d, now) < 0) throw new FollowUpError("The follow-up date can't be in the past.");
    if (differenceInCalendarDays(d, now) > 730) throw new FollowUpError("Pick a follow-up date within the next 2 years.");
    return d;
  }
  if (preset === "none") return null;
  throw new FollowUpError("Choose when to follow up.");
}
export class FollowUpError extends Error {}

/** How urgent a follow-up is, for badges and sorting. */
export function followUpDue(at: Date | null, now = new Date()): { tone: "red" | "amber" | "gray"; label: string } | null {
  if (!at) return null;
  const days = differenceInCalendarDays(at, now);
  if (days < 0) return { tone: "red", label: days === -1 ? "Overdue · 1 day" : `Overdue · ${-days} days` };
  if (days === 0) return { tone: "amber", label: "Due today" };
  if (days === 1) return { tone: "gray", label: "Tomorrow" };
  return { tone: "gray", label: `In ${days} days` };
}
