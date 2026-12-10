import { format } from "date-fns";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/permissions";
import { category, detail, verb } from "@/lib/activity-text";
import { csvResponse } from "@/lib/csv";

export async function GET() {
  const u = await requireAdmin();
  const rows = await db.activity.findMany({ where: { organizationId: u.organizationId }, orderBy: { createdAt: "desc" }, take: 20000 });
  return csvResponse(`activity-${format(new Date(), "yyyy-MM-dd")}.csv`, [
    ["When", "Who", "What", "Details", "Category", "Record"],
    ...rows.map((a) => [format(a.createdAt, "yyyy-MM-dd HH:mm"), a.actorName ?? "System", verb(a), detail(a), category(a), `${a.entityType}:${a.entityId}`]),
  ]);
}
