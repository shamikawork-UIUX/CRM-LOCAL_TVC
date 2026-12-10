import { endOfDay, startOfDay, startOfMonth, subDays, subMonths, addMonths, format } from "date-fns";
import { db } from "./db";

export const REPORT_PERIODS = { today: ["Today", 1], "7d": ["7 days", 7], "30d": ["30 days", 30], "12m": ["12 months", 365] } as const;
export type ReportPeriod = keyof typeof REPORT_PERIODS;

export const OUTCOMES = [
  { key: "proceeding", label: "Proceeding", color: "#188bf6" },
  { key: "followup", label: "Follow-up required", color: "#2bb3e0" },
  { key: "not", label: "Not proceeding", color: "#7b7b7b" },
  { key: "noshow", label: "No-show", color: "#dc8a0b" },
  { key: "cancelled", label: "Cancelled", color: "#d92d20" },
] as const;

const DAY = 864e5;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Every number on the Reports screen for one period (and the CSV export). */
export async function reportData(organizationId: string, period: ReportPeriod, now = new Date()) {
  const days = REPORT_PERIODS[period][1];
  const to = endOfDay(now);
  const from = startOfDay(subDays(now, days - 1));
  const prevFrom = startOfDay(subDays(from, days));
  const chartFrom = startOfMonth(subMonths(now, 11));

  const [bookings, prevCount, monthly, staff, docs] = await Promise.all([
    db.booking.findMany({ where: { organizationId, createdAt: { gte: from, lte: to } }, select: { id: true, status: true, consultationStatus: true, assignedToId: true, createdAt: true, assignedAt: true } }),
    db.booking.count({ where: { organizationId, createdAt: { gte: prevFrom, lt: from } } }),
    db.booking.findMany({ where: { organizationId, createdAt: { gte: chartFrom, lte: to } }, select: { createdAt: true } }),
    db.user.findMany({
      where: { organizationId, role: "SALES" },
      orderBy: { name: "asc" },
      select: {
        id: true, name: true, email: true,
        applications: { where: { createdAt: { gte: from, lte: to } }, select: { id: true } },
      },
    }),
    db.applicationDocument.findMany({
      where: { reviewedAt: { gte: from, lte: to }, application: { organizationId }, files: { some: { uploadedBy: "CUSTOMER" } } },
      select: { reviewedAt: true, application: { select: { assignedToId: true } }, files: { where: { uploadedBy: "CUSTOMER" }, orderBy: { version: "desc" }, take: 1, select: { createdAt: true } } },
    }),
  ]);

  const attended = bookings.filter((b) => b.consultationStatus === "ATTENDED").length;
  const noShows = bookings.filter((b) => b.consultationStatus === "NO_SHOW").length;
  const converted = bookings.filter((b) => b.status === "CONVERTED").length;
  const assignDays = avg(bookings.filter((b) => b.assignedAt).map((b) => (b.assignedAt!.getTime() - b.createdAt.getTime()) / DAY));

  const outcome = (b: (typeof bookings)[number]) =>
    // A recorded decision (converted / follow-up / not going ahead) wins over how the consultation went.
    b.consultationStatus === "CANCELLED" ? "cancelled"
      : b.status === "CONVERTED" ? "proceeding"
      : b.status === "FOLLOW_UP" ? "followup"
      : b.status === "LOST" ? "not"
      : b.consultationStatus === "NO_SHOW" ? "noshow"
      : b.consultationStatus === "ATTENDED" ? "followup" : null;
  const outcomes = OUTCOMES.map((o) => ({ ...o, n: bookings.filter((b) => outcome(b) === o.key).length }));

  const months = Array.from({ length: 12 }, (_, i) => {
    const m = addMonths(chartFrom, i);
    return { label: format(m, "MMM"), n: monthly.filter((b) => b.createdAt >= m && b.createdAt < addMonths(m, 1)).length };
  });

  const perStaff = staff.map((s) => {
    const mine = bookings.filter((b) => b.assignedToId === s.id);
    const review = avg(docs.filter((d) => d.application.assignedToId === s.id && d.files[0]).map((d) => (d.reviewedAt!.getTime() - d.files[0].createdAt.getTime()) / DAY));
    return {
      id: s.id, name: s.name, email: s.email,
      attended: mine.filter((b) => b.consultationStatus === "ATTENDED").length,
      noShows: mine.filter((b) => b.consultationStatus === "NO_SHOW").length,
      applications: s.applications.length,
      reviewDays: review,
    };
  });

  return {
    from, to,
    total: bookings.length, prevCount,
    attended, noShows, converted,
    attendanceRate: attended + noShows ? Math.round((attended / (attended + noShows)) * 100) : null,
    conversionRate: attended ? Math.round((converted / attended) * 100) : null,
    assignDays,
    outcomes, months, perStaff,
  };
}
