"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ProcessType } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { int, reqStr, str } from "@/lib/forms";
import { PROCESS_LABEL } from "@/lib/rules";
import { suggestCode } from "@/lib/countries";
import { flash } from "@/lib/flash";
import type { FormState } from "@/lib/form-state";
import { requireFor, run, UserError } from "@/lib/safe-action";
import { readIntIn, readText } from "@/lib/read";

async function ownCountry(orgId: string, id: string) {
  const c = await db.country.findFirst({ where: { id, organizationId: orgId } });
  if (!c) throw new UserError("This country no longer exists. Refresh the page.");
  return c;
}
async function ownVisaType(orgId: string, id: string) {
  const v = await db.visaType.findFirst({ where: { id, country: { organizationId: orgId } } });
  if (!v) throw new UserError("This visa type no longer exists. Refresh the page.");
  return v;
}
const PROCESS_TYPES = Object.keys(PROCESS_LABEL) as ProcessType[];

/** Validates the country fields shared by create and update. */
async function countryFields(orgId: string, fd: FormData, selfId?: string) {
  const name = str(fd, "name");
  if (!name) throw new UserError("Enter the country name.");
  if (name.length > 60) throw new UserError("Keep the country name under 60 characters.");
  const others = await db.country.findMany({ where: { organizationId: orgId, id: selfId ? { not: selfId } : undefined }, select: { name: true, code: true } });
  if (others.some((o) => o.name.toLowerCase() === name.toLowerCase())) throw new UserError(`${name} is already in your country list.`);
  const code = (str(fd, "code") ?? suggestCode(name, others.map((o) => o.code))).toUpperCase();
  if (!/^[A-Z]{2,3}$/.test(code)) throw new UserError("The country code needs 2 or 3 letters, for example “FR”.");
  const clash = others.find((o) => o.code.toUpperCase() === code);
  if (clash) throw new UserError(`Code ${code} is already used by ${clash.name}. Pick a different code.`);
  const processType = (str(fd, "processType") ?? "EMBASSY_SUBMISSION") as ProcessType;
  if (!PROCESS_TYPES.includes(processType)) throw new UserError("Choose how the visa is processed.");
  return { name, code, processType, typicalProcessingDays: days(fd, "days") ?? 15 };
}
/** Whole days between 1 and 365, or null when left empty. */
function days(fd: FormData, k: string) {
  const n = int(fd, k);
  if (n === null) return null;
  if (!Number.isFinite(n) || n < 1 || n > 365) throw new UserError("Processing days must be between 1 and 365.");
  return n;
}
async function uniqueVisaName(countryId: string, name: string | null, selfId?: string) {
  if (!name) throw new UserError("Enter the visa type name, for example “Business”.");
  if (name.length > 60) throw new UserError("Keep the visa type name under 60 characters.");
  if (await db.visaType.findFirst({ where: { countryId, id: selfId ? { not: selfId } : undefined, name: { equals: name, mode: "insensitive" } } })) {
    throw new UserError(`This country already has a “${name}” visa type.`);
  }
  return name;
}
const refresh = (countryId?: string) => {
  revalidatePath("/settings/countries");
  revalidatePath("/settings/templates");
  if (countryId) revalidatePath(`/settings/countries/${countryId}`);
};

export async function createCountryForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.manage");
    const data = await countryFields(u.organizationId, fd);
    const visa = str(fd, "visaType") ?? "Tourist";
    const c = await db.country.create({ data: { ...data, organizationId: u.organizationId, visaTypes: { create: { name: visa } } } });
    await flash(`${c.name} added. Now set up the documents for ${visa}.`);
    refresh();
    return `/settings/countries/${c.id}`;
  });
}

export async function updateCountryForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.manage");
    const c = await ownCountry(u.organizationId, reqStr(fd, "id"));
    const data = await countryFields(u.organizationId, fd, c.id);
    await db.country.update({ where: { id: c.id }, data: { ...data, typicalProcessingDays: data.typicalProcessingDays ?? c.typicalProcessingDays, notes: readText(fd, "notes", 2000, "Notes") } });
    await flash(`${data.name} saved.`);
    refresh(c.id);
  });
}

export async function deleteCountryForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.manage");
    const c = await ownCountry(u.organizationId, reqStr(fd, "id"));
    const used = await db.application.count({ where: { visaType: { countryId: c.id } } });
    if (used) throw new UserError(`${c.name} has ${used} application${used === 1 ? "" : "s"}, so it can't be deleted.`);
    await db.booking.updateMany({ where: { destinationCountryId: c.id }, data: { destinationCountryId: null } });
    await db.country.delete({ where: { id: c.id } });
    await flash(`${c.name} deleted.`);
    refresh();
    // Server-side redirect: refreshing the deleted country's own page first would show a 404.
    redirect("/settings/countries");
  });
}

export async function addVisaTypeForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.manage");
    const c = await ownCountry(u.organizationId, reqStr(fd, "countryId"));
    const name = await uniqueVisaName(c.id, str(fd, "name"));
    const copyFrom = str(fd, "copyFrom");
    const src = copyFrom ? await db.visaType.findFirst({ where: { id: copyFrom, countryId: c.id }, include: { templates: true } }) : null;
    await db.visaType.create({
      data: {
        countryId: c.id, name, processingDays: days(fd, "days"),
        templates: src ? { create: src.templates.map(({ name, instructions, required, handledBy, reuseKey, sortOrder, libraryDocumentId }) => ({ name, instructions, required, handledBy, reuseKey, sortOrder, libraryDocumentId })) } : undefined,
      },
    });
    await flash(`${name} added to ${c.name}${src ? ` with ${src.templates.length} documents` : ""}.`);
    refresh(c.id);
  });
}

export async function updateVisaTypeForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.manage");
    const v = await ownVisaType(u.organizationId, reqStr(fd, "id"));
    const name = await uniqueVisaName(v.countryId, str(fd, "name"), v.id);
    await db.visaType.update({ where: { id: v.id }, data: { name, processingDays: days(fd, "days") } });
    await flash(`${name} saved.`);
    refresh(v.countryId);
  });
}

export async function deleteVisaTypeForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireFor("settings.manage");
    const v = await ownVisaType(u.organizationId, reqStr(fd, "id"));
    const used = await db.application.count({ where: { visaTypeId: v.id } });
    if (used) throw new UserError(`${v.name} has ${used} application${used === 1 ? "" : "s"}, so it can't be deleted. Rename it instead.`);
    await db.visaType.delete({ where: { id: v.id } });
    await flash(`${v.name} deleted.`);
    refresh(v.countryId);
  });
}

export async function saveReminderSettings(prev: FormState, fd: FormData): Promise<FormState> {
  return run(prev, async () => {
  const u = await requirePermission("settings.manage");
  const org = await db.organization.findUniqueOrThrow({ where: { id: u.organizationId } });
  const name = readText(fd, "orgName", 100, "Business name") ?? org.name;
  if (name.length < 2) throw new UserError("Enter your business name.");
  await db.organization.update({
    where: { id: org.id },
    data: {
      name,
      settings: {
        reminderFirstDays: readIntIn(fd, "reminderFirstDays", 1, 30, "First reminder"),
        reminderEveryDays: readIntIn(fd, "reminderEveryDays", 1, 30, "Repeat every"),
        reminderMax: readIntIn(fd, "reminderMax", 0, 10, "Maximum reminders"),
        docDueDays: readIntIn(fd, "docDueDays", 1, 60, "Documents due within"),
      },
    },
  });
  await flash("Settings saved.");
  revalidatePath("/settings/reminders");
  });
}
