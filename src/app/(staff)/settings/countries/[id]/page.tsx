import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/permissions";
import { PROCESS_LABEL } from "@/lib/rules";
import { Field, Icon } from "@/components/ui";
import { ActionForm, ConfirmButton, Submit } from "@/components/client";
import { addVisaTypeForm, deleteCountryForm, deleteVisaTypeForm, updateCountryForm, updateVisaTypeForm } from "../../actions";

export default async function CountryPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("settings.manage");
  const { id } = await params;
  const c = await db.country.findFirst({
    where: { id, organizationId: u.organizationId },
    include: { visaTypes: { orderBy: { name: "asc" }, include: { templates: { orderBy: { sortOrder: "asc" } }, _count: { select: { applications: true } } } } },
  });
  if (!c) notFound();
  const docs = can(u, "settings.documents");
  const used = c.visaTypes.reduce((n, v) => n + v._count.applications, 0);
  return (
    <div className="space-y-6">
      <Link href="/settings/countries" className="inline-flex items-center gap-1 text-body text-ink-3 hover:text-brand"><Icon name="chevron-left" /> All countries</Link>

      <section className="card p-6">
        <h2 className="mb-4 text-heading font-semibold text-ink">{c.name} details</h2>
        <ActionForm action={updateCountryForm} inline className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="id" value={c.id} />
          <Field label="Name"><input name="name" required defaultValue={c.name} className="input" /></Field>
          <Field label="Code"><input name="code" required maxLength={3} defaultValue={c.code} className="input uppercase" /></Field>
          <Field label="Process">
            <select name="processType" defaultValue={c.processType} className="input">{Object.entries(PROCESS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          <Field label="Typical processing days"><input name="days" type="number" min={1} max={365} defaultValue={c.typicalProcessingDays} className="input" /></Field>
          <div className="sm:col-span-2 lg:col-span-4"><Field label="Notes for staff (shown on bookings and applications)"><textarea maxLength={2000} name="notes" rows={2} defaultValue={c.notes ?? ""} className="input h-auto py-2" /></Field></div>
          <div className="flex justify-end sm:col-span-2 lg:col-span-4">
            <Submit className="btn-primary">Save country</Submit>
          </div>
        </ActionForm>
      </section>

      {c.visaTypes.length === 0 && <div className="card px-6 py-10 text-center text-body text-ink-3">No visa types yet. Add the first one below.</div>}

      {c.visaTypes.map((v) => (
        <section key={v.id} className="card">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line px-6 py-4">
            <ActionForm action={updateVisaTypeForm} inline className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="id" value={v.id} />
              <Field label="Visa type"><input name="name" required defaultValue={v.name} className="input font-medium" /></Field>
              <Field label="Processing days"><input name="days" type="number" min={1} max={365} defaultValue={v.processingDays ?? ""} placeholder={String(c.typicalProcessingDays)} className="input w-32" /></Field>
              <Submit className="btn-secondary">Save</Submit>
            </ActionForm>
            {v._count.applications ? (
              <span className="text-small text-ink-3">Used by {v._count.applications} application{v._count.applications === 1 ? "" : "s"}</span>
            ) : (
              <ActionForm action={deleteVisaTypeForm} inline>
                <input type="hidden" name="id" value={v.id} />
                <ConfirmButton message={`Delete the ${v.name} visa type and its document list?`} className="btn-ghost text-danger">Delete visa type</ConfirmButton>
              </ActionForm>
            )}
          </div>
          {v.templates.length === 0 ? (
            <p className="px-6 py-4 text-body text-[#b45309]">No documents yet. New applications for this visa start with an empty checklist.</p>
          ) : (
            <ul className="flex flex-wrap gap-2 px-6 py-4">
              {v.templates.map((t) => (
                <li key={t.id} className={`rounded-full px-3 py-1 text-small ${t.required ? "bg-[#f2f4f7] text-ink" : "border border-line text-ink-3"}`}>{t.name}{!t.required && " · optional"}</li>
              ))}
            </ul>
          )}
          <div className="flex items-center justify-between gap-3 border-t border-line px-6 py-3">
            <span className="text-small text-ink-3">{v.templates.length} document{v.templates.length === 1 ? "" : "s"} · {v.templates.filter((t) => t.required).length} required</span>
            {docs ? <Link href={`/settings/templates?t=${v.id}`} className="inline-flex items-center gap-1 text-body font-medium text-brand hover:underline">Edit checklist <Icon name="chevron-right" /></Link>
              : <span className="text-small text-ink-3">Editing needs the Documents &amp; checklists permission.</span>}
          </div>
        </section>
      ))}

      <section className="card p-6">
        <h2 className="mb-4 text-heading font-semibold text-ink">Add visa type</h2>
        <ActionForm action={addVisaTypeForm} inline resetOnSuccess className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="countryId" value={c.id} />
          <Field label="Name"><input name="name" required placeholder="e.g. Business" className="input" /></Field>
          <Field label="Processing days"><input name="days" type="number" min={1} max={365} placeholder={String(c.typicalProcessingDays)} className="input w-32" /></Field>
          {c.visaTypes.length > 0 && (
            <Field label="Copy documents from">
              <select name="copyFrom" className="input"><option value="">Start empty</option>{c.visaTypes.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.templates.length})</option>)}</select>
            </Field>
          )}
          <Submit className="btn-secondary" pending="Adding…">Add visa type</Submit>
        </ActionForm>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#fecdca] px-6 py-4">
        <div>
          <p className="text-body font-semibold text-ink">Delete {c.name}</p>
          <p className="text-small text-ink-3">{used ? `Not possible: ${used} application${used === 1 ? " uses" : "s use"} this country.` : "Removes the country and all its visa types. Bookings keep their details."}</p>
        </div>
        {!used && (
          <ActionForm action={deleteCountryForm} inline>
            <input type="hidden" name="id" value={c.id} />
            <ConfirmButton message={`Delete ${c.name} and all its visa types? This can't be undone.`} className="btn-danger">Delete country</ConfirmButton>
          </ActionForm>
        )}
      </section>
    </div>
  );
}
