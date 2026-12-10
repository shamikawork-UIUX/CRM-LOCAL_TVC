"use client";
import { useMemo, useState } from "react";
import { ActionForm, Check, Dialog, DialogBody, DialogClose, DialogFooter, Submit } from "@/components/client";
import { DOC_CATEGORIES, HANDLED, REUSE_OPTIONS, type Handled } from "@/lib/doc-catalog";
import { assignLibraryDocForm, deleteLibraryDocForm, removeChecklistDocForm, saveLibraryDocForm } from "./doc-actions";

export type LibDoc = {
  id: string; name: string; instructions: string | null; category: string;
  handledBy: Handled; reuseKey: string | null;
  usedIn: string[]; // checklist ids
};
export type ChecklistGroup = { country: string; items: { id: string; name: string }[] };

// ---------- fields ----------

/** The fields of a library document. Same form for New, Edit and "Create new" inside a checklist. */
export function DocFields({ doc }: { doc?: LibDoc }) {
  const [handled, setHandled] = useState<Handled>(doc?.handledBy ?? "AGENCY_COLLECTS");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <label className="block"><span className="label-sm">Document name</span><input name="name" required maxLength={120} defaultValue={doc?.name} placeholder="e.g. Bank statements (last 6 months)" autoComplete="off" className="input" /></label>
        <label className="block"><span className="label-sm">Type</span>
          <select name="category" defaultValue={doc?.category ?? "OTHER"} className="input">{DOC_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
        </label>
      </div>
      <label className="block"><span className="label-sm">Instructions for the customer <span className="font-normal text-ink-3">(optional)</span></span>
        <textarea maxLength={1000} name="instructions" rows={2} defaultValue={doc?.instructions ?? ""} placeholder="e.g. Every page, stamped by the bank" className="textarea" />
      </label>
      <fieldset>
        <legend className="label-sm">How it&apos;s handled</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(HANDLED) as Handled[]).map((k) => (
            <label key={k} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${handled === k ? "border-brand bg-brand-soft" : "border-line hover:border-[#d0d5dd]"}`}>
              <input type="radio" name="handledBy" value={k} checked={handled === k} onChange={() => setHandled(k)} className="mt-0.5 size-4 accent-[#0b6fd6]" />
              <span><span className="block text-body font-medium text-ink">{HANDLED[k].label}</span><span className="block text-small text-ink-3">{HANDLED[k].hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {handled !== "CUSTOMER_SUBMITS_DIRECTLY" && <label className="block"><span className="label-sm">Reuse on the customer&apos;s next application</span>
        <select name="reuseKey" defaultValue={doc?.reuseKey ?? ""} className="input">{REUSE_OPTIONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
        <span className="mt-1 block text-small text-ink-3">An approved, still-valid copy is carried over so they don&apos;t upload it again.</span>
      </label>}
    </>
  );
}

/** Tick boxes for checklists, grouped by country, with search and "select all" per country. */
export function ChecklistPicker({ groups, already = [], showOptional = true }: { groups: ChecklistGroup[]; already?: string[]; showOptional?: boolean }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const has = new Set(already);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return groups.map((g) => ({ ...g, items: g.items.filter((i) => !s || `${g.country} ${i.name}`.toLowerCase().includes(s)) })).filter((g) => g.items.length);
  }, [groups, q]);
  const flip = (ids: string[], on: boolean) => setPicked((p) => { const n = new Set(p); ids.forEach((id) => (on ? n.add(id) : n.delete(id))); return n; });
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  if (!total) return <p className="rounded-lg bg-[#f2f4f7] px-3 py-3 text-body text-ink-3">No checklists yet. Create one on the Checklists tab first.</p>;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="label-sm mb-0">Add to checklists {picked.size > 0 && <span className="font-normal text-brand">· {picked.size} selected</span>}</span>
        {total > 6 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a country" aria-label="Find a country" className="input h-8 w-40 text-small" />}
      </div>
      {[...picked].map((id) => <input key={id} type="hidden" name="addTo" value={id} />)}
      <div className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {shown.map((g) => {
          const free = g.items.filter((i) => !has.has(i.id)).map((i) => i.id);
          const all = free.length > 0 && free.every((id) => picked.has(id));
          return (
            <div key={g.country} className="px-3 py-2">
              <div className="flex items-center justify-between py-1">
                <span className="text-body font-semibold text-ink">{g.country}</span>
                {free.length > 1 && <button type="button" onClick={() => flip(free, !all)} className="text-small font-medium text-brand hover:underline">{all ? "Clear" : "Select all"}</button>}
              </div>
              {g.items.map((i) => (
                <label key={i.id} className={`flex items-center gap-2.5 rounded-md px-1 py-1.5 ${has.has(i.id) ? "text-ink-3" : "cursor-pointer text-ink hover:bg-[#f2f4f7]"}`}>
                  <Check checked={has.has(i.id) || picked.has(i.id)} onChange={(v) => !has.has(i.id) && flip([i.id], v)} />
                  <span className="text-body">{i.name}</span>
                  {has.has(i.id) && <span className="ml-auto text-small">Already added</span>}
                </label>
              ))}
            </div>
          );
        })}
        {shown.length === 0 && <p className="px-3 py-4 text-body text-ink-3">No country matches “{q}”.</p>}
      </div>
      {showOptional && <label className="mt-3 flex items-center gap-2.5 text-body text-ink-2"><Check name="optional" /> Add as optional (customers can skip it)</label>}
    </div>
  );
}

// ---------- dialogs ----------

export function DocDialog({ open, onClose, doc, groups }: { open: boolean; onClose: () => void; doc?: LibDoc; groups: ChecklistGroup[] }) {
  const n = doc?.usedIn.length ?? 0;
  return (
    <Dialog open={open} onClose={onClose} width={640} title={doc ? `Edit ${doc.name}` : "New document"}
      sub={doc ? (n ? `Changes apply to the ${n} checklist${n === 1 ? "" : "s"} that use it. Applications already started keep their copy.` : "Not on any checklist yet.") : "Create it once, then add it to as many checklists as you need."}>
      {open && (
        <ActionForm action={saveLibraryDocForm}>
          {doc && <input type="hidden" name="id" value={doc.id} />}
          <DialogBody>
            <DocFields doc={doc} />
            <ChecklistPicker groups={groups} already={doc?.usedIn} />
          </DialogBody>
          <DialogFooter><DialogClose /><Submit className="btn-dialog-primary" pending="Saving…">{doc ? "Save changes" : "Create document"}</Submit></DialogFooter>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function AssignDialog({ open, onClose, doc, groups }: { open: boolean; onClose: () => void; doc: LibDoc; groups: ChecklistGroup[] }) {
  return (
    <Dialog open={open} onClose={onClose} width={560} title={`Add ${doc.name} to checklists`} sub="Pick every country and visa type that needs it.">
      {open && (
        <ActionForm action={assignLibraryDocForm}>
          <input type="hidden" name="id" value={doc.id} />
          <DialogBody><ChecklistPicker groups={groups} already={doc.usedIn} /></DialogBody>
          <DialogFooter><DialogClose /><Submit className="btn-dialog-primary" pending="Adding…">Add to checklists</Submit></DialogFooter>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function DeleteDocDialog({ open, onClose, doc }: { open: boolean; onClose: () => void; doc: LibDoc }) {
  const n = doc.usedIn.length;
  return (
    <Dialog open={open} onClose={onClose} width={480} title={`Delete ${doc.name}?`}
      sub={<span className="text-body">It&apos;s removed from the library. Applications already started keep their copy.</span>}>
      {open && (
        <ActionForm action={deleteLibraryDocForm}>
          <input type="hidden" name="id" value={doc.id} />
          <DialogBody>
            {n > 0 ? (
              <label className="flex items-start gap-2.5 rounded-lg bg-[#fef3f2] p-3">
                <Check name="alsoRemove" defaultChecked />
                <span><span className="block text-body font-medium text-ink">Also remove it from {n} checklist{n === 1 ? "" : "s"}</span>
                  <span className="text-small text-ink-3">Untick to keep it on those checklists as a standalone copy.</span></span>
              </label>
            ) : <p className="text-body text-ink-3">It isn&apos;t on any checklist.</p>}
          </DialogBody>
          <DialogFooter><DialogClose /><Submit className="btn-dialog-danger" pending="Deleting…">Delete document</Submit></DialogFooter>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function DeleteFromChecklist({ open, onClose, id, name }: { open: boolean; onClose: () => void; id: string; name: string }) {
  return (
    <Dialog open={open} onClose={onClose} width={440} title={`Remove ${name}?`}>
      {open && (
        <ActionForm action={removeChecklistDocForm}>
          <input type="hidden" name="id" value={id} />
          <DialogBody><p className="text-body text-ink-2">It comes off this checklist only. It stays in the library, and applications already started keep it.</p></DialogBody>
          <DialogFooter><DialogClose /><Submit className="btn-dialog-danger" pending="Removing…">Remove</Submit></DialogFooter>
        </ActionForm>
      )}
    </Dialog>
  );
}
