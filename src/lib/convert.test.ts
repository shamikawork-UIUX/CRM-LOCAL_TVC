// Integration test against the dev database (run after `prisma db seed`). Cleans up after itself.
import { afterAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { convertBooking } from "./convert";

const tag = `test-${Date.now()}`;
const created: { bookings: string[]; customers: string[]; visaTypes: string[] } = { bookings: [], customers: [], visaTypes: [] };

async function setup(countryCode: string) {
  const org = await db.organization.findFirstOrThrow();
  const country = await db.country.findFirstOrThrow({ where: { organizationId: org.id, code: countryCode }, include: { visaTypes: { include: { templates: true } } } });
  const booking = await db.booking.create({ data: { ref: 900000 + Math.floor(Math.random() * 99999), organizationId: org.id, name: "Test Person", phone: `+94${Date.now() % 1e9}`, email: `${tag}@example.com`, destinationCountryId: country.id } });
  created.bookings.push(booking.id);
  return { org, country, visaType: country.visaTypes[0], booking };
}

afterAll(async () => {
  const apps = await db.application.findMany({ where: { customerId: { in: created.customers } }, select: { id: true } });
  await db.application.deleteMany({ where: { id: { in: apps.map((a) => a.id) } } });
  await db.booking.deleteMany({ where: { id: { in: created.bookings } } });
  await db.customer.deleteMany({ where: { id: { in: created.customers } } });
  await db.visaType.deleteMany({ where: { id: { in: created.visaTypes } } });
  // their history too, so test runs don't show up in Recent activity
  await db.activity.deleteMany({ where: { entityId: { in: [...apps.map((a) => a.id), ...created.bookings, ...created.customers] } } });
  await db.notification.deleteMany({ where: { OR: [...apps.map((a) => ({ href: { startsWith: `/applications/${a.id}` } })), ...created.bookings.map((id) => ({ href: `/bookings/${id}` })), ...created.customers.map((id) => ({ href: `/customers/${id}` }))] } });
  await db.$disconnect();
});

describe("convertBooking", () => {
  it("creates customer, application and documents from the template", async () => {
    const { org, visaType, booking } = await setup("EU");
    const r = await convertBooking({
      bookingId: booking.id, organizationId: org.id, visaTypeId: visaType.id, assignedToId: null,
      customer: { fullName: "Test Person", email: `${tag}@example.com`, phone: booking.phone, passportExpiry: new Date("2030-01-01") },
      requestNow: true, actor: { type: "SYSTEM" },
    });
    created.customers.push(r.customer.id);
    const docs = await db.applicationDocument.findMany({ where: { applicationId: r.application.id } });
    expect(docs).toHaveLength(visaType.templates.length);
    expect(docs.find((d) => d.name === "Original passport")?.status).toBe("CUSTOMER_HANDLES");
    for (const t of visaType.templates) expect(docs.find((d) => d.name === t.name)?.handledBy).toBe(t.handledBy);
    expect(docs.filter((d) => d.status === "REQUESTED").length).toBe(r.requestedCount);
    expect(r.application.stage).toBe("DOCS_PENDING");
    expect((await db.booking.findUnique({ where: { id: booking.id } }))?.status).toBe("CONVERTED");
    await expect(
      convertBooking({ bookingId: booking.id, organizationId: org.id, visaTypeId: visaType.id, assignedToId: null, customer: { fullName: "x", phone: "1" }, requestNow: false, actor: { type: "SYSTEM" } }),
    ).rejects.toThrow("already converted");
  });

  it("reuses the same customer and carries over an approved, still-valid passport copy", async () => {
    const first = await db.customer.findFirstOrThrow({ where: { email: `${tag}@example.com` } });
    const passportDoc = await db.applicationDocument.findFirstOrThrow({ where: { application: { customerId: first.id }, reuseKey: "passport" } });
    await db.applicationDocument.update({ where: { id: passportDoc.id }, data: { status: "APPROVED", files: { create: { storageKey: "k", fileName: "p.pdf", mime: "application/pdf", size: 1, uploadedBy: "CUSTOMER" } } } });

    const { org, visaType, booking } = await setup("AE");
    const r = await convertBooking({
      bookingId: booking.id, organizationId: org.id, visaTypeId: visaType.id, assignedToId: null,
      customer: { fullName: "Test Person", email: `${tag.toUpperCase()}@EXAMPLE.COM`, phone: "different" },
      requestNow: true, actor: { type: "SYSTEM" },
    });
    expect(r.customer.id).toBe(first.id);
    expect(r.reusedCount).toBe(1);
    const reused = await db.applicationDocument.findFirstOrThrow({ where: { applicationId: r.application.id, reuseKey: "passport" }, include: { files: true } });
    expect(reused.status).toBe("APPROVED");
    expect(reused.files).toHaveLength(1);
  });

  it("asks for a copy of 'upload + bring original' documents and remembers the original is needed", async () => {
    const { org, country, booking } = await setup("EU");
    const vt = await db.visaType.create({
      data: { countryId: country.id, name: `${tag} both`, templates: { create: [
        { name: "Copy and original", handledBy: "UPLOAD_AND_ORIGINAL", sortOrder: 0 },
        { name: "Online form", handledBy: "CUSTOMER_SUBMITS_DIRECTLY", sortOrder: 1 },
      ] } },
    });
    created.visaTypes.push(vt.id);
    const r = await convertBooking({
      bookingId: booking.id, organizationId: org.id, visaTypeId: vt.id, assignedToId: null,
      customer: { fullName: "Test Person", email: `${tag}-both@example.com`, phone: booking.phone },
      requestNow: true, actor: { type: "SYSTEM" },
    });
    created.customers.push(r.customer.id);
    const docs = await db.applicationDocument.findMany({ where: { applicationId: r.application.id }, orderBy: { sortOrder: "asc" } });
    expect(docs.map((d) => [d.handledBy, d.status])).toEqual([["UPLOAD_AND_ORIGINAL", "REQUESTED"], ["CUSTOMER_SUBMITS_DIRECTLY", "CUSTOMER_HANDLES"]]);
    expect(r.application.stage).toBe("DOCS_PENDING");
  });

  it("skips the document chase for visa-on-arrival countries", async () => {
    const { org, visaType, booking } = await setup("MV");
    const r = await convertBooking({
      bookingId: booking.id, organizationId: org.id, visaTypeId: visaType.id, assignedToId: null,
      customer: { fullName: "Island Guest", phone: booking.phone }, requestNow: true, actor: { type: "SYSTEM" },
    });
    created.customers.push(r.customer.id);
    expect(r.application.stage).toBe("READY_TO_SUBMIT");
    expect(r.requestedCount).toBe(0);
  });
});
