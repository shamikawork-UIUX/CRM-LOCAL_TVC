import { format } from "date-fns";
import { requirePermission } from "@/lib/permissions";
import { REPORT_PERIODS, reportData, type ReportPeriod } from "@/lib/reports";
import { csvResponse } from "@/lib/csv";

export async function GET(req: Request) {
  const u = await requirePermission("reports.export");
  const p = new URL(req.url).searchParams.get("period") ?? "30d";
  const period = (p in REPORT_PERIODS ? p : "30d") as ReportPeriod;
  const r = await reportData(u.organizationId, period);
  return csvResponse(`report-${period}-${format(new Date(), "yyyy-MM-dd")}.csv`, [
    ["Period", `${format(r.from, "yyyy-MM-dd")} to ${format(r.to, "yyyy-MM-dd")}`],
    ["Bookings", r.total], ["Previous period", r.prevCount],
    ["Attended", r.attended], ["No-shows", r.noShows], ["Attendance rate %", r.attendanceRate],
    ["Converted to application", r.converted], ["Conversion rate %", r.conversionRate],
    ["Avg. days to assign", r.assignDays?.toFixed(2)],
    [],
    ["Outcome", "Bookings"], ...r.outcomes.map((o) => [o.label, o.n]),
    [],
    ["Month", "Bookings"], ...r.months.map((m) => [m.label, m.n]),
    [],
    ["Visa consultant", "Email", "Attended", "No-shows", "Applications created", "Avg. document review days"],
    ...r.perStaff.map((s) => [s.name, s.email, s.attended, s.noShows, s.applications, s.reviewDays?.toFixed(2)]),
  ]);
}
