"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import type { DocStatus } from "@prisma/client";
import { signOut } from "@/auth";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { requireStaff, staffActor } from "@/lib/permissions";
import { readFlash } from "@/lib/flash";

export async function logout() {
  await signOut({ redirectTo: "/login" });
}

export async function markAllRead() {
  const u = await requireStaff();
  await db.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}

/** The guided tour was finished or skipped; it won't open by itself again. */
export async function markTourSeen() {
  const u = await requireStaff();
  await db.user.update({ where: { id: u.id }, data: { tourSeenAt: new Date() } });
}

/** Opening an alert marks it read. */
export async function markRead(id: string) {
  const u = await requireStaff();
  await db.notification.updateMany({ where: { id, userId: u.id, readAt: null }, data: { readAt: new Date() } });
}

export async function dismissFlash() {
  (await cookies()).delete("flash");
}

/** Reverses the action named in the current toast (only the last one, only by staff). */
export async function undoLast() {
  const u = await requireStaff();
  const f = await readFlash();
  (await cookies()).delete("flash");
  const undo = f?.undo;
  if (!undo) return;
  if (undo.kind === "doc_status") {
    const d = await db.applicationDocument.findFirst({ where: { id: undo.docId, application: { organizationId: u.organizationId } } });
    if (!d) return;
    await db.applicationDocument.update({ where: { id: d.id }, data: { status: undo.status as DocStatus, reviewedAt: null } });
    await logActivity(db, u.organizationId, "APPLICATION", d.applicationId, staffActor(u), "undo", { document: d.name });
    revalidatePath(`/applications/${d.applicationId}`);
  }
  if (undo.kind === "booking_cancel") {
    const b = await db.booking.findFirst({ where: { id: undo.bookingId, organizationId: u.organizationId } });
    if (!b) return;
    await db.booking.update({ where: { id: b.id }, data: { consultationStatus: "SCHEDULED", status: b.assignedToId ? "ASSIGNED" : "NEW", lostReason: null } });
    await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), "reopened");
    revalidatePath(`/bookings/${b.id}`);
  }
}
