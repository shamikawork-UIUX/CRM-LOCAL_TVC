"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ActionForm, Check, Dialog, DialogBody, DialogClose, DialogFooter, Menu, MenuItem, Submit, Toggle } from "@/components/client";
import { Icon } from "@/components/ui";
import { categoryLabel, DOC_CATEGORIES } from "@/lib/doc-catalog";
import { DeleteFromChecklist, DocDialog, DocFields, type ChecklistGroup, type LibDoc } from "../doc-client";
import { suggestCode } from "@/lib/countries";
import { addDocsToChecklistForm, createTemplateForm, deleteTemplateForm, renameTemplateForm, saveLibraryDocForm, toggleRequired } from "../doc-actions";

type Country = { id: string; name: string; code: string };
type Tpl = { id: string; label: string; docs: number };

/** New checklist: pick the destination (or add one), name the visa type, optionally copy documents. */
export function NewTemplateDialog({ countries, templates, canAddCountry = true }: { countries: Country[]; templates: Tpl[]; canAddCountry?: boolean }) {
  const [countryId, setCountryId] = useState(countries[0]?.id ?? "new");
  const [countryName, setCountryName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [visa, setVisa] = useState("");
  const isNew = countryId === "new";
  const taken = useMemo(() => countries.map((c) => c.code), [countries]);
  const shownCode = codeTouched ? code : suggestCode(countryName, taken);
  const existing = countries.find((c) => isNew && c.name.toLowerCase() === countryName.trim().toLowerCase());
  const country = isNew ? existing?.name ?? countryName.trim() : countries.find((c) => c.id === countryId)?.name ?? "";
  return (
    <Dialog trigger="New" triggerClass="btn-primary" title="New checklist" sub="A checklist is the list of documents for one visa type. It's copied into every new application." width={560}>
      <ActionForm action={createTemplateForm}>
        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="label-sm">Destination</span>
              <select name="countryId" value={countryId} onChange={(e) => setCountryId(e.target.value)} className="input">
                {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                {canAddCountry && <option value="new">+ New country…</option>}
              </select>
            </label>
            {isNew && (
              <>
                <label className="block"><span className="label-sm">Country name</span>
                  <input name="countryName" required autoFocus value={countryName} onChange={(e) => setCountryName(e.target.value)} placeholder="e.g. France" className="input" />
                </label>
                <label className="block"><span className="label-sm">Country code</span>
                  <input name="countryCode" required maxLength={3} value={shownCode} onChange={(e) => { setCode(e.target.value.toUpperCase()); setCodeTouched(true); }} placeholder="FR" className="input uppercase placeholder:normal-case" />
                </label>
                {existing && <p className="text-small text-ink-3 sm:col-span-2">{existing.name} is already in your list, so the checklist will be added to it.</p>}
              </>
            )}
            <label className="block sm:col-span-2"><span className="label-sm">Visa type</span>
              <input name="visaName" required autoFocus={!isNew} value={visa} onChange={(e) => setVisa(e.target.value)} maxLength={60} placeholder="e.g. Student visa" className="input" />
            </label>
            <label className="block sm:col-span-2"><span className="label-sm">Start from</span>
              <select name="copyFrom" className="input" defaultValue="">
                <option value="">Empty – I&apos;ll add documents next</option>
                {templates.map((v) => <option key={v.id} value={v.id}>Copy {v.label} ({v.docs} document{v.docs === 1 ? "" : "s"})</option>)}
              </select>
            </label>
          </div>
          <div className="rounded-lg bg-[#f2f4f7] px-3 py-2.5 text-body text-ink-2" aria-live="polite">
            Will be named <span className="font-semibold text-ink">{country || "Country"} · {visa.trim() || "Visa type"}</span>
            {isNew && countryName.trim() && !existing && <span className="block text-small text-ink-3">{countryName.trim()} will be added to Countries. You can set its processing details there later.</span>}
          </div>
        </DialogBody>
        <DialogFooter><DialogClose /><Submit className="btn-dialog-primary" pending="Creating…">Create checklist</Submit></DialogFooter>
      </ActionForm>
    </Dialog>
  );
}

/** Left column: searchable list grouped by country; a dropdown on phones. */
export function ChecklistNav({ items, selected }: { items: { id: string; country: string; name: string; docs: number; required: number }[]; selected?: string }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  const s = q.trim().toLowerCase();
  const shown = items.filter((i) => !s || `${i.country} ${i.name}`.toLowerCase().includes(s));
  const countries = [...new Set(shown.map((i) => i.country))];
  if (!items.length) return <p className="text-body text-ink-3">No checklists yet. Click New to create one.</p>;
  return (
    <>
      <label className="block lg:hidden"><span className="sr-only">Checklist</span>
        <select value={selected} onChange={(e) => router.push(`/settings/templates?t=${e.target.value}`)} className="input">
          {[...new Set(items.map((i) => i.country))].map((c) => (
            <optgroup key={c} label={c}>{items.filter((i) => i.country === c).map((i) => <option key={i.id} value={i.id}>{c} · {i.name} ({i.docs})</option>)}</optgroup>
          ))}
        </select>
      </label>
      <div className="hidden lg:block">
        {items.length > 6 && (
          <label className="relative mb-3 block">
            <Icon name="search" className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a country" aria-label="Find a checklist" className="input pl-9" />
          </label>
        )}
        {countries.map((c) => (
          <div key={c} className="mb-2">
            <p className="px-3 pt-1 pb-1 text-overline font-semibold tracking-wide text-ink-3 uppercase">{c}</p>
            <ul>
              {shown.filter((i) => i.country === c).map((i) => (
                <li key={i.id}>
                  <Link href={`/settings/templates?t=${i.id}`} aria-current={i.id === selected ? "page" : undefined}
                    className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 ${i.id === selected ? "bg-brand-soft" : "hover:bg-[#f9fafb]"}`}>
                    <span className={`truncate text-body ${i.id === selected ? "font-semibold text-brand" : "font-medium text-ink"}`}>{i.name}</span>
                    <span className={`shrink-0 text-small ${i.docs ? "text-ink-3" : "text-[#b45309]"}`}>{i.docs ? `${i.docs} doc${i.docs === 1 ? "" : "s"}` : "Empty"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!shown.length && <p className="px-3 py-2 text-body text-ink-3">Nothing matches “{q}”.</p>}
      </div>
    </>
  );
}

/** ⋯ next to "Add documents": rename or delete the checklist. */
export function ChecklistActions({ id, name, country, used }: { id: string; name: string; country: string; used: number }) {
  const [open, setOpen] = useState<"rename" | "delete" | null>(null);
  return (
    <>
      <Menu label="Checklist actions">
        {(hide) => (
          <>
            <MenuItem onClick={() => { hide(); setOpen("rename"); }}>Rename visa type</MenuItem>
            <MenuItem danger onClick={() => { hide(); setOpen("delete"); }}>Delete checklist</MenuItem>
          </>
        )}
      </Menu>
      <Dialog open={open === "rename"} onClose={() => setOpen(null)} title="Rename visa type" sub={`Destination: ${country}`} width={440}>
        {open === "rename" && (
          <ActionForm action={renameTemplateForm}>
            <input type="hidden" name="id" value={id} />
            <DialogBody><label className="block"><span className="label-sm">Visa type</span><input name="name" required defaultValue={name} maxLength={60} className="input" autoFocus /></label></DialogBody>
            <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">Save name</Submit></DialogFooter>
          </ActionForm>
        )}
      </Dialog>
      <Dialog open={open === "delete"} onClose={() => setOpen(null)} title={used ? "Can't delete this checklist" : `Delete ${country} · ${name}?`} width={460}>
        {open === "delete" && (used ? (
          <>
            <DialogBody><p className="text-body text-ink-2">{used} application{used === 1 ? " uses" : "s use"} it, so it has to stay. You can rename it or remove documents from it instead.</p></DialogBody>
            <DialogFooter><DialogClose>OK</DialogClose></DialogFooter>
          </>
        ) : (
          <ActionForm action={deleteTemplateForm}>
            <input type="hidden" name="id" value={id} />
            <DialogBody><p className="text-body text-ink-2">The visa type and its document list are removed. Library documents stay in the library. This can&apos;t be undone.</p></DialogBody>
            <DialogFooter><DialogClose /><Submit className="btn-dialog-danger" pending="Deleting…">Delete checklist</Submit></DialogFooter>
          </ActionForm>
        ))}
      </Dialog>
    </>
  );
}

export function RequiredToggle({ id, required, label }: { id: string; required: boolean; label: string }) {
  const [on, setOn] = useState(required);
  const [pending, start] = useTransition();
  return (
    <span className="flex w-[108px] items-center gap-2 text-small text-ink-3" title={on ? "Customers must upload it" : "Customers can skip it"}>
      <Toggle checked={on} disabled={pending} onChange={(v) => { setOn(v); const fd = new FormData(); fd.set("id", id); start(() => toggleRequired(fd)); }} />
      <span className={on ? "text-ink" : ""} aria-label={`${label} is ${on ? "required" : "optional"}`}>{on ? "Required" : "Optional"}</span>
    </span>
  );
}

type Item = { id: string; name: string; instructions: string | null; required: boolean; how: string | null; type: string | null };

export function ChecklistRow({ item, lib, groups, n }: { item: Item; lib?: LibDoc; groups: ChecklistGroup[]; n: number }) {
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 sm:flex-nowrap">
      <span className="w-5 shrink-0 text-small text-ink-3 tabular-nums">{n}</span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-ink">{item.name}</p>
        <p className="truncate text-small text-ink-3">
          {[item.type, item.how, item.instructions].filter(Boolean).join(" · ") || "No instructions"}
        </p>
      </div>
      <span className="order-last basis-full pl-8 sm:order-none sm:basis-auto sm:pl-0"><RequiredToggle id={item.id} required={item.required} label={item.name} /></span>
      <Menu label={`Actions for ${item.name}`}>
        {(hide) => (
          <>
            {lib && <MenuItem onClick={() => { hide(); setOpen("edit"); }}>Edit document</MenuItem>}
            <MenuItem danger onClick={() => { hide(); setOpen("remove"); }}>Remove from checklist</MenuItem>
          </>
        )}
      </Menu>
      {lib && <DocDialog open={open === "edit"} onClose={() => setOpen(null)} doc={lib} groups={groups} />}
      <DeleteFromChecklist open={open === "remove"} onClose={() => setOpen(null)} id={item.id} name={item.name} />
    </li>
  );
}

type LibPick = { id: string; name: string; instructions: string | null; category: string };

/** "Add documents": pick from the library, or create a new one, without leaving the checklist. */
export function AddDocsDialog({ id, title, library, autoOpen }: { id: string; title: string; library: LibPick[]; autoOpen?: boolean }) {
  const [open, setOpen] = useState(!!autoOpen);
  const [round, setRound] = useState(0);
  const show = () => { setRound((r) => r + 1); setOpen(true); };
  return (
    <>
      <button type="button" onClick={show} className="btn-primary"><Icon name="plus" /> Add documents</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Add documents to ${title}`} width={600}>
        {open && <AddDocsBody key={round} id={id} library={library} />}
      </Dialog>
    </>
  );
}

function AddDocsBody({ id, library }: { id: string; library: LibPick[] }) {
  const [mode, setMode] = useState<"pick" | "new">(library.length ? "pick" : "new");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [optional, setOptional] = useState<Set<string>>(new Set());
  const flip = (set: Set<string>, setter: (s: Set<string>) => void, k: string) => { const s = new Set(set); if (s.has(k)) s.delete(k); else s.add(k); setter(s); };
  const s = q.trim().toLowerCase();
  const shown = useMemo(() => library.filter((l) => !s || `${l.name} ${l.instructions ?? ""} ${categoryLabel(l.category)}`.toLowerCase().includes(s)), [library, s]);
  return (
    <>
      <div className="px-6 pb-3">
        <div role="tablist" className="inline-flex h-10 w-full items-center gap-1 rounded-lg bg-[#eaecf0] p-1 sm:w-auto">
          {([["pick", "From library"], ["new", "Create new"]] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => setMode(k)}
              className={`h-8 flex-1 rounded-md px-4 text-body font-medium sm:flex-none ${mode === k ? "bg-white text-ink" : "text-ink-2 hover:text-ink"}`}>{l}</button>
          ))}
        </div>
      </div>
      {mode === "pick" ? (
        <ActionForm action={addDocsToChecklistForm}>
          <input type="hidden" name="visaTypeId" value={id} />
          {[...picked].map((k) => <input key={k} type="hidden" name="libraryIds" value={k} />)}
          {[...optional].filter((k) => picked.has(k)).map((k) => <input key={k} type="hidden" name="optional" value={k} />)}
          <div className="px-6">
            {library.length > 0 && (
              <label className="relative mb-2 block">
                <Icon name="search" className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
                <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the library" aria-label="Search the library" className="input pl-9" />
              </label>
            )}
          </div>
          <div className="max-h-[48vh] overflow-y-auto px-6 pb-4">
            {library.length === 0 && <p className="py-4 text-body text-ink-3">Every library document is already on this checklist. Use <button type="button" onClick={() => setMode("new")} className="font-medium text-brand hover:underline">Create new</button>.</p>}
            {DOC_CATEGORIES.map((c) => {
              const docs = shown.filter((l) => l.category === c.key);
              if (!docs.length) return null;
              return (
                <div key={c.key} className="pt-2">
                  <p className="pb-1 text-overline font-semibold tracking-wide text-ink-3 uppercase">{c.label}</p>
                  {docs.map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-3 rounded-md py-1.5">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <Check checked={picked.has(l.id)} onChange={() => flip(picked, setPicked, l.id)} />
                        <span className="min-w-0"><span className="block text-body font-medium text-ink">{l.name}</span>{l.instructions && <span className="block truncate text-small text-ink-3">{l.instructions}</span>}</span>
                      </label>
                      {picked.has(l.id) && (
                        <button type="button" onClick={() => flip(optional, setOptional, l.id)} aria-pressed={!optional.has(l.id)} title="Switch between Required and Optional"
                          className={`inline-flex h-7 w-[84px] shrink-0 items-center justify-center rounded-full text-small font-semibold ${optional.has(l.id) ? "bg-[#f2f4f7] text-ink-3" : "bg-brand-soft text-brand"}`}>
                          {optional.has(l.id) ? "Optional" : "Required"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
            {library.length > 0 && !shown.length && <p className="py-4 text-body text-ink-3">Nothing matches “{q}”. <button type="button" onClick={() => setMode("new")} className="font-medium text-brand hover:underline">Create it as a new document</button></p>}
          </div>
          <DialogFooter left={<Link href="/settings/library" className="text-small text-ink-3 underline hover:text-brand">Open the library</Link>}>
            <DialogClose />
            <Submit className="btn-dialog-primary" disabled={!picked.size} pending="Adding…">{picked.size ? `Add ${picked.size} document${picked.size === 1 ? "" : "s"}` : "Add documents"}</Submit>
          </DialogFooter>
        </ActionForm>
      ) : (
        <ActionForm action={saveLibraryDocForm}>
          <input type="hidden" name="addTo" value={id} />
          <DialogBody>
            <DocFields />
            <label className="flex items-center gap-2.5 text-body text-ink-2"><Check name="optional" /> Optional on this checklist (customers can skip it)</label>
            <p className="text-small text-ink-3">It&apos;s also saved to the library, so you can add it to other countries later.</p>
          </DialogBody>
          <DialogFooter><DialogClose /><Submit className="btn-dialog-primary" pending="Adding…">Create and add</Submit></DialogFooter>
        </ActionForm>
      )}
    </>
  );
}
