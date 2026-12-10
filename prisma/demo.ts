// SAMPLE DATA FOR TESTING ONLY: never run it on the live database.
// Adds demo consultants (password changeme123), sample bookings, customers and applications
// so every screen has something to show. Run after `npm run db:seed`:
//   npm run db:demo
import { PrismaClient, type ConsultationType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, addHours, setHours, setMinutes, startOfDay, subDays, subHours } from "date-fns";
import { PRESETS } from "../src/lib/access";

const db = new PrismaClient();

const STAFF = [
  { name: "Sara Abeywickrama", email: "sara@demo.travel", preset: "SALES_PERSON", scope: "OWN", days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" },
  { name: "Fathimah Jumath", email: "fathimah@demo.travel", preset: "SALES_PERSON", scope: "ALL", days: [1, 2, 3, 4, 5, 6], start: "09:00", end: "17:00" },
  { name: "Ravi Shankar", email: "ravi@demo.travel", preset: "SALES_PERSON", scope: "OWN", days: [1, 2, 3, 4, 5], start: "08:00", end: "16:00" },
] as const;

const CUSTOMERS = [
  ["Tomasz Nowak", "+48 512 334 901", "tomasz.nowak@example.com"],
  ["Nimali Perera", "+94 77 123 4567", "nimali.perera@example.com"],
  ["Ayesha Fernando", "+94 71 555 0192", "ayesha.f@example.com"],
  ["Kasun Silva", "+94 76 882 1100", "kasun.silva@example.com"],
  ["Tharushi Jayasinghe", "+94 70 441 2299", "tharushi.j@example.com"],
  ["Daniel Fernando", "+94 77 900 1041", "daniel.fernando@example.com"],
  ["Aisha Rahman", "+94 75 300 1042", "aisha.rahman@example.com"],
  ["Leila Haddad", "+94 72 610 3005", "leila.haddad@example.com"],
] as const;

async function nextRef(orgId: string, kind: "booking" | "application") {
  const o = await db.organization.update({ where: { id: orgId }, data: kind === "booking" ? { bookingSeq: { increment: 1 } } : { appSeq: { increment: 1 } } });
  return kind === "booking" ? o.bookingSeq : o.appSeq;
}

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "postgres://x@localhost").hostname;
  if (!["localhost", "127.0.0.1"].includes(host) && !process.argv.includes("--force")) {
    console.error(`Stopped: this database (${host}) isn't local. Sample data must not go into the live database.`);
    process.exit(1);
  }
  const org = await db.organization.findFirstOrThrow();

  // 1. Library from every template document (deduplicated by name), linked back to the templates.
  const templates = await db.documentTemplate.findMany({ where: { visaType: { country: { organizationId: org.id } } } });
  for (const t of templates) {
    let lib = await db.libraryDocument.findFirst({ where: { organizationId: org.id, name: t.name } });
    if (!lib) lib = await db.libraryDocument.create({ data: { organizationId: org.id, name: t.name, instructions: t.instructions, handledBy: t.handledBy, reuseKey: t.reuseKey } });
    if (!t.libraryDocumentId) await db.documentTemplate.update({ where: { id: t.id }, data: { libraryDocumentId: lib.id } });
  }
  console.log(`Library: ${await db.libraryDocument.count({ where: { organizationId: org.id } })} documents`);

  // 2. Staff
  const hash = await bcrypt.hash("changeme123", 10);
  await db.user.updateMany({ where: { organizationId: org.id, email: "admin@demo.travel" }, data: { name: "Daniel Mensah" } });
  for (const s of STAFF) {
    const access = { preset: s.preset, scope: s.scope, perms: PRESETS[s.preset].perms };
    await db.user.upsert({
      where: { email: s.email },
      update: {},
      create: { organizationId: org.id, name: s.name, email: s.email, role: "SALES", passwordHash: hash, workDays: [...s.days], workStart: s.start, workEnd: s.end, access, lastActiveAt: subHours(new Date(), 2) },
    });
  }
  const staff = await db.user.findMany({ where: { organizationId: org.id, role: "SALES", active: true }, orderBy: { name: "asc" } });

  if (await db.booking.count({ where: { organizationId: org.id, paymentAmount: { not: null } } })) {
    console.log("Demo bookings already present — done.");
    return;
  }

  // 3. Bookings spread over the past months and this week
  const countries = await db.country.findMany({ where: { organizationId: org.id }, include: { visaTypes: { include: { templates: { orderBy: { sortOrder: "asc" } } } } } });
  const today = startOfDay(new Date());
  const types: ConsultationType[] = ["VIDEO", "OFFICE", "HOME"];
  const at = (d: Date, h: number, m = 0) => setMinutes(setHours(d, h), m);
  let n = 0;
  const mkBooking = async (o: { daysFromToday: number; hour: number; assigned: boolean; status?: "ATTENDED" | "NO_SHOW" | "CANCELLED"; createdDaysAgo?: number; paid?: boolean }) => {
    const [name, phone, email] = CUSTOMERS[n % CUSTOMERS.length];
    const staffer = staff[n % staff.length];
    const country = countries[n % countries.length];
    n++;
    const created = subDays(new Date(), o.createdDaysAgo ?? Math.max(1, -o.daysFromToday + 2));
    return db.booking.create({
      data: {
        ref: await nextRef(org.id, "booking"), organizationId: org.id, source: n % 3 ? "WEB_FORM" : "PHONE",
        name, phone, email, destinationCountryId: country.id,
        consultationAt: at(addDays(today, o.daysFromToday), o.hour, o.hour % 2 ? 30 : 0), consultationType: types[n % 3], durationMin: 60,
        purpose: `${country.visaTypes[0]?.name ?? "Tourist"} visa for ${country.name}`,
        assignedToId: o.assigned ? staffer.id : null, assignedAt: o.assigned ? addHours(created, 3 + (n % 20)) : null,
        consultationStatus: o.status ?? "SCHEDULED",
        status: o.status === "CANCELLED" ? "LOST" : o.status === "ATTENDED" ? "CONSULTED" : o.assigned ? "ASSIGNED" : "NEW",
        createdAt: created,
        ...(o.paid !== false ? { paymentAmount: 7500, paymentCurrency: "LKR", paymentMethod: "Card ending 4242", paymentRef: `TXN-${(1000 + n).toString(36).toUpperCase()}`, paidAt: created } : {}),
      },
    });
  };

  // past months for the report chart
  for (let i = 0; i < 26; i++) await mkBooking({ daysFromToday: -10 - i * 12, hour: 9 + (i % 7), assigned: true, status: i % 5 === 0 ? "NO_SHOW" : i % 7 === 0 ? "CANCELLED" : "ATTENDED" });
  // this week
  await mkBooking({ daysFromToday: 0, hour: 10, assigned: true });
  await mkBooking({ daysFromToday: 0, hour: 11, assigned: true });
  await mkBooking({ daysFromToday: 0, hour: 14, assigned: false, createdDaysAgo: 1 });
  await mkBooking({ daysFromToday: 0, hour: 16, assigned: true, status: "ATTENDED" });
  await mkBooking({ daysFromToday: 1, hour: 15, assigned: false, createdDaysAgo: 0 });
  await mkBooking({ daysFromToday: 2, hour: 13, assigned: true });
  await mkBooking({ daysFromToday: 3, hour: 9, assigned: true });
  await mkBooking({ daysFromToday: 4, hour: 12, assigned: true, paid: false });

  // 4. Applications from some attended bookings, in different states
  const attended = await db.booking.findMany({ where: { organizationId: org.id, consultationStatus: "ATTENDED" }, orderBy: { consultationAt: "desc" }, take: 7 });
  const stages = ["DOCS_PENDING", "DOCS_REVIEW", "SUBMITTED", "PROCESSING", "DECISION", "DOCS_PENDING", "HANDED_OVER"] as const;
  for (const [i, b] of attended.entries()) {
    const country = countries.find((c) => c.id === b.destinationCountryId) ?? countries[0];
    const vt = country.visaTypes[0];
    if (!vt) continue;
    const customer = (await db.customer.findFirst({ where: { organizationId: org.id, phone: b.phone } }))
      ?? await db.customer.create({ data: { organizationId: org.id, fullName: b.name, phone: b.phone, email: b.email, username: b.email!.split("@")[0], passwordHash: hash, mustChangePassword: false } });
    const stage = stages[i % stages.length];
    const app = await db.application.create({
      data: {
        ref: await nextRef(org.id, "application"), organizationId: org.id, customerId: customer.id, visaTypeId: vt.id, bookingId: b.id,
        assignedToId: b.assignedToId, stage, stageChangedAt: subDays(new Date(), 2 + i), purpose: b.purpose,
        outcome: stage === "DECISION" || stage === "HANDED_OVER" ? "APPROVED" : null, onHold: i === 5,
        submittedAt: ["SUBMITTED", "PROCESSING", "DECISION", "HANDED_OVER"].includes(stage) ? subDays(new Date(), 6) : null,
        travelDate: addDays(today, 30 + i * 7), createdAt: subDays(new Date(), 8 + i),
      },
    });
    for (const [j, t] of vt.templates.entries()) {
      const status = t.handledBy === "CUSTOMER_SUBMITS_DIRECTLY" ? "CUSTOMER_HANDLES"
        : stage === "DOCS_PENDING" ? (j < 2 ? "APPROVED" : j < 4 ? "UPLOADED" : "REQUESTED")
        : stage === "DOCS_REVIEW" ? (j < 3 ? "APPROVED" : "UPLOADED") : "APPROVED";
      await db.applicationDocument.create({
        data: {
          applicationId: app.id, templateId: t.id, name: t.name, instructions: t.instructions, required: t.required, reuseKey: t.reuseKey, sortOrder: j, status,
          requestedAt: subDays(new Date(), 7), dueAt: addDays(today, 5), reviewedAt: status === "APPROVED" ? subDays(new Date(), 1) : null,
          ...(status === "APPROVED" || status === "UPLOADED"
            ? { files: { create: { storageKey: `demo/${app.id}/${j}.pdf`, fileName: `${t.name.replace(/[^a-z0-9]+/gi, "-")}.pdf`, mime: "application/pdf", size: 120000, uploadedBy: "CUSTOMER", createdAt: subDays(new Date(), 3) } } }
            : {}),
        },
      });
    }
    await db.booking.update({ where: { id: b.id }, data: { status: "CONVERTED", customerId: customer.id } });
    await db.activity.createMany({
      data: [
        { organizationId: org.id, entityType: "APPLICATION", entityId: app.id, actorType: "STAFF", actorId: b.assignedToId, actorName: staff.find((s) => s.id === b.assignedToId)?.name, action: "created", createdAt: subDays(new Date(), 8 + i) },
        { organizationId: org.id, entityType: "APPLICATION", entityId: app.id, actorType: "STAFF", actorId: b.assignedToId, actorName: staff.find((s) => s.id === b.assignedToId)?.name, action: "doc_requested", payload: { documents: vt.templates.map((t) => t.name) }, createdAt: subDays(new Date(), 7) },
        { organizationId: org.id, entityType: "APPLICATION", entityId: app.id, actorType: "STAFF", actorId: b.assignedToId, actorName: staff.find((s) => s.id === b.assignedToId)?.name, action: "doc_approved", payload: { document: vt.templates[0]?.name }, createdAt: subHours(new Date(), 2 + i) },
      ],
    });
  }

  // 5. Some time off this week
  await db.unavailablePeriod.create({ data: { organizationId: org.id, userId: staff[staff.length - 1].id, type: "LEAVE", startsAt: addDays(today, 5), endsAt: addDays(today, 6), allDay: true, reason: "Annual leave" } });
  console.log("Demo data added. Sales logins: sara@ / fathimah@ / ravi@demo.travel — password changeme123. Customer portal: username = email name, password changeme123.");
}

main().finally(() => db.$disconnect());
