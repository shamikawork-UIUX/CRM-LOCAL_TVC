"use server";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { requireAdmin, staffActor } from "@/lib/permissions";
import { reqStr, str } from "@/lib/forms";
import { HOURS, PRESETS, cleanPerms, readAccess, roleAccess, type Access, type BuiltIn, type Scope } from "@/lib/access";
import type { FormState } from "@/lib/form-state";
import { run, UserError } from "@/lib/safe-action";
import type { Staff } from "@/lib/permissions";
import { appBaseUrl, emailEnabled, sendMail } from "@/lib/email";
import { generatePassword, passwordProblem } from "@/lib/passwords";
import { savePhoto } from "@/lib/staff-photo";
import { flash } from "@/lib/flash";
import { readEmail, readName, readPhone } from "@/lib/read";


export type Creds = { name: string; email: string; password: string; url: string; phone: string | null; emailed: boolean; emailOn: boolean };
export type StaffFormState = FormState & { creds?: Creds };


/** Runs a staff form action and passes back login details to show once (never stored in plain text). */
async function runCreds(prev: StaffFormState, fn: () => Promise<Creds | void>): Promise<StaffFormState> {
  const out: { creds?: Creds } = {};
  const r = await run(prev, async () => { out.creds = (await fn()) ?? undefined; });
  return r.ok && out.creds ? { ...r, creds: out.creds } : r;
}

async function loginDetails(user: { name: string; email: string; phone: string | null; role: string }, password: string, sendEmail: boolean, mustChange: boolean): Promise<Creds> {
  const url = `${await appBaseUrl()}/login`;
  const { sent } = sendEmail
    ? await sendMail({
        to: user.email,
        subject: "Your TVC Visa Management account",
        heading: `Hi ${user.name}`,
        lines: [
          "Your account is ready. Sign in with:",
          `Email: ${user.email}`,
          `Password: ${password}`,
          ...(mustChange ? ["You'll choose your own password the first time you sign in."] : []),
        ],
        cta: { label: "Sign in", url },
      })
    : { sent: false };
  return { name: user.name, email: user.email, password, url, phone: user.phone, emailed: sent, emailOn: emailEnabled };
}

function readPassword(fd: FormData) {
  const pw = String(fd.get("password") ?? "").trim() || generatePassword();
  const problem = passwordProblem(pw);
  if (problem) throw new UserError(`Password: ${problem}`);
  return pw;
}

/** Super Admin adds a staff member with a password they can share straight away. */
export async function addStaffForm(prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  return runCreds(prev, async () => {
    const u = await requireAdmin();
    const name = readName(fd, "name", "Full name");
    const email = readEmail(fd, "email", true)!;
    const clash = await db.user.findUnique({ where: { email }, select: { name: true } });
    if (clash) throw new UserError(`${clash.name} already uses ${email}. Use a different email address.`);
    const password = readPassword(fd);
    const mustChange = fd.get("mustChange") === "on";
    const role = str(fd, "role") ?? "SALES_PERSON";
    const admin = role === "ADMIN";
    const hours = HOURS[(str(fd, "hours") ?? "weekdays-9-5") as keyof typeof HOURS] ?? HOURS["weekdays-9-5"];
    const access = admin ? {} : await startingAccess(u, role, "OWN");
    const user = await db.user.create({
      data: {
        organizationId: u.organizationId, name, email, phone: readPhone(fd), role: admin ? "ADMIN" : "SALES",
        passwordHash: await bcrypt.hash(password, 10), mustChangePassword: mustChange,
        workDays: [...hours.days], workStart: hours.start, workEnd: hours.end, access,
      },
    });
    const photo = str(fd, "photo");
    if (photo) await db.user.update({ where: { id: user.id }, data: { photoKey: await savePhoto(user.id, photo) } });
    await logActivity(db, u.organizationId, "STAFF", user.id, staffActor(u), "staff_added", { to: user.name });
    revalidatePath("/staff");
    return loginDetails(user, password, fd.get("sendEmail") === "on", mustChange);
  });
}

/** Edit profile: photo, name, email, phone and working hours. Anyone can be edited, including yourself. */
export async function updateStaffForm(prev: FormState, fd: FormData): Promise<FormState> {
  return run(prev, async () => {
    const u = await requireAdmin();
    const target = await db.user.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
    if (!target) throw new UserError("This account no longer exists. Refresh the page.");
    const name = readName(fd, "name", "Full name");
    const email = readEmail(fd, "email", true)!;
    if (email !== target.email) {
      const clash = await db.user.findUnique({ where: { email }, select: { name: true } });
      if (clash) throw new UserError(`${clash.name} already uses ${email}.`);
    }
    const days = fd.getAll("workDays").map(Number).filter((n) => n >= 1 && n <= 7);
    const workStart = str(fd, "workStart") ?? target.workStart, workEnd = str(fd, "workEnd") ?? target.workEnd;
    if (!/^\d{2}:\d{2}$/.test(workStart) || !/^\d{2}:\d{2}$/.test(workEnd)) throw new UserError("Working hours need a start and end time.");
    if (workEnd <= workStart) throw new UserError("Working hours: the end time must be after the start time.");
    const photo = str(fd, "photo");
    const photoKey = photo === "remove" ? null : photo ? await savePhoto(target.id, photo) : target.photoKey;
    await db.user.update({
      where: { id: target.id },
      data: {
        name, email, phone: readPhone(fd), photoKey,
        workDays: days.length ? days : target.workDays, workStart, workEnd,
      },
    });
    await logActivity(db, u.organizationId, "STAFF", target.id, staffActor(u), "staff_updated", { to: name });
    await flash(target.id === u.id ? "Your profile was updated." : `${name} updated.`);
    revalidatePath("/", "layout");
  });
}

/** Gives someone a new password (and ends a pending invitation). Shows it once so it can be shared. */
export async function resetPasswordForm(prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  return runCreds(prev, async () => {
    const u = await requireAdmin();
    const target = await db.user.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
    if (!target) throw new UserError("This account no longer exists. Refresh the page.");
    if (target.id === u.id) throw new UserError("Change your own password from your profile menu instead.");
    const password = readPassword(fd);
    const mustChange = fd.get("mustChange") === "on";
    await db.user.update({ where: { id: target.id }, data: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: mustChange, inviteTokenHash: null, inviteExpiresAt: null } });
    await logActivity(db, u.organizationId, "STAFF", target.id, staffActor(u), "staff_updated", { to: target.name, note: "password reset" });
    revalidatePath("/staff");
    return loginDetails(target, password, fd.get("sendEmail") === "on", mustChange);
  });
}

/** Suspend (can't sign in; signed-in sessions stop on their next click) or reactivate. */
export async function setStaffActive(fd: FormData) {
  const u = await requireAdmin();
  const target = await db.user.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
  if (!target || target.id === u.id) throw new Error("You can't suspend your own account.");
  const active = fd.get("active") === "1";
  if (!active && target.role === "ADMIN" && (await db.user.count({ where: { organizationId: u.organizationId, role: "ADMIN", active: true } })) <= 1) {
    throw new Error("You can't suspend the last active Super Admin.");
  }
  await db.user.update({ where: { id: target.id }, data: { active } });
  await logActivity(db, u.organizationId, "STAFF", target.id, staffActor(u), active ? "staff_reactivated" : "staff_suspended", { to: target.name });
  await flash(active ? `${target.name} can sign in again.` : `${target.name} is suspended. Their open work shows on the dashboard for reassigning.`);
  revalidatePath("/staff");
  revalidatePath("/dashboard");
}

// ---------- permissions, saved roles, Super Admin ----------

const BUILT_INS = Object.keys(PRESETS) as BuiltIn[];

/** Access from a picker value: a built-in preset ("SALES_PERSON") or a saved role ("role:<id>"). */
async function startingAccess(u: Staff, value: string, scope: Scope): Promise<Access> {
  if (value.startsWith("role:")) {
    const role = await db.staffRole.findFirst({ where: { id: value.slice(5), organizationId: u.organizationId } });
    if (!role) throw new UserError("That role was deleted. Pick another one.");
    return roleAccess(role, scope);
  }
  const preset = BUILT_INS.includes(value as BuiltIn) ? (value as BuiltIn) : "SALES_PERSON";
  return { preset, scope, perms: PRESETS[preset].perms };
}

async function salesTarget(u: Staff, id: string) {
  const t = await db.user.findFirst({ where: { id, organizationId: u.organizationId, role: "SALES" } });
  if (!t) throw new UserError("This person isn't a Visa Consultant any more. Refresh the page.");
  return t;
}

/** Rewrites the copy of a role's permissions held by everyone who uses it. Returns how many changed. */
async function syncRole(orgId: string, role: { id: string; name: string; perms: string[] }) {
  const users = await db.user.findMany({ where: { organizationId: orgId, role: "SALES", access: { path: ["roleId"], equals: role.id } } });
  for (const x of users) await db.user.update({ where: { id: x.id }, data: { access: roleAccess(role, readAccess(x.access).scope) } });
  return users.length;
}

async function uniqueRoleName(orgId: string, raw: string | null, selfId?: string) {
  const name = raw?.trim();
  if (!name) throw new UserError("Give the role a name, for example “Document manager”.");
  if (name.length > 40) throw new UserError("Keep the role name under 40 characters.");
  if (BUILT_INS.some((b) => PRESETS[b].label.toLowerCase() === name.toLowerCase())) throw new UserError(`“${name}” is a built-in role. Pick a different name.`);
  const clash = await db.staffRole.findFirst({ where: { organizationId: orgId, id: selfId ? { not: selfId } : undefined, name: { equals: name, mode: "insensitive" } } });
  if (clash) throw new UserError(`There's already a role called “${clash.name}”. Pick it from the Role list instead.`);
  return name;
}

/**
 * One form, three intents:
 *  save        – give this person the picked preset / saved role / custom switches
 *  new-role    – save the custom switches as a named role and give it to this person
 *  update-role – change a saved role's permissions for everyone who has it
 */
export async function savePermissionsForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireAdmin();
    const target = await salesTarget(u, reqStr(fd, "id"));
    const scope: Scope = str(fd, "scope") === "ALL" ? "ALL" : "OWN";
    const perms = cleanPerms(fd.getAll("perms").map(String));
    const intent = str(fd, "intent") ?? "save";
    const first = target.name.split(" ")[0];

    if (intent === "new-role") {
      const name = await uniqueRoleName(u.organizationId, str(fd, "roleName"));
      if (!perms.length) throw new UserError("Turn on at least one permission before saving a role.");
      const role = await db.staffRole.create({ data: { organizationId: u.organizationId, name, perms } });
      await db.user.update({ where: { id: target.id }, data: { access: roleAccess(role, scope) } });
      await logActivity(db, u.organizationId, "STAFF", target.id, staffActor(u), "permissions_changed", { to: target.name, note: `new role ${name}` });
      await flash(`Role “${name}” saved and given to ${first}. You can now pick it for anyone.`);
    } else if (intent === "update-role") {
      const role = await db.staffRole.findFirst({ where: { id: reqStr(fd, "roleId"), organizationId: u.organizationId } });
      if (!role) throw new UserError("That role was deleted. Refresh the page.");
      if (!perms.length) throw new UserError("A role needs at least one permission.");
      const updated = await db.staffRole.update({ where: { id: role.id }, data: { perms } });
      await db.user.update({ where: { id: target.id }, data: { access: roleAccess(updated, scope) } });
      const n = await syncRole(u.organizationId, updated);
      await logActivity(db, u.organizationId, "STAFF", target.id, staffActor(u), "permissions_changed", { to: target.name, note: `role ${role.name} updated` });
      await flash(`Role “${role.name}” updated for ${n} ${n === 1 ? "person" : "people"}.`);
    } else {
      const pick = str(fd, "preset") ?? "SALES_PERSON";
      const access: Access = pick === "CUSTOM" ? { preset: "CUSTOM", scope, perms } : await startingAccess(u, pick, scope);
      await db.user.update({ where: { id: target.id }, data: { access } });
      await logActivity(db, u.organizationId, "STAFF", target.id, staffActor(u), "permissions_changed", { to: target.name });
      await flash(`Permissions saved for ${target.name}.`);
    }
    revalidatePath("/permissions");
    revalidatePath("/staff");
  });
}

export async function renameRoleForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireAdmin();
    const role = await db.staffRole.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
    if (!role) throw new UserError("That role was deleted. Refresh the page.");
    const name = await uniqueRoleName(u.organizationId, str(fd, "name"), role.id);
    const updated = await db.staffRole.update({ where: { id: role.id }, data: { name, description: str(fd, "description") } });
    await syncRole(u.organizationId, updated);
    await flash(`Role renamed to “${name}”.`);
    revalidatePath("/permissions");
    revalidatePath("/staff");
  });
}

/** Deleting a role keeps everyone's access: they move to Custom with the same switches. */
export async function deleteRoleForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireAdmin();
    const role = await db.staffRole.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
    if (!role) throw new UserError("That role was already deleted.");
    const users = await db.user.findMany({ where: { organizationId: u.organizationId, access: { path: ["roleId"], equals: role.id } } });
    for (const x of users) { const a = readAccess(x.access); await db.user.update({ where: { id: x.id }, data: { access: { preset: "CUSTOM", scope: a.scope, perms: a.perms } } }); }
    await db.staffRole.delete({ where: { id: role.id } });
    await flash(users.length ? `Role “${role.name}” deleted. ${users.length} ${users.length === 1 ? "person keeps" : "people keep"} the same access as Custom.` : `Role “${role.name}” deleted.`);
    revalidatePath("/permissions");
    revalidatePath("/staff");
  });
}

/** Promote to Super Admin, or back to Visa Consultant. You can't change yourself or remove the last Super Admin. */
export async function setSuperAdminForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireAdmin();
    const target = await db.user.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
    if (!target) throw new UserError("This person no longer exists. Refresh the page.");
    if (target.id === u.id) throw new UserError("You can't change your own Super Admin access. Ask another Super Admin.");
    const make = fd.get("make") === "1";
    if (make) {
      if (!target.active) throw new UserError(`${target.name} is deactivated. Reactivate them first.`);
      await db.user.update({ where: { id: target.id }, data: { role: "ADMIN" } });
    } else {
      const admins = await db.user.count({ where: { organizationId: u.organizationId, role: "ADMIN", active: true } });
      if (admins <= 1) throw new UserError("There must always be at least one Super Admin.");
      // they keep seeing everything; the Super Admin can narrow it on the Permissions page
      await db.user.update({ where: { id: target.id }, data: { role: "SALES", access: { preset: "SALES_PERSON", scope: "ALL", perms: PRESETS.SALES_PERSON.perms } } });
    }
    await logActivity(db, u.organizationId, "STAFF", target.id, staffActor(u), "permissions_changed", { to: target.name, note: make ? "made Super Admin" : "Super Admin removed" });
    await flash(make ? `${target.name} is now a Super Admin.` : `${target.name} is now a Visa consultant who can see everything. Adjust it on Permissions.`);
    revalidatePath("/staff");
    revalidatePath("/permissions");
    return make ? undefined : `/permissions?user=${target.id}`;
  });
}
