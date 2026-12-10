import { db } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { checklistGroups } from "../checklists";
import { LibraryView } from "./library-client";

export default async function LibraryPage() {
  const u = await requirePermission("settings.documents");
  const [docs, groups] = await Promise.all([
    db.libraryDocument.findMany({
      where: { organizationId: u.organizationId },
      orderBy: { name: "asc" },
      include: { templates: { select: { visaTypeId: true, visaType: { select: { name: true, country: { select: { name: true } } } } } } },
    }),
    checklistGroups(u.organizationId),
  ]);
  return (
    <LibraryView
      groups={groups}
      docs={docs.map((d) => ({
        id: d.id, name: d.name, instructions: d.instructions, category: d.category, handledBy: d.handledBy, reuseKey: d.reuseKey,
        usedIn: d.templates.map((t) => t.visaTypeId),
        usedLabels: d.templates.map((t) => `${t.visaType.country.name} · ${t.visaType.name}`).sort(),
      }))}
    />
  );
}
