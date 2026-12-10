"use server";
import { revalidatePath } from "next/cache";
import type { BookingSource, ConsultationType } from "@prisma/client";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { assertCan, requireStaff, seesAll, staffActor, type Staff } from "@/lib/permissions";
import { date, reqStr, str } from "@/lib/forms";
import { nextRef, bookingRef } from "@/lib/refs";
import { notifyAdmins, notifyAssignment } from "@/lib/notify";
import { sendMail } from "@/lib/email";
import { flash } from "@/lib/flash";
import { CONSULT_TYPE } from "@/lib/labels";
import { fmtShort } from "@/components/ui";
import { format } from "date-fns";
import { followUpDate } from "@/lib/follow-up";
import type { FormState } from "@/lib/form-state";
import { run, UserError } from "@/lib/safe-action";
import { readAmount, readChoice, readEmail, readFutureDate, readName, readPastDate, readPhone, readReference, readText, readUrl } from "@/lib/read";

async function getBooking(u: Staff, id: string) {
  const b = await db.booking.findFirst({ where: { id, organizationId: u.organizationId } });
  if (!b) throw new Error("Booking not found");
  if (!seesAll(u) && b.assignedToId && b.assignedToId !== u.id) throw new Error("Not your booking");
  return b;
}
const refresh = (id?: string) => {
  revalidatePath("/bookings");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  if (id) revalidatePath(`/bookings/${id}`);
};

export async function createBooking(prev: FormState, fd: FormData): Promise<FormState> {
  return run(prev, async () => {
  const u = await requireStaff();
  assertCan(u, "bookings.edit");
  const fields = bookingFields(fd);
  const selfAssign = u.role !== "ADMIN" && !u.access.perms.includes("bookings.assign");
  const b = await db.$transaction(async (tx) => {
    const ref = await nextRef(tx, u.organizationId, "booking");
    const b = await tx.booking.create({
      data: {
        ref,
        organizationId: u.organizationId,
        source: readChoice<BookingSource>(fd, "source", SOURCES, "PHONE"),
        ...fields,
        travelDate: readFutureDate(fd, "travelDate", "Travel date"),
        // a Visa Consultant who adds a booking (and may not assign) owns it straight away
        assignedToId: selfAssign ? u.id : null,
        assignedAt: selfAssign ? new Date() : null,
        status: selfAssign ? "ASSIGNED" : "NEW",
      },
    });
    await logActivity(tx, u.organizationId, "BOOKING", b.id, staffActor(u), "created", { ref: bookingRef(ref) });
    return b;
  });
  if (!b.assignedToId) await notifyAdmins(u.organizationId, `New booking ${bookingRef(b.ref)} (${b.name}) needs a Visa Consultant`, `/bookings/${b.id}`);
  await flash(`Booking ${bookingRef(b.ref)} added.`);
  refresh();
  });
}

const SOURCES = ["PHONE", "WALK_IN", "WHATSAPP", "EMAIL", "WEB_FORM"] as const;
const TYPES: ConsultationType[] = ["OFFICE", "VIDEO", "HOME"];

/** Fields shared by "New booking" and "Edit booking", each checked. */
function bookingFields(fd: FormData) {
  return {
    name: readName(fd, "name", "Full name"),
    phone: readPhone(fd, true),
    email: readEmail(fd),
    destinationCountryId: str(fd, "countryId"),
    consultationAt: date(fd, "consultationAt"),
    consultationType: readChoice<ConsultationType>(fd, "consultationType", TYPES, "OFFICE"),
    durationMin: Number(readChoice(fd, "durationMin", ["30", "45", "60", "90"], "60")),
    purpose: readText(fd, "purpose", 300, "Purpose"),
    notes: readText(fd, "notes", 2000, "Notes"),
  };
}

export async function updateBooking(prev: FormState, fd: FormData): Promise<FormState> {
  return run(prev, async () => {
  const u = await requireStaff();
  assertCan(u, "bookings.edit");
  const b = await getBooking(u, reqStr(fd, "id"));
  await db.booking.update({
    where: { id: b.id },
    data: { ...bookingFields(fd), travelDate: readFutureDate(fd, "travelDate", "Travel date", b.travelDate) },
  });
  await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), "updated");
  await flash("Booking updated.");
  refresh(b.id);
  });
}

export async function assignBooking(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "bookings.assign");
  const b = await getBooking(u, reqStr(fd, "id"));
  const to = reqStr(fd, "assignedToId");
  const user = await db.user.findFirst({ where: { id: to, organizationId: u.organizationId, active: true } });
  if (!user) throw new Error("Choose an active Visa Consultant");
  await db.booking.update({
    where: { id: b.id },
    data: { assignedToId: to, assignedAt: new Date(), status: b.status === "NEW" ? "ASSIGNED" : b.status },
  });
  await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), "assigned", { to: user.name, ref: bookingRef(b.ref) });
  if (to !== u.id) await notifyAssignment("booking", b.id, to, `Booking ${bookingRef(b.ref)} (${b.name})`);
  await flash(`${bookingRef(b.ref)} assigned to ${user.name}.`);
  refresh(b.id);
}

export async function setConsultationStatus(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "bookings.edit");
  const b = await getBooking(u, reqStr(fd, "id"));
  const s = reqStr(fd, "status") as "ATTENDED" | "NO_SHOW" | "SCHEDULED";
  await db.booking.update({
    where: { id: b.id },
    data: {
      consultationStatus: s,
      status: s === "ATTENDED" ? (b.status === "CONVERTED" ? b.status : "CONSULTED") : s === "SCHEDULED" ? (b.assignedToId ? "ASSIGNED" : "NEW") : b.status,
      assignedToId: b.assignedToId ?? (s === "ATTENDED" ? u.id : null),
    },
  });
  await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), s === "ATTENDED" ? "consulted" : s === "NO_SHOW" ? "no_show" : "reopened", { ref: bookingRef(b.ref) });
  await flash(s === "ATTENDED" ? "Consultation marked as attended." : s === "NO_SHOW" ? `${b.name} recorded as a no-show.` : "Booking reopened.");
  refresh(b.id);
}

export async function cancelBooking(fd: FormData) {
  const u = await requireStaff();
  assertCan(u, "bookings.cancel");
  const b = await getBooking(u, reqStr(fd, "id"));
  const reason = readText(fd, "reason", 1000, "Reason");
  await db.booking.update({ where: { id: b.id }, data: { consultationStatus: "CANCELLED", status: "LOST", lostReason: reason ?? "Cancelled" } });
  await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), "cancelled", { reason, ref: bookingRef(b.ref) });
  await flash(`${bookingRef(b.ref)} cancelled.`, { kind: "booking_cancel", bookingId: b.id });
  refresh(b.id);
}

export async function sendMeetingLink(prev: FormState, fd: FormData): Promise<FormState> {
  return run(prev, async () => {
  const u = await requireStaff();
  assertCan(u, "bookings.edit");
  const b = await getBooking(u, reqStr(fd, "id"));
  const link = readUrl(fd, "meetingLink");
  const note = readText(fd, "message", 2000, "Message");
  const mail = !b.email ? null : await sendMail({
      to: b.email,
      subject: `Your consultation on ${fmtShort(b.consultationAt)}`,
      heading: `Hi ${b.name}`,
      lines: [
        `Your ${CONSULT_TYPE[b.consultationType].toLowerCase()} is booked for ${fmtShort(b.consultationAt)} (${bookingRef(b.ref)}).`,
        ...(note ? [note] : []),
        ...(link ? [`Join here: ${link}`] : []),
      ],
      cta: link ? { label: "Join meeting", url: link } : undefined,
    });
  await db.booking.update({ where: { id: b.id }, data: { meetingLink: link ?? b.meetingLink, ...(mail?.sent ? { meetingSentAt: new Date() } : {}) } });
  await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), "meeting_sent", { ref: bookingRef(b.ref) });
  await flash(
    !b.email ? "Saved. The customer has no email address, so nothing was sent."
    : mail?.sent ? `Meeting details sent to ${b.email}.`
    : `Saved, but the email was NOT sent (${mail?.error}). Send the link by WhatsApp or phone for now.`,
    undefined,
    !!mail && !mail.sent, // keep a failure on screen until it's read
  );
  refresh(b.id);
  });
}

/** Payment details are Super Admin only (as noted on the Permissions screen). */
export async function recordPayment(prev: FormState, fd: FormData): Promise<FormState> {
  return run(prev, async () => {
  const u = await requireStaff();
  if (u.role !== "ADMIN") throw new UserError("Only a Super Admin can change payment details.");
  const b = await getBooking(u, reqStr(fd, "id"));
  const amount = readAmount(fd, "amount", false);
  await db.booking.update({
    where: { id: b.id },
    data: {
      paymentAmount: amount,
      paymentCurrency: readChoice(fd, "currency", CURRENCIES, "LKR"),
      paymentMethod: readText(fd, "method", 40, "Payment method"),
      paymentRef: readReference(fd, "reference"),
      paidAt: amount ? readPastDate(fd, "paidAt", "Paid on") ?? new Date() : null,
    },
  });
  await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), "payment_recorded", { amount, ref: bookingRef(b.ref) });
  await flash("Payment saved.");
  refresh(b.id);
  });
}
const CURRENCIES = ["LKR", "USD", "EUR", "GBP", "AUD", "CAD", "NZD", "AED", "SGD", "JPY", "INR"] as const;

// ---------- not going ahead / follow-up ----------

/** After a consultation (or a no-show): record why, when to follow up, and marketing consent — one dialog. */
export async function notGoingAheadForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireStaff();
    assertCan(u, "bookings.edit");
    const b = await getBooking(u, reqStr(fd, "id"));
    if (b.status === "CONVERTED") throw new UserError("This booking already has a visa application.");
    if (b.consultationStatus === "CANCELLED") throw new UserError("This booking was cancelled. Reopen it first.");
    const reason = readText(fd, "reason", 1000, "Reason");
    if (!reason) throw new UserError("Choose why the customer isn't going ahead.");
    const followUpAt = followUpDate(str(fd, "when") ?? "", str(fd, "date"));
    if (str(fd, "date") && str(fd, "when") === "date") readFutureDate(fd, "date", "The follow-up date");
    const marketingConsent = fd.get("marketing") === "on";
    await db.booking.update({
      where: { id: b.id },
      data: {
        status: followUpAt ? "FOLLOW_UP" : "LOST", lostReason: reason, followUpAt, followUpNote: readText(fd, "note", 1000, "Note"), followUpNotifiedAt: null, marketingConsent,
        assignedToId: b.assignedToId ?? u.id,
      },
    });
    await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), "not_going_ahead", {
      ref: bookingRef(b.ref), reason, to: followUpAt ? `follow up ${format(followUpAt, "EEE d MMM")}` : "no follow-up",
    });
    await flash(followUpAt ? `Saved. ${b.name} is in Follow-up for ${format(followUpAt, "EEE d MMM")}.` : `Saved. ${b.name} isn't going ahead${marketingConsent ? " and can receive marketing" : ""}.`);
    refresh(b.id);
  });
}

/** Log a follow-up call: set the next date, close it, or the customer is going ahead (then the wizard opens). */
export async function updateFollowUpForm(prev: FormState, fd: FormData) {
  return run(prev, async () => {
    const u = await requireStaff();
    assertCan(u, "bookings.edit");
    const b = await getBooking(u, reqStr(fd, "id"));
    if (b.status !== "FOLLOW_UP" && b.status !== "LOST") throw new UserError("This booking isn't in follow-up any more. Refresh the page.");
    const followUpAt = followUpDate(str(fd, "when") ?? "", str(fd, "date"));
    if (str(fd, "date") && str(fd, "when") === "date") readFutureDate(fd, "date", "The follow-up date");
    const note = readText(fd, "note", 1000, "Note");
    const marketingConsent = fd.get("marketing") === "on";
    await db.booking.update({
      where: { id: b.id },
      data: {
        status: followUpAt ? "FOLLOW_UP" : "LOST", followUpAt, followUpNotifiedAt: null, marketingConsent,
        followUpNote: note ? `${format(new Date(), "d MMM")}: ${note}${b.followUpNote ? `\n${b.followUpNote}` : ""}` : b.followUpNote,
      },
    });
    await logActivity(db, u.organizationId, "BOOKING", b.id, staffActor(u), "followed_up", { ref: bookingRef(b.ref), reason: note, to: followUpAt ? `next ${format(followUpAt, "EEE d MMM")}` : "closed" });
    await flash(followUpAt ? `Next follow-up with ${b.name}: ${format(followUpAt, "EEE d MMM")}.` : `Follow-up with ${b.name} closed.`);
    refresh(b.id);
  });
}
