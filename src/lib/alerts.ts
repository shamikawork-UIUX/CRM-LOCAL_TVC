// Turns every recorded action into bell alerts: Super Admins hear about everything, and the
// consultant who owns the booking, application or customer hears about what happens to it.
import type { Prisma } from "@prisma/client";
import { verb, detail } from "./activity-text";
import { appRef, bookingRef } from "./refs";

type Tx = Prisma.TransactionClient;
export type Priority = "IMPORTANT" | "INFO";

/** Needs someone's attention or changes money, access or a customer's outcome. */
const IMPORTANT = new Set([
  "created", "converted", "customer_created", "cancelled", "not_going_ahead", "doc_uploaded", "stage_changed", "outcome",
  "marked_delayed", "assigned", "app_assigned", "payment_recorded", "staff_added", "permissions_changed", "staff_suspended",
]);
/** Too frequent to be useful as alerts (still in Activity logs). */
const SILENT = new Set(["doc_viewed"]);

export const priorityOf = (action: string): Priority => (IMPORTANT.has(action) ? "IMPORTANT" : "INFO");

type Row = {
  organizationId: string; entityType: string; entityId: string; action: string;
  actorType: string; actorId: string | null; actorName: string | null; payload: unknown;
};

/** Record name and link for the alert, plus the consultant(s) who own it. */
async function subject(tx: Tx, r: Row): Promise<{ label: string; href: string; owners: string[] } | null> {
  switch (r.entityType) {
    case "BOOKING": {
      const b = await tx.booking.findUnique({ where: { id: r.entityId }, select: { ref: true, name: true, assignedToId: true } });
      return b && { label: `${bookingRef(b.ref)} · ${b.name}`, href: `/bookings/${r.entityId}`, owners: b.assignedToId ? [b.assignedToId] : [] };
    }
    case "APPLICATION": {
      const a = await tx.application.findUnique({ where: { id: r.entityId }, select: { ref: true, assignedToId: true, customer: { select: { fullName: true } } } });
      const docs = r.action.startsWith("doc_") || r.action === "reminder_sent";
      return a && { label: `${appRef(a.ref)} · ${a.customer.fullName}`, href: `/applications/${r.entityId}${docs ? "?tab=documents" : ""}`, owners: a.assignedToId ? [a.assignedToId] : [] };
    }
    case "CUSTOMER": {
      const c = await tx.customer.findUnique({
        where: { id: r.entityId },
        select: { fullName: true, applications: { select: { assignedToId: true } }, bookings: { select: { assignedToId: true } } },
      });
      if (!c) return null;
      const owners = [...new Set([...c.applications, ...c.bookings].map((x) => x.assignedToId).filter((x): x is string => !!x))];
      return { label: c.fullName, href: `/customers/${r.entityId}`, owners };
    }
    case "STAFF": {
      const s = await tx.user.findUnique({ where: { id: r.entityId }, select: { name: true } });
      // the staff member themselves hears about changes to their account made by someone else
      return s && { label: s.name, href: r.action === "unavailable_added" ? "/calendar" : "/staff", owners: [r.entityId] };
    }
    default:
      return { label: "Settings", href: "/settings", owners: [] };
  }
}

/** Who already gets a dedicated alert for this action (so nobody gets the same news twice). */
function alreadyTold(r: Row, owners: string[], admins: string[]): Set<string> {
  if (r.action === "assigned" || r.action === "app_assigned") return new Set(owners); // "… was assigned to you"
  if (r.action === "doc_uploaded" && r.actorType === "CUSTOMER") return new Set(owners); // "… uploaded …"
  if (r.action === "created" && r.entityType === "BOOKING" && r.actorType === "SYSTEM") return new Set(admins); // "New website booking …"
  return new Set();
}

export async function alertFromActivity(tx: Tx, r: Row) {
  if (SILENT.has(r.action)) return;
  const s = await subject(tx, r);
  if (!s) return;
  const users = await tx.user.findMany({
    where: { organizationId: r.organizationId, active: true, OR: [{ role: "ADMIN" }, { id: { in: s.owners } }] },
    select: { id: true, role: true },
  });
  const admins = users.filter((u) => u.role === "ADMIN").map((u) => u.id);
  const skip = alreadyTold(r, s.owners, admins);
  const to = users.map((u) => u.id).filter((id) => id !== r.actorId && !skip.has(id));
  if (!to.length) return;
  const who = r.actorType === "SYSTEM" ? "System" : r.actorType === "CUSTOMER" ? `${r.actorName ?? "Customer"} (customer)` : r.actorName ?? "Someone";
  const extra = detail(r);
  const title = `${who} ${verb(r)} · ${s.label}${extra ? ` · ${extra}` : ""}`.slice(0, 240);
  const priority = priorityOf(r.action);
  await tx.notification.createMany({ data: to.map((userId) => ({ organizationId: r.organizationId, userId, title, href: s.href, priority })) });
}
