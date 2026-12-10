// Integration test against the dev database. Cleans up after itself.
import { afterAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { logActivity } from "./activity";
import { priorityOf } from "./alerts";

const tag = `alert-test-${Date.now()}`;
const made: { bookings: string[]; customers: string[]; users: string[] } = { bookings: [], customers: [], users: [] };

let n = 0;
async function setup() {
  const k = `${tag}-${++n}`;
  const org = await db.organization.findFirstOrThrow();
  const admin = await db.user.create({ data: { organizationId: org.id, name: "Alert Admin", email: `${k}-a@example.invalid`, role: "ADMIN", passwordHash: "x" } });
  const consultant = await db.user.create({ data: { organizationId: org.id, name: "Alert Consultant", email: `${k}-c@example.invalid`, role: "SALES", passwordHash: "x" } });
  const other = await db.user.create({ data: { organizationId: org.id, name: "Other Consultant", email: `${k}-o@example.invalid`, role: "SALES", passwordHash: "x" } });
  made.users.push(admin.id, consultant.id, other.id);
  const booking = await db.booking.create({ data: { ref: 800000 + Math.floor(Math.random() * 99999), organizationId: org.id, name: "Alert Person", phone: "+94700000000", assignedToId: consultant.id } });
  made.bookings.push(booking.id);
  return { org, admin, consultant, other, booking };
}
const inbox = (userId: string) => db.notification.findMany({ where: { userId, createdAt: { gt: new Date(Date.now() - 60_000) } } });

afterAll(async () => {
  await db.activity.deleteMany({ where: { entityId: { in: [...made.bookings, ...made.customers] } } });
  // alerts the test caused for the real Super Admins
  await db.notification.deleteMany({ where: { OR: [...made.bookings.map((id) => ({ href: `/bookings/${id}` })), ...made.customers.map((id) => ({ href: `/customers/${id}` }))] } });
  await db.booking.deleteMany({ where: { id: { in: made.bookings } } });
  await db.customer.deleteMany({ where: { id: { in: made.customers } } });
  await db.user.deleteMany({ where: { id: { in: made.users } } }); // notifications cascade
  await db.$disconnect();
});

describe("alerts", () => {
  it("tells admins about a consultant's action, but not the person who did it", async () => {
    const { org, admin, consultant, other, booking } = await setup();
    await logActivity(db, org.id, "BOOKING", booking.id, { type: "STAFF", id: consultant.id, name: consultant.name }, "meeting_sent");
    const a = await inbox(admin.id);
    expect(a.some((n) => n.title.startsWith("Alert Consultant sent meeting details") && n.priority === "INFO" && n.href === `/bookings/${booking.id}`)).toBe(true);
    expect(await inbox(consultant.id)).toHaveLength(0);
    expect(await inbox(other.id)).toHaveLength(0); // not their booking
  });

  it("tells the owning consultant when someone else changes their record, as important when it matters", async () => {
    const { org, admin, consultant, booking } = await setup();
    await logActivity(db, org.id, "BOOKING", booking.id, { type: "STAFF", id: admin.id, name: admin.name }, "cancelled");
    const c = await inbox(consultant.id);
    expect(c).toHaveLength(1);
    expect(c[0].priority).toBe("IMPORTANT");
    expect(await inbox(admin.id)).toHaveLength(0);
  });

  it("tells the consultant when a customer is added to their booking", async () => {
    const { org, admin, consultant, booking } = await setup();
    const cu = await db.customer.create({ data: { organizationId: org.id, fullName: "Alert Customer", phone: "+94700000001" } });
    made.customers.push(cu.id);
    await db.booking.update({ where: { id: booking.id }, data: { customerId: cu.id } });
    await logActivity(db, org.id, "CUSTOMER", cu.id, { type: "STAFF", id: admin.id, name: admin.name }, "customer_created");
    const c = await inbox(consultant.id);
    expect(c.map((n) => n.title)).toContain("Alert Admin added a new customer · Alert Customer");
    expect(c[0].href).toBe(`/customers/${cu.id}`);
  });

  it("doesn't double up with dedicated alerts, and keeps file views quiet", async () => {
    const { org, admin, consultant, booking } = await setup();
    await logActivity(db, org.id, "BOOKING", booking.id, { type: "STAFF", id: admin.id, name: admin.name }, "assigned", { to: consultant.name });
    expect(await inbox(consultant.id)).toHaveLength(0); // they get "… was assigned to you" instead
    await logActivity(db, org.id, "BOOKING", booking.id, { type: "STAFF", id: consultant.id, name: consultant.name }, "doc_viewed");
    expect(await inbox(admin.id)).toHaveLength(0);
    expect(priorityOf("doc_uploaded")).toBe("IMPORTANT");
    expect(priorityOf("reminder_sent")).toBe("INFO");
  });
});
