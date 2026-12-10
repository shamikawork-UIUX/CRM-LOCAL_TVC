"use client";
import { useMemo, useState } from "react";
import { Menu, MenuItem } from "@/components/client";
import { Icon } from "@/components/ui";
import { categoryLabel, DOC_CATEGORIES, handledLabel, reuseLabel } from "@/lib/doc-catalog";
import { AssignDialog, DeleteDocDialog, DocDialog, type ChecklistGroup, type LibDoc } from "../doc-client";

type Row = LibDoc & { usedLabels: string[] };

export function LibraryView({ docs, groups }: { docs: Row[]; groups: ChecklistGroup[] }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("ALL");
  const [creating, setCreating] = useState(false);
  const counts = useMemo(() => Object.fromEntries(DOC_CATEGORIES.map((c) => [c.key, docs.filter((d) => d.category === c.key).length])), [docs]);
  const shown = docs.filter((d) => (type === "ALL" || d.category === type) && (!q.trim() || `${d.name} ${d.instructions ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const types = [{ key: "ALL", label: "All", n: docs.length }, ...DOC_CATEGORIES.filter((c) => counts[c.key]).map((c) => ({ key: c.key, label: c.label, n: counts[c.key] }))];

  return (
    <div className="card overflow-hidden rounded-xl">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div>
          <h2 className="text-heading font-semibold text-ink">Document library · {docs.length}</h2>
          <p className="text-body text-ink-3">Every document you ask customers for. Create it once, then add it to any country&apos;s checklist.</p>
        </div>
        <button type="button" onClick={() => setCreating(true)} className="btn-primary h-10 px-5"><Icon name="plus" /> New document</button>
      </div>

      <div className="flex flex-col gap-3 border-t border-line px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div role="tablist" aria-label="Document type" className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
          {types.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={type === t.key} onClick={() => setType(t.key)}
              className={`h-8 shrink-0 rounded-full px-3 text-small font-medium whitespace-nowrap ${type === t.key ? "bg-brand text-white" : "bg-[#f2f4f7] text-ink-2 hover:text-ink"}`}>
              {t.label} <span className={type === t.key ? "text-white/80" : "text-ink-3"}>{t.n}</span>
            </button>
          ))}
        </div>
        <label className="relative block md:w-72">
          <Icon name="search" className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search documents" aria-label="Search documents" className="input pl-9" />
        </label>
      </div>

      {shown.length === 0 ? (
        <div className="border-t border-line px-4 py-12 text-center">
          <p className="text-body text-ink-3">{docs.length === 0 ? "Your library is empty." : q ? `No document matches “${q}”.` : "No documents of this type."}</p>
          <button type="button" onClick={() => setCreating(true)} className="mt-3 text-body font-medium text-brand hover:underline">Create a document</button>
        </div>
      ) : (
        <>
          {/* phones */}
          <ul className="divide-y divide-line border-t border-line md:hidden">
            {shown.map((d) => (
              <li key={d.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-body font-medium text-ink">{d.name}</p>
                  <p className="text-small text-ink-3">{categoryLabel(d.category)} · {handledLabel(d.handledBy)} · <UsedIn d={d} /></p>
                </div>
                <RowMenu d={d} groups={groups} />
              </li>
            ))}
          </ul>
          {/* tablet and up */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full">
              <thead><tr><th className="th">Document</th><th className="th">Type</th><th className="th">How</th><th className="th">Used in</th><th className="th w-16" /></tr></thead>
              <tbody className="divide-y divide-line">
                {shown.map((d) => (
                  <tr key={d.id} className="hover:bg-[#f9fafb]">
                    <td className="td max-w-[420px]">
                      <p className="font-medium text-ink">{d.name}</p>
                      {d.instructions && <p className="truncate text-small text-ink-3" title={d.instructions}>{d.instructions}</p>}
                    </td>
                    <td className="td text-body text-ink-2">{categoryLabel(d.category)}</td>
                    <td className="td text-body text-ink-2">
                      {handledLabel(d.handledBy)}
                      {d.reuseKey && <span className="block text-small text-ink-3">Reused as {reuseLabel(d.reuseKey).toLowerCase()}</span>}
                    </td>
                    <td className="td text-body text-ink-2"><UsedIn d={d} /></td>
                    <td className="td text-right"><RowMenu d={d} groups={groups} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <DocDialog open={creating} onClose={() => setCreating(false)} groups={groups} />
    </div>
  );
}

function UsedIn({ d }: { d: Row }) {
  const n = d.usedIn.length;
  if (!n) return <span className="text-[#b45309]">Not on any checklist</span>;
  return <span title={d.usedLabels.join("\n")}>{n} checklist{n === 1 ? "" : "s"}</span>;
}

function RowMenu({ d, groups }: { d: Row; groups: ChecklistGroup[] }) {
  const [open, setOpen] = useState<"edit" | "assign" | "delete" | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <Menu label={`Actions for ${d.name}`}>
        {(hide) => (
          <>
            <MenuItem onClick={() => { hide(); setOpen("edit"); }}>Edit</MenuItem>
            <MenuItem onClick={() => { hide(); setOpen("assign"); }}>Add to checklists…</MenuItem>
            <MenuItem danger onClick={() => { hide(); setOpen("delete"); }}>Delete</MenuItem>
          </>
        )}
      </Menu>
      <DocDialog open={open === "edit"} onClose={close} doc={d} groups={groups} />
      <AssignDialog open={open === "assign"} onClose={close} doc={d} groups={groups} />
      <DeleteDocDialog open={open === "delete"} onClose={close} doc={d} />
    </>
  );
}
