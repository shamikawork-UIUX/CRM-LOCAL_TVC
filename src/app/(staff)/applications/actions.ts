"use server";
import { canMove, type CurrentStatus } from "@/lib/status-flow";
import { revalidatePath } from "next/cache";
import type { DocStatus, Stage, SubmissionMethod } from "@prisma/client";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { assertCan, requireStaff, seesAll, staffActor, type Staff } from "@/lib/permissions";
import { reqStr, str } from "@/lib/forms";
import { autoAdvance } from "@/lib/documents";
import { docDueDate, readSettings } from "@/lib/rules";
import { notifyAssignment, sendDocumentRequest } from "@/lib/notify";
import { appBaseUrl, sendMail } from "@/lib/email";
import { appRef } from "@/lib/refs";
import { flash } from "@/lib/flash";
import type { FormState } from "@/lib/form-state";
import { requireFor, run, UserError } from "@/lib/safe-action";
import { readChoice, readFutureDate, readReference, readText } from "@/lib/read";

async function getApp(u: Staff, id: string) {
  const a = await db.application.findFirst({
    where: { id, organizationId: u.organizationId },
    include: { visaType: { include: { country: true } }, organization: true, customer: true },
  });
  if (!a) throw new Error("Application not found");
  if (!seesAll(u) && a.assignedToId !== u.id) throw new Error("Not your application");
  return a;
}

async function getDoc(u: Staff, id: string) {
  const d = await db.applicationDocument.findUnique({ where: { id } });
  if (!d) throw new Error("Document not found");
  const app = await getApp(u, d.applicationId);
  return { d, app };
}

const refresh = (id: string) => {
  revalidatePath(`/applications/${id}`);
  revalidatePath("/applications");
  revalidatePath("/dashboard");
};

// ---------- application ----------

/** Customer-visible statuses offered on "Update visa status". */
const STATUS_TO: Record<string, { stage: Stage; outcome?: "APPROVED" | "REJECTED"; label: string }> = {
  SUBMITTED: { stage: "SUBMITTED", label: "Submitted" },
  PROCESSING: { stage: "PROCESSING", label: "Processing" },
  APPROVED: { stage: "DECISION", outcome: "APPROVED", label: "Approved" },
  REJECTED: { stage: "DECISION", outcome: "REJECTED", label: "Rejected" },
  HANDED_OVER: { stage: "HANDED_OVER", label: "Handed over" },
};

type StatusSource = { onHold: boolean; stage: string; outcome: string | null };
function underlyingOf(a: StatusSource): CurrentStatus {
  return (a.stage === "DECISION" ? a.outcome : ["SUBMITTED", "PROCESSING", "HANDED_OVER"].includes(a.stage) ? a.stage : null) as CurrentStatus;
}
function currentOf(a: StatusSource): CurrentStatus { return a.onHold ? "ON_HOLD" : underlyingOf(a); }

export async function updateStatus(prev: FormState, fd: FormData) {
  return run(prev, async () => {
  const u = await requireFor("applications.status");
  const a = await getApp(u, reqStr(fd, "id"));
  const status = str(fd, "status");
  if (!status) throw new UserError("Choose where to move the application.");
  const cur = currentOf(a);
  if (!canMove(cur, status, a.onHold ? underlyingOf(a) : null)) throw new UserError("That step isn't available any more, because someone else updated this application. Refresh the page.");
  const message = readText(fd, "customerMessage", 2000, "Message to the customer");
  const note = readText(fd, "internalNote", 2000, "Internal note");
  const now = new Date();

  if (status === "ON_HOLD") {
    await db.application.update({ where: { id: a.id }, data: { onHold: true, customerMessage: message, internalNote: note } });
    await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), "stage_changed", { to_stage: "On hold", note });
  } else {
    const t = STATUS_TO[status];
    if (!t) throw new Error("Unknown status");
    await db.application.update({
      where: { id: a.id },
      data: {
        stage: t.stage,
        onHold: false,
        stageChangedAt: t.stage === a.stage ? a.stageChangedAt : now,
        submittedAt: t.stage === "SUBMITTED" && !a.submittedAt ? now : a.submittedAt,
        outcome: t.outcome ?? (t.stage === "HANDED_OVER" ? a.outcome : null),
        decisionAt: t.outcome ? now : a.decisionAt,
        handedOverAt: t.stage === "HANDED_OVER" ? now : a.handedOverAt,
        customerMessage: message,
        internalNote: note,
        isDelayed: false,
        delayReason: null,
      },
    });
    await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), t.outcome ? "outcome" : "stage_changed", { to_stage: t.label, note });
  }

  let emailed = false;
  if (message && a.customer.email && message !== a.customerMessage) {
    ({ sent: emailed } = await sendMail({
      to: a.customer.email,
      subject: `Update on your ${a.visaType.country.name} visa (${appRef(a.ref)})`,
      heading: `Hi ${a.customer.fullName}`,
      lines: [message],
      cta: { label: "View your application", url: `${await appBaseUrl()}/portal/applications/${a.id}` },
    }));
  }
  await flash(emailed ? "Status saved and the customer was emailed." : message ? "Status saved. The customer sees your message on their progress page." : "Status saved.");
  refresh(a.id);
  });
}

export async function withdrawApplication(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "applications.status");
  const a = await getApp(u, reqStr(fd, "id"));
  const reason = readText(fd, "reason", 1000, "Reason");
  await db.application.update({ where: { id: a.id }, data: { stage: "CLOSED", stageChangedAt: new Date(), onHold: false, internalNote: reason ?? a.internalNote, isDelayed: false } });
  await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), "stage_changed", { to_stage: "Withdrawn", reason });
  await flash(`${appRef(a.ref)} withdrawn.`);
  refresh(a.id);
}

export async function reopenApplication(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "applications.status");
  const a = await getApp(u, reqStr(fd, "id"));
  await db.application.update({ where: { id: a.id }, data: { stage: "DOCS_PENDING", stageChangedAt: new Date() } });
  await db.$transaction((tx) => autoAdvance(tx, a.id));
  await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), "stage_changed", { to_stage: "Reopened" });
  refresh(a.id);
}

export async function assignApplication(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "applications.assign");
  const a = await getApp(u, reqStr(fd, "id"));
  const to = reqStr(fd, "assignedToId");
  const user = await db.user.findFirst({ where: { id: to, organizationId: u.organizationId, active: true } });
  if (!user) throw new Error("Choose an active Visa Consultant");
  await db.application.update({ where: { id: a.id }, data: { assignedToId: to } });
  await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), "app_assigned", { to: user.name, ref: appRef(a.ref) });
  if (to !== u.id) await notifyAssignment("application", a.id, to, `${appRef(a.ref)} (${a.customer.fullName})`);
  await flash(`${appRef(a.ref)} assigned to ${user.name}.`);
  refresh(a.id);
}

export async function updateApplication(prev: FormState, fd: FormData): Promise<FormState> {
  return run(prev, async () => {
  const u = await requireStaff();
  assertCan(u, "applications.edit");
  const a = await getApp(u, reqStr(fd, "id"));
  const travelDate = readFutureDate(fd, "travelDate", "Travel date", a.travelDate);
  const appointmentDate = readFutureDate(fd, "appointmentDate", "The embassy appointment", a.appointmentDate);
  if (travelDate && appointmentDate && appointmentDate > travelDate) throw new UserError("The embassy appointment is after the travel date. Check both dates.");
  await db.application.update({
    where: { id: a.id },
    data: {
      travelDate,
      appointmentDate,
      referenceNo: readReference(fd, "referenceNo"),
      purpose: readText(fd, "purpose", 300, "Travel purpose"),
      submissionMethod: readChoice<SubmissionMethod>(fd, "submissionMethod", ["ONLINE", "EMBASSY", "CUSTOMER_SELF"], a.submissionMethod),
    },
  });
  await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), "updated");
  await flash("Application details saved.");
  refresh(a.id);
  });
}

// ---------- documents ----------

async function setDocStatus(u: Staff, docId: string, status: DocStatus, action: string, extra: { rejectionNote?: string | null } = {}) {
  const { d, app } = await getDoc(u, docId);
  await db.$transaction(async (tx) => {
    await tx.applicationDocument.update({
      where: { id: d.id },
      data: { status, rejectionNote: extra.rejectionNote ?? null, reviewedAt: status === "APPROVED" || status === "REJECTED" ? new Date() : null },
    });
    await logActivity(tx, u.organizationId, "APPLICATION", app.id, staffActor(u), action, { document: d.name, note: extra.rejectionNote });
    await autoAdvance(tx, app.id);
  });
  return { d, app };
}

export async function approveDoc(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "documents.approve");
  const { d, app } = await setDocStatus(u, reqStr(fd, "docId"), "APPROVED", "doc_approved");
  await flash(`${d.name} approved.`, { kind: "doc_status", docId: d.id, status: d.status });
  refresh(app.id);
}

/** "Return to customer": rejected with a reason; the customer is emailed straight away. */
export async function returnDoc(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "documents.return");
  const note = readText(fd, "note", 1000, "Note") ?? "Please upload a clearer copy.";
  const { d, app } = await setDocStatus(u, reqStr(fd, "docId"), "REJECTED", "doc_rejected", { rejectionNote: note });
  await sendDocumentRequest(app.id, "reminder");
  await flash(`${d.name} returned to the customer.`, { kind: "doc_status", docId: d.id, status: d.status });
  refresh(app.id);
}

/** "Reopen for review": an approved document goes back to Submitted. */
export async function reopenDoc(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "documents.review");
  const { d, app } = await getDoc(u, reqStr(fd, "docId"));
  await db.applicationDocument.update({ where: { id: d.id }, data: { status: "UPLOADED", reviewedAt: null } });
  if (["READY_TO_SUBMIT"].includes(app.stage)) await db.application.update({ where: { id: app.id }, data: { stage: "DOCS_REVIEW", stageChangedAt: new Date() } });
  await logActivity(db, u.organizationId, "APPLICATION", app.id, staffActor(u), "doc_reopened", { document: d.name, note: str(fd, "note") });
  await flash(`${d.name} reopened for review.`, { kind: "doc_status", docId: d.id, status: d.status });
  refresh(app.id);
}

export async function markNotNeeded(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "documents.review");
  const { d, app } = await setDocStatus(u, reqStr(fd, "docId"), "NOT_NEEDED", "doc_not_needed");
  await flash(`${d.name} marked not needed.`, { kind: "doc_status", docId: d.id, status: d.status });
  refresh(app.id);
}

/** Reminder for one document (from the row menu) or every outstanding one. */
export async function sendReminder(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "documents.review");
  const a = await getApp(u, reqStr(fd, "id"));
  const docId = str(fd, "docId");
  const doc = docId ? await db.applicationDocument.findFirst({ where: { id: docId, applicationId: a.id } }) : null;
  const r = await sendDocumentRequest(a.id, "reminder", doc ? `A quick reminder about your ${doc.name}.` : null);
  if (r.sent) {
    const open = doc ? [doc] : await db.applicationDocument.findMany({ where: { applicationId: a.id, status: { in: ["REQUESTED", "REJECTED"] } } });
    await db.reminder.createMany({ data: open.map((d) => ({ applicationId: a.id, applicationDocumentId: d.id })) });
    await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), "reminder_sent", { documents: doc ? [doc.name] : undefined });
  }
  await flash(r.sent ? `Reminder sent to ${a.customer.email}.` : `Not sent: ${r.reason}.`);
  refresh(a.id);
}

/** "Request documents": asks for the chosen (or every not-yet-requested) document in one email. */
export async function requestDocuments(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "documents.review");
  const a = await getApp(u, reqStr(fd, "id"));
  const now = new Date();
  const due = docDueDate(now, readSettings(a.organization.settings), a.travelDate, a.visaType.processingDays ?? a.visaType.country.typicalProcessingDays);
  const ids = fd.getAll("docIds").map(String);
  const toRequest = await db.applicationDocument.findMany({
    where: { applicationId: a.id, ...(ids.length ? { id: { in: ids } } : { status: "NOT_REQUESTED" }) },
  });
  await db.applicationDocument.updateMany({
    where: { id: { in: toRequest.filter((d) => d.status !== "REJECTED").map((d) => d.id) } },
    data: { status: "REQUESTED", requestedAt: now, dueAt: due },
  });
  if (["READY_TO_SUBMIT", "DOCS_REVIEW"].includes(a.stage) && toRequest.some((d) => d.required)) {
    await db.application.update({ where: { id: a.id }, data: { stage: "DOCS_PENDING", stageChangedAt: now } });
  }
  const r = await sendDocumentRequest(a.id, "request", readText(fd, "message", 2000, "Message"));
  await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), "doc_requested", { documents: toRequest.map((d) => d.name), note: r.sent ? undefined : r.reason });
  await flash(r.sent ? `${toRequest.length} document${toRequest.length === 1 ? "" : "s"} requested from ${a.customer.fullName}.` : `Saved, but not emailed: ${r.reason}.`);
  refresh(a.id);
}

export async function approveAllUploaded(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "documents.approve");
  const a = await getApp(u, reqStr(fd, "id"));
  const docs = await db.applicationDocument.findMany({ where: { applicationId: a.id, status: "UPLOADED" } });
  await db.$transaction(async (tx) => {
    await tx.applicationDocument.updateMany({ where: { id: { in: docs.map((d) => d.id) } }, data: { status: "APPROVED", rejectionNote: null, reviewedAt: new Date() } });
    await logActivity(tx, u.organizationId, "APPLICATION", a.id, staffActor(u), "doc_approved", { documents: docs.map((d) => d.name) });
    await autoAdvance(tx, a.id);
  });
  await flash(`${docs.length} document${docs.length === 1 ? "" : "s"} approved.`);
  refresh(a.id);
}

/** Adds documents from the library (or a one-off by name) and optionally requests them now. */
export async function addDocuments(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "applications.edit");
  const a = await getApp(u, reqStr(fd, "id"));
  const request = fd.get("request") === "on";
  const now = new Date();
  const lib = await db.libraryDocument.findMany({ where: { organizationId: u.organizationId, id: { in: fd.getAll("libraryIds").map(String) } } });
  const name = readText(fd, "name", 120, "Document name");
  const rows = [
    ...lib.map((l) => ({ name: l.name, instructions: l.instructions, reuseKey: l.reuseKey, handledBy: l.handledBy })),
    ...(name ? [{ name, instructions: str(fd, "instructions"), reuseKey: null, handledBy: "AGENCY_COLLECTS" as const }] : []),
  ];
  if (!rows.length) return;
  const max = await db.applicationDocument.aggregate({ where: { applicationId: a.id }, _max: { sortOrder: true } });
  const due = docDueDate(now, readSettings(a.organization.settings), a.travelDate, a.visaType.processingDays ?? a.visaType.country.typicalProcessingDays);
  let i = (max._max.sortOrder ?? 0) + 1;
  for (const r of rows) {
    const customerHandles = r.handledBy === "CUSTOMER_SUBMITS_DIRECTLY";
    await db.applicationDocument.create({
      data: {
        applicationId: a.id, name: r.name, instructions: r.instructions, reuseKey: r.reuseKey, handledBy: r.handledBy, required: fd.get("required") !== "off", sortOrder: i++,
        status: customerHandles ? "CUSTOMER_HANDLES" : request ? "REQUESTED" : "NOT_REQUESTED",
        requestedAt: request && !customerHandles ? now : null,
        dueAt: request && !customerHandles ? due : null,
      },
    });
    await logActivity(db, u.organizationId, "APPLICATION", a.id, staffActor(u), "doc_added", { document: r.name });
  }
  if (["READY_TO_SUBMIT", "DOCS_REVIEW"].includes(a.stage)) await db.application.update({ where: { id: a.id }, data: { stage: "DOCS_PENDING", stageChangedAt: now } });
  if (request) await sendDocumentRequest(a.id, "request");
  await flash(`${rows.length} document${rows.length === 1 ? "" : "s"} added${request ? " and requested" : ""}.`);
  refresh(a.id);
}

/** One entry point for the "Assign documents" dialog (library tab or request tab). */
export async function assignDocuments(fd: FormData) {
  if (fd.get("__request")) return requestDocuments(fd);
  return addDocuments(fd);
}
