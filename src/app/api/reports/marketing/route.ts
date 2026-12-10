import { format } from "date-fns";
import { db } from "@/lib/db";
import { ownerScope, requirePermission } from "@/lib/permissions";
import { csvResponse } from "@/lib/csv";
import { logActivity } from "@/lib/activity";
import { staffActor } from "@/lib/permissions";

/** Customers who agreed to marketing and haven't started an application: one row per person (latest booking). */
export async function GET() {
  const u = await requirePermission("reports.export");
  const rows = await db.booking.findMany({
    where: { ...ownerScope(u), marketingConsent: true, status: { not: "CONVERTED" } },
    include: { destinationCountry: { select: { name: true } }, assignedTo: { select: { name: true } } },
    orderBy: { updatedAt: "desc" },
  });
  const seen = new Set<string>();
  const people = rows.filter((b) => { const k = (b.email ?? b.phone).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  await logActivity(db, u.organizationId, "SETTINGS", u.id, staffActor(u), "marketing_exported", { note: `${people.length} contacts` });
  return csvResponse(`marketing-list-${format(new Date(), "yyyy-MM-dd")}.csv`, [
    ["Name", "Email", "Phone", "Interested in", "Reason not going ahead", "Next follow-up", "Consultant", "Last updated"],
    ...people.map((b) => [
      b.name, b.email, b.phone, b.destinationCountry?.name ?? "", b.lostReason ?? "",
      b.status === "FOLLOW_UP" && b.followUpAt ? format(b.followUpAt, "yyyy-MM-dd") : "", b.assignedTo?.name ?? "", format(b.updatedAt, "yyyy-MM-dd"),
    ]),
  ]);
}
