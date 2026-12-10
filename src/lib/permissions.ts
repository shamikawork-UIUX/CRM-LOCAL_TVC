import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "./db";
import type { Actor } from "./activity";
import { ALL_PERMISSIONS, readAccess, type Access, type Permission } from "./access";

export type Staff = { id: string; name: string; email: string; role: "ADMIN" | "SALES"; organizationId: string; access: Access; photoKey?: string | null; tourSeenAt?: Date | null };

/**
 * Signed-in staff member, re-read from the database so deactivation and permission changes apply at once.
 * Cached per request: the layout and the page share one lookup.
 */
export const requireStaff = cache(async (): Promise<Staff> => {
  const s = await auth();
  if (!s?.user || s.user.role === "CUSTOMER") redirect("/login");
  const u = await db.user.findUnique({ where: { id: s.user.id } });
  if (!u || !u.active) redirect("/login");
  // a password an admin gave them: they pick their own before anything else
  if (u.mustChangePassword) redirect("/account/password");
  if (!u.lastActiveAt || Date.now() - u.lastActiveAt.getTime() > 5 * 60e3) {
    await db.user.update({ where: { id: u.id }, data: { lastActiveAt: new Date() } });
  }
  const access: Access = u.role === "ADMIN" ? { preset: "CUSTOM", scope: "ALL", perms: ALL_PERMISSIONS } : readAccess(u.access);
  return { id: u.id, name: u.name, email: u.email, role: u.role, organizationId: u.organizationId, access, photoKey: u.photoKey, tourSeenAt: u.tourSeenAt };
});

export async function requireAdmin(): Promise<Staff> {
  const u = await requireStaff();
  if (u.role !== "ADMIN") redirect("/dashboard");
  return u;
}

export const can = (u: Staff, p: Permission) => u.role === "ADMIN" || u.access.perms.includes(p);

/** Throws when the staff member lacks a permission (server actions). */
export function assertCan(u: Staff, p: Permission) {
  if (!can(u, p)) throw new Error("You don't have permission to do that.");
}

export async function requirePermission(p: Permission): Promise<Staff> {
  const u = await requireStaff();
  if (!can(u, p)) redirect("/dashboard");
  return u;
}

export async function requireCustomer() {
  const s = await auth();
  if (!s?.user || s.user.role !== "CUSTOMER") redirect("/portal/login");
  return { id: s.user.id, name: s.user.name ?? "", organizationId: s.user.organizationId };
}

export const staffActor = (u: Staff): Actor => ({ type: "STAFF", id: u.id, name: u.name });

/** Records a staff member may see: everything, or only what is assigned to them. */
export function ownerScope(u: Staff) {
  return u.role === "ADMIN" || u.access.scope === "ALL" ? { organizationId: u.organizationId } : { organizationId: u.organizationId, assignedToId: u.id };
}
export const seesAll = (u: Staff) => u.role === "ADMIN" || u.access.scope === "ALL";
/** Customers a staff member may see: everyone, or those with a booking or application assigned to them. */
export function customerScope(u: Staff) {
  return seesAll(u) ? { organizationId: u.organizationId }
    : { organizationId: u.organizationId, OR: [{ applications: { some: { assignedToId: u.id } } }, { bookings: { some: { assignedToId: u.id } } }] };
}
