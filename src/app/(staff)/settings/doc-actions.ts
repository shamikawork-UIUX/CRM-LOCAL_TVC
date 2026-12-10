"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { DocHandledBy } from "@prisma/client";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { can, requirePermission, staffActor, type Staff } from "@/lib/permissions";
import { reqStr, str } from "@/lib/forms";
import { flash } from "@/lib/flash";
import { suggestCode } from "@/lib/countries";
import { isCategory, isHandled, REUSE_OPTIONS } from "@/lib/doc-catalog";
import type { FormState } from "@/lib/form-state";
import { requireFor, run, UserError } from "@/lib/safe-action";
import { readText } from "@/lib/read";

async function ownVisaType(u: Staff, id: string) {
  const v = await db.visaType.findFirst({ where: { id, country: { organizationId: u.organizationId } }, include: { country: true } });
  if (!v) throw new Error("Template not found");
  return v;
}
const done = (id?: string) => {
  revalidatePath("/settings/templates");
  revalidatePath("/settings/library");
  if (id) redirect(`/settings/templates?t=${id}`);
};

/**
 * New template = a visa type for a country (existing or new), optionally copying another template's
 * documents. Returns where to go next so the person can add documents straight away.
 */
export async function createTemplateForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.documents");
    const visa = str(fd, "visaName");
    if (!visa) throw new UserError("Enter the visa type, for example “Student visa”.");
    if (visa.length > 60) throw new UserError("Keep the visa type under 60 characters.");

    const countryId = str(fd, "countryId");
    let c;
    if (countryId && countryId !== "new") {
      c = await db.country.findFirst({ where: { id: countryId, organizationId: u.organizationId } });
      if (!c) throw new UserError("That country no longer exists. Refresh the page and try again.");
    } else {
      const name = str(fd, "countryName");
      if (!name) throw new UserError("Choose a country, or enter the name of a new one.");
      c = await db.country.findFirst({ where: { organizationId: u.organizationId, name: { equals: name, mode: "insensitive" } } });
      if (!c && !can(u, "settings.manage")) throw new UserError("Adding a new country needs the Countries permission. Pick an existing country, or ask a Super Admin.");
      if (!c) {
        const all = await db.country.findMany({ where: { organizationId: u.organizationId }, select: { name: true, code: true } });
        const code = (str(fd, "countryCode") ?? suggestCode(name, all.map((x) => x.code))).toUpperCase();
        if (!/^[A-Z]{2,3}$/.test(code)) throw new UserError("The country code needs 2 or 3 letters, for example “FR”.");
        const clash = all.find((x) => x.code.toUpperCase() === code);
        if (clash) throw new UserError(`Code ${code} is already used by ${clash.name}. Pick a different code.`);
        c = await db.country.create({ data: { organizationId: u.organizationId, name, code, processType: "EMBASSY_SUBMISSION", typicalProcessingDays: 15 } });
      }
    }
    if (await db.visaType.findFirst({ where: { countryId: c.id, name: { equals: visa, mode: "insensitive" } } })) {
      throw new UserError(`${c.name} · ${visa} already exists. Pick it from the list on the left instead.`);
    }
    const from = str(fd, "copyFrom");
    const source = from ? await ownVisaType(u, from).then((v) => db.documentTemplate.findMany({ where: { visaTypeId: v.id }, orderBy: { sortOrder: "asc" } })) : [];
    const v = await db.visaType.create({
      data: {
        countryId: c.id, name: visa,
        templates: { create: source.map(({ name, instructions, required, handledBy, reuseKey, sortOrder, libraryDocumentId }) => ({ name, instructions, required, handledBy, reuseKey, sortOrder, libraryDocumentId })) },
      },
    });
    await logActivity(db, u.organizationId, "SETTINGS", v.id, staffActor(u), "settings_changed", { note: `Template ${c.name} · ${visa} created` });
    await flash(source.length ? `Template ${c.name} · ${visa} created with ${source.length} documents.` : `Template ${c.name} · ${visa} created. Now add its documents.`);
    revalidatePath("/settings/templates");
    revalidatePath("/settings/countries");
    return `/settings/templates?t=${v.id}${source.length ? "" : "&new=1"}`;
  });
}

export async function renameTemplateForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.documents");
    const v = await ownVisaType(u, reqStr(fd, "id"));
    const name = str(fd, "name");
    if (!name) throw new UserError("Enter a name for the visa type.");
    if (await db.visaType.findFirst({ where: { countryId: v.countryId, id: { not: v.id }, name: { equals: name, mode: "insensitive" } } })) {
      throw new UserError(`${v.country.name} already has a “${name}” template.`);
    }
    await db.visaType.update({ where: { id: v.id }, data: { name } });
    await flash("Template renamed.");
    revalidatePath("/settings/templates");
  });
}

export async function deleteTemplateForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.documents");
    const v = await ownVisaType(u, reqStr(fd, "id"));
    if (await db.application.count({ where: { visaTypeId: v.id } })) throw new UserError("This template is used by applications and can't be deleted. Rename it instead.");
    await db.visaType.delete({ where: { id: v.id } });
    await flash(`Template ${v.country.name} · ${v.name} deleted.`);
    revalidatePath("/settings/templates");
    revalidatePath("/settings/countries");
    return "/settings/templates";
  });
}

// ---------- checklists ----------

type Lib = { id: string; name: string; instructions: string | null; handledBy: DocHandledBy; reuseKey: string | null };

/** Adds a library document to each checklist that doesn't have it yet. Returns how many it was added to. */
async function addToChecklists(orgId: string, lib: Lib, visaTypeIds: string[], required: boolean) {
  if (!visaTypeIds.length) return 0;
  const types = await db.visaType.findMany({ where: { id: { in: visaTypeIds }, country: { organizationId: orgId } }, include: { templates: { select: { libraryDocumentId: true, name: true, sortOrder: true } } } });
  let added = 0;
  for (const v of types) {
    if (v.templates.some((t) => t.libraryDocumentId === lib.id || t.name.toLowerCase() === lib.name.toLowerCase())) continue;
    const order = v.templates.reduce((m, t) => Math.max(m, t.sortOrder), -1) + 1;
    await db.documentTemplate.create({ data: { visaTypeId: v.id, libraryDocumentId: lib.id, name: lib.name, instructions: lib.instructions, handledBy: lib.handledBy, reuseKey: lib.reuseKey, required, sortOrder: order } });
    added++;
  }
  return added;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Checklist → "Add documents": picks from the library. Unticked "Required" boxes make them optional. */
export async function addDocsToChecklistForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.documents");
    const v = await ownVisaType(u, reqStr(fd, "visaTypeId"));
    const ids = fd.getAll("libraryIds").map(String);
    if (!ids.length) throw new UserError("Tick at least one document to add.");
    const optional = new Set(fd.getAll("optional").map(String));
    const lib = await db.libraryDocument.findMany({ where: { organizationId: u.organizationId, id: { in: ids } }, orderBy: { name: "asc" } });
    let n = 0;
    for (const l of lib) n += await addToChecklists(u.organizationId, l, [v.id], !optional.has(l.id));
    await logActivity(db, u.organizationId, "SETTINGS", v.id, staffActor(u), "settings_changed", { note: `${n} document(s) added to ${v.country.name} · ${v.name}` });
    await flash(`${plural(n, "document")} added to ${v.country.name} · ${v.name}.`);
    done();
  });
}

export async function toggleRequired(fd: FormData) {
  const u = await requirePermission("settings.documents");
  const t = await db.documentTemplate.findFirst({ where: { id: reqStr(fd, "id"), visaType: { country: { organizationId: u.organizationId } } } });
  if (!t) return;
  await db.documentTemplate.update({ where: { id: t.id }, data: { required: !t.required } });
  done();
}

export async function removeChecklistDocForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.documents");
    const t = await db.documentTemplate.findFirst({ where: { id: reqStr(fd, "id"), visaType: { country: { organizationId: u.organizationId } } }, include: { visaType: { include: { country: true } } } });
    if (!t) throw new UserError("It was already removed. Refresh the page.");
    await db.documentTemplate.delete({ where: { id: t.id } });
    await logActivity(db, u.organizationId, "SETTINGS", t.visaTypeId, staffActor(u), "settings_changed", { note: `${t.name} removed from ${t.visaType.country.name} · ${t.visaType.name}` });
    await flash(`${t.name} removed from this checklist. Applications already started keep it.`);
    done();
  });
}

// ---------- library ----------

function libData(fd: FormData) {
  const name = (str(fd, "name") ?? "").replace(/\s+/g, " ").trim();
  if (!name) throw new UserError("Give the document a name, for example “Bank statements (last 6 months)”.");
  if (name.length > 120) throw new UserError("Keep the name under 120 characters.");
  const category = str(fd, "category");
  const reuse = str(fd, "reuseKey");
  return {
    name,
    instructions: readText(fd, "instructions", 1000, "Instructions"),
    category: isCategory(category) ? category : "OTHER",
    handledBy: (isHandled(fd.get("handledBy")) ? fd.get("handledBy") : "AGENCY_COLLECTS") as DocHandledBy,
    reuseKey: REUSE_OPTIONS.some((r) => r.key && r.key === reuse) ? reuse : null,
  };
}

/**
 * Create or edit a library document. Editing updates every checklist that uses it
 * (applications already started keep their own copy). "addTo" also puts it on checklists.
 */
export async function saveLibraryDocForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.documents");
    const id = str(fd, "id");
    const data = libData(fd);
    const clash = await db.libraryDocument.findFirst({ where: { organizationId: u.organizationId, id: id ? { not: id } : undefined, name: { equals: data.name, mode: "insensitive" } } });
    if (clash) throw new UserError(`“${clash.name}” is already in the library. Use that one, or pick a different name.`);
    let lib;
    if (id) {
      const old = await db.libraryDocument.findFirst({ where: { id, organizationId: u.organizationId } });
      if (!old) throw new UserError("This document was deleted. Refresh the page.");
      lib = await db.libraryDocument.update({ where: { id }, data });
      await db.documentTemplate.updateMany({ where: { libraryDocumentId: id }, data: { name: data.name, instructions: data.instructions, handledBy: data.handledBy, reuseKey: data.reuseKey } });
    } else {
      lib = await db.libraryDocument.create({ data: { ...data, organizationId: u.organizationId } });
    }
    const added = await addToChecklists(u.organizationId, lib, fd.getAll("addTo").map(String), fd.get("optional") !== "on");
    await logActivity(db, u.organizationId, "SETTINGS", lib.id, staffActor(u), "settings_changed", { note: `Library document ${lib.name} ${id ? "updated" : "created"}` });
    await flash(id ? `${lib.name} saved${added ? ` and added to ${plural(added, "checklist")}` : ""}.` : `${lib.name} created${added ? ` and added to ${plural(added, "checklist")}` : ""}.`);
    done();
  });
}

/** Puts one library document on several checklists at once. */
export async function assignLibraryDocForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.documents");
    const lib = await db.libraryDocument.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
    if (!lib) throw new UserError("This document was deleted. Refresh the page.");
    const ids = fd.getAll("addTo").map(String);
    if (!ids.length) throw new UserError("Tick at least one checklist.");
    const added = await addToChecklists(u.organizationId, lib, ids, fd.get("optional") !== "on");
    await flash(added ? `${lib.name} added to ${plural(added, "checklist")}.` : `${lib.name} was already on those checklists.`);
    done();
  });
}

/** Deletes from the library; optionally also from every checklist that uses it. */
export async function deleteLibraryDocForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.documents");
    const l = await db.libraryDocument.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
    if (!l) throw new UserError("It was already deleted. Refresh the page.");
    const removed = fd.get("alsoRemove") === "on" ? (await db.documentTemplate.deleteMany({ where: { libraryDocumentId: l.id } })).count : 0;
    await db.libraryDocument.delete({ where: { id: l.id } });
    await logActivity(db, u.organizationId, "SETTINGS", l.id, staffActor(u), "settings_changed", { note: `Library document ${l.name} deleted` });
    await flash(removed ? `${l.name} deleted and removed from ${plural(removed, "checklist")}.` : `${l.name} deleted from the library.`);
    done();
  });
}
