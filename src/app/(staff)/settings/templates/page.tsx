import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/permissions";
import { categoryLabel, handledLabel } from "@/lib/doc-catalog";
import { checklistGroups } from "../checklists";
import { AddDocsDialog, ChecklistActions, ChecklistNav, ChecklistRow, NewTemplateDialog } from "./templates-client";

export default async function ChecklistsPage({ searchParams }: { searchParams: Promise<{ t?: string; new?: string }> }) {
  const u = await requirePermission("settings.documents");
  const { t, new: justCreated } = await searchParams;
  const [types, library, countries, groups] = await Promise.all([
    db.visaType.findMany({
      where: { country: { organizationId: u.organizationId } },
      include: { country: true, templates: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }, _count: { select: { applications: true } } },
      orderBy: [{ country: { name: "asc" } }, { name: "asc" }],
    }),
    db.libraryDocument.findMany({ where: { organizationId: u.organizationId }, orderBy: { name: "asc" }, include: { templates: { select: { visaTypeId: true } } } }),
    db.country.findMany({ where: { organizationId: u.organizationId }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" } }),
    checklistGroups(u.organizationId),
  ]);
  const sel = types.find((v) => v.id === t) ?? types[0];
  const libDoc = (l: (typeof library)[number]) => ({ id: l.id, name: l.name, instructions: l.instructions, category: l.category, handledBy: l.handledBy, reuseKey: l.reuseKey, usedIn: l.templates.map((x) => x.visaTypeId) });
  const req = (v: (typeof types)[number]) => v.templates.filter((d) => d.required).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)] 2xl:grid-cols-[360px_minmax(0,1fr)]">
      <section className="card h-fit rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-heading font-semibold text-ink">Checklists · {types.length}</h2>
          <NewTemplateDialog canAddCountry={can(u, "settings.manage")} countries={countries} templates={types.map((v) => ({ id: v.id, label: `${v.country.name} · ${v.name}`, docs: v.templates.length }))} />
        </div>
        <ChecklistNav selected={sel?.id} items={types.map((v) => ({ id: v.id, country: v.country.name, name: v.name, docs: v.templates.length, required: req(v) }))} />
      </section>

      {sel ? (
        <section className="card h-fit min-w-0 rounded-xl">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-4">
            <div className="min-w-0">
              <p className="text-small text-ink-3">{sel.country.name}</p>
              <h2 className="text-heading font-semibold text-ink">{sel.name}</h2>
              <p className="text-small text-ink-3">
                {req(sel)} required · {sel.templates.length - req(sel)} optional
                {sel._count.applications ? ` · used by ${sel._count.applications} application${sel._count.applications === 1 ? "" : "s"}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <AddDocsDialog key={sel.id} id={sel.id} title={`${sel.country.name} · ${sel.name}`} autoOpen={justCreated === "1" && sel.id === t && sel.templates.length === 0}
                library={library.filter((l) => !sel.templates.some((d) => d.libraryDocumentId === l.id || d.name.toLowerCase() === l.name.toLowerCase())).map((l) => ({ id: l.id, name: l.name, instructions: l.instructions, category: l.category }))} />
              <ChecklistActions id={sel.id} name={sel.name} country={sel.country.name} used={sel._count.applications} />
            </div>
          </div>
          {sel.templates.length === 0 ? (
            <div className="px-4 py-12 text-center text-body text-ink-3">
              <p className="font-medium text-ink">No documents yet</p>
              <p>Use <span className="font-medium text-ink">Add documents</span>. Until then, new applications for this visa start with an empty checklist.</p>
            </div>
          ) : (
            <>
              <p className="px-4 pt-3 text-small text-ink-3">Changes apply to new applications. Ones already started keep their list.</p>
              <ol className="divide-y divide-line">
                {sel.templates.map((d, i) => {
                  const l = library.find((x) => x.id === d.libraryDocumentId);
                  return (
                    <ChecklistRow key={d.id} groups={groups} n={i + 1}
                      item={{ id: d.id, name: d.name, instructions: d.instructions, required: d.required, how: d.handledBy === "AGENCY_COLLECTS" ? null : handledLabel(d.handledBy), type: l ? categoryLabel(l.category) : null }}
                      lib={l ? libDoc(l) : undefined} />
                  );
                })}
              </ol>
            </>
          )}
        </section>
      ) : (
        <div className="card rounded-xl px-4 py-12 text-center text-body text-ink-3">No checklists yet. Create one with <span className="font-medium text-ink">New</span>.</div>
      )}
    </div>
  );
}
