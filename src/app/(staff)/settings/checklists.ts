import { db } from "@/lib/db";
import type { ChecklistGroup } from "./doc-client";

/** Every checklist (visa type), grouped by country, for the "Add to checklists" pickers. */
export async function checklistGroups(orgId: string): Promise<ChecklistGroup[]> {
  const types = await db.visaType.findMany({
    where: { country: { organizationId: orgId } },
    select: { id: true, name: true, country: { select: { name: true } } },
    orderBy: [{ country: { name: "asc" } }, { name: "asc" }],
  });
  const groups: ChecklistGroup[] = [];
  for (const v of types) {
    const g = groups.at(-1)?.country === v.country.name ? groups.at(-1)! : (groups.push({ country: v.country.name, items: [] }), groups.at(-1)!);
    g.items.push({ id: v.id, name: v.name });
  }
  return groups;
}
