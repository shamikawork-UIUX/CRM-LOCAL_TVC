import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { logActivity, type Actor } from "./activity";
import { canReuse, docDueDate, initialDocStatus, initialStage, readSettings, submissionMethodFor } from "./rules";
import { nextRef, appRef } from "./refs";
import { documentFileName } from "./file-names";

type Tx = Prisma.TransactionClient;

export type CustomerInput = {
  fullName: string;
  email?: string | null;
  phone: string;
  passportNo?: string | null;
  passportExpiry?: Date | null;
  nationality?: string | null;
  dob?: Date | null;
};

/** Finds the customer by email, then phone; updates it with any new values, or creates it. */
export async function matchOrCreateCustomer(tx: Tx, organizationId: string, c: CustomerInput) {
  const email = c.email?.trim().toLowerCase() || null;
  const passportNo = c.passportNo?.trim().toUpperCase() || null;
  const existing =
    (passportNo && (await tx.customer.findFirst({ where: { organizationId, passportNo } }))) ||
    (email && (await tx.customer.findFirst({ where: { organizationId, email } }))) ||
    (await tx.customer.findFirst({ where: { organizationId, phone: c.phone.trim() } }));
  const data = {
    fullName: c.fullName.trim(),
    email,
    phone: c.phone.trim(),
    passportNo,
    passportExpiry: c.passportExpiry ?? null,
    nationality: c.nationality?.trim() || null,
    dob: c.dob ?? null,
  };
  if (existing) {
    const patch = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null && v !== ""));
    return tx.customer.update({ where: { id: existing.id }, data: patch });
  }
  return tx.customer.create({ data: { ...data, organizationId } });
}

export type NewApplication = {
  organizationId: string;
  customerId: string;
  visaTypeId: string;
  /** Template rows to include (default: all of the visa type's documents). */
  templateIds?: string[];
  /** Extra documents from the organization's library. */
  libraryIds?: string[];
  assignedToId: string | null;
  bookingId?: string | null;
  travelDate?: Date | null;
  purpose?: string | null;
  requestNow: boolean;
  actor: Actor;
  now?: Date;
};

/**
 * Creates an application with its document checklist: requested documents get a due date,
 * still-valid approved documents from earlier applications are carried over.
 */
export async function createApplication(tx: Tx, input: NewApplication) {
  const now = input.now ?? new Date();
  const visaType = await tx.visaType.findFirst({
    where: { id: input.visaTypeId, country: { organizationId: input.organizationId } },
    include: { country: true, templates: { orderBy: { sortOrder: "asc" } } },
  });
  if (!visaType) throw new Error("Visa type not found");
  const customer = await tx.customer.findUniqueOrThrow({ where: { id: input.customerId } });
  const org = await tx.organization.findUniqueOrThrow({ where: { id: input.organizationId } });
  const settings = readSettings(org.settings);

  const previous = await tx.applicationDocument.findMany({
    where: { application: { customerId: customer.id }, status: "APPROVED", reuseKey: { not: null } },
    include: { files: { orderBy: { version: "desc" }, take: 1 } },
    orderBy: { updatedAt: "desc" },
  });
  const reusable = new Map<string, (typeof previous)[number]>();
  for (const p of previous) {
    const f = p.files[0];
    if (!f || reusable.has(p.reuseKey!)) continue;
    if (canReuse(p.reuseKey, { passportExpiry: customer.passportExpiry, uploadedAt: f.createdAt }, now)) reusable.set(p.reuseKey!, p);
  }

  const library = input.libraryIds?.length
    ? await tx.libraryDocument.findMany({ where: { id: { in: input.libraryIds }, organizationId: input.organizationId } })
    : [];
  const picked = input.templateIds ? visaType.templates.filter((t) => input.templateIds!.includes(t.id)) : visaType.templates;
  const rows = [
    ...picked.map((t) => ({ templateId: t.id as string | null, name: t.name, instructions: t.instructions, required: t.required, reuseKey: t.reuseKey, handledBy: t.handledBy })),
    ...library.filter((l) => !picked.some((t) => t.name === l.name)).map((l) => ({ templateId: null, name: l.name, instructions: l.instructions, required: true, reuseKey: l.reuseKey, handledBy: l.handledBy })),
  ];

  const processingDays = visaType.processingDays ?? visaType.country.typicalProcessingDays;
  const travelDate = input.travelDate ?? null;
  const dueAt = docDueDate(now, settings, travelDate, processingDays);
  const docs = rows.map((t, i) => {
    const reused = t.reuseKey ? reusable.get(t.reuseKey) : undefined;
    const status = reused && t.handledBy !== "CUSTOMER_SUBMITS_DIRECTLY" ? "APPROVED" : initialDocStatus(t.handledBy, input.requestNow);
    return { t, reused, status, sortOrder: i };
  });
  const toCollect = docs.filter((d) => d.status === "REQUESTED" || d.status === "NOT_REQUESTED").length;

  const ref = await nextRef(tx, input.organizationId, "application");
  const app = await tx.application.create({
    data: {
      ref,
      organizationId: input.organizationId,
      customerId: customer.id,
      visaTypeId: visaType.id,
      assignedToId: input.assignedToId,
      bookingId: input.bookingId ?? null,
      purpose: input.purpose ?? null,
      stage: initialStage(visaType.country.processType, toCollect),
      stageChangedAt: now,
      submissionMethod: submissionMethodFor(visaType.country.processType),
      travelDate,
      dueDate: travelDate ? new Date(travelDate.getTime() - processingDays * 864e5) : null,
    },
  });

  for (const d of docs) {
    const row = await tx.applicationDocument.create({
      data: {
        applicationId: app.id,
        templateId: d.t.templateId,
        name: d.t.name,
        handledBy: d.t.handledBy,
        instructions: d.t.instructions,
        required: d.t.required,
        reuseKey: d.t.reuseKey,
        sortOrder: d.sortOrder,
        status: d.status,
        requestedAt: d.status === "REQUESTED" ? now : null,
        dueAt: d.status === "REQUESTED" ? dueAt : null,
        reviewedAt: d.reused ? now : null,
      },
    });
    const f = d.reused?.files[0];
    if (f) {
      await tx.documentFile.create({
        data: { applicationDocumentId: row.id, storageKey: f.storageKey, fileName: documentFileName(appRef(ref), d.t.name, f.fileName, f.mime), mime: f.mime, size: f.size, uploadedBy: f.uploadedBy },
      });
    }
  }

  await logActivity(tx, input.organizationId, "APPLICATION", app.id, input.actor, "created", {
    ref: appRef(ref),
    visaType: `${visaType.country.name} · ${visaType.name}`,
    reusedDocs: docs.filter((d) => d.reused).map((d) => d.t.name),
  });
  return { application: app, requestedCount: docs.filter((d) => d.status === "REQUESTED").length, reusedCount: docs.filter((d) => d.reused).length };
}

export type ConvertInput = Omit<NewApplication, "customerId" | "bookingId"> & { bookingId: string; customer: CustomerInput };

/** True when the customer row was created in this request (not matched to an existing one). */
export const isNewCustomer = (c: { createdAt: Date }, startedAt: number) => c.createdAt.getTime() >= startedAt - 2000;

/** Booking → customer + application in one transaction; marks the booking converted. */
export async function convertBooking(input: ConvertInput) {
  const started = Date.now();
  return db.$transaction(async (tx) => {
    const booking = await tx.booking.findFirst({ where: { id: input.bookingId, organizationId: input.organizationId } });
    if (!booking) throw new Error("Booking not found");
    if (booking.status === "CONVERTED") throw new Error("Booking already converted");
    const customer = await matchOrCreateCustomer(tx, input.organizationId, input.customer);
    const r = await createApplication(tx, {
      ...input,
      customerId: customer.id,
      bookingId: booking.id,
      assignedToId: input.assignedToId ?? booking.assignedToId,
      travelDate: input.travelDate ?? booking.travelDate,
      purpose: input.purpose ?? booking.purpose,
    });
    await tx.booking.update({ where: { id: booking.id }, data: { status: "CONVERTED", customerId: customer.id, consultationStatus: booking.consultationStatus === "SCHEDULED" ? "ATTENDED" : booking.consultationStatus } });
    await logActivity(tx, input.organizationId, "BOOKING", booking.id, input.actor, "converted", { applicationId: r.application.id, ref: appRef(r.application.ref) });
    if (isNewCustomer(customer, started)) await logActivity(tx, input.organizationId, "CUSTOMER", customer.id, input.actor, "customer_created", { ref: appRef(r.application.ref) });
    return { ...r, customer };
  });
}
