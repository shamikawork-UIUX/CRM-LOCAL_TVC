import Link from "next/link";
import { notFound } from "next/navigation";
import { addMinutes, differenceInDays, format } from "date-fns";
import { db } from "@/lib/db";
import { can, requirePermission, seesAll } from "@/lib/permissions";
import { appRef, bookingRef } from "@/lib/refs";
import { CONSULT_STATUS, CONSULT_TYPE } from "@/lib/labels";
import { candidatesFor } from "@/lib/candidates";
import { wizardData } from "@/lib/wizard-data";
import { Avatar, Badge, ConsultBadge, Field, Fields, Icon, money, toInputDateTime } from "@/components/ui";
import { Dialog, DialogBody, DialogClose, DialogFooter, Submit , ActionForm} from "@/components/client";
import { AssignDialog } from "@/components/assign-dialog";
import { CreateApplicationWizard } from "@/components/wizard";
import { createFromWizard } from "../../applications/wizard-actions";
import { BookingForm } from "../booking-form";
import { assignBooking, cancelBooking, notGoingAheadForm, recordPayment, sendMeetingLink, setConsultationStatus, updateBooking, updateFollowUpForm } from "../actions";
import { FollowUpDialog } from "@/components/follow-up-dialog";
import { followUpDue } from "@/lib/follow-up";
import { CheckedInput } from "@/components/checked-input";

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("bookings.view");
  const { id } = await params;
  const b = await db.booking.findFirst({
    where: { id, organizationId: u.organizationId },
    include: { destinationCountry: true, assignedTo: true, customer: true, applications: { select: { id: true, ref: true } } },
  });
  if (!b || (!seesAll(u) && b.assignedToId !== u.id)) notFound();

  const slot = b.consultationAt ? { start: b.consultationAt, end: addMinutes(b.consultationAt, b.durationMin) } : null;
  const when = slot ? `${format(slot.start, "EEE d MMM yyyy, HH:mm")}–${format(slot.end, "HH:mm")}` : "Not scheduled";
  const [history, previous, countries, candidates, wizard] = await Promise.all([
    db.activity.findMany({ where: { entityType: "BOOKING", entityId: b.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.booking.count({ where: { organizationId: u.organizationId, id: { not: b.id }, OR: [{ phone: b.phone }, ...(b.email ? [{ email: b.email }] : [])] } }),
    db.country.findMany({ where: { organizationId: u.organizationId }, orderBy: { name: "asc" } }),
    can(u, "bookings.assign") ? candidatesFor(u.organizationId, slot, b.id) : Promise.resolve([]),
    wizardData(u.organizationId, { bookingId: b.id, name: b.name, email: b.email, phone: b.phone, countryId: b.destinationCountryId, assignedToId: b.assignedToId, customerId: b.customerId }),
  ]);
  const app = b.applications[0];
  const cancelled = b.consultationStatus === "CANCELLED";
  const paid = b.paymentAmount != null;
  const canEdit = can(u, "bookings.edit") && !cancelled;
  const assign = (label: string, cls: string) => (
    <AssignDialog action={assignBooking} id={b.id} candidates={candidates} currentId={b.assignedToId} kind="booking"
      sub={`${bookingRef(b.ref)} · ${CONSULT_TYPE[b.consultationType]} · ${slot ? `${format(slot.start, "EEE d MMM, HH:mm")}–${format(slot.end, "HH:mm")}` : "no time set"}`}
      slot={slot ? `${format(slot.start, "EEE d MMM, HH:mm")}–${format(slot.end, "HH:mm")}` : null}
      trigger={<><Icon name="user-plus" />{label}</>} triggerClass={cls} />
  );
  const followUp = b.status === "FOLLOW_UP";
  const notAhead = b.status === "LOST" && !cancelled;
  const due = followUp ? followUpDue(b.followUpAt) : null;
  const notGoingAheadBtn = canEdit && (
    <FollowUpDialog action={notGoingAheadForm} mode="new" bookingId={b.id} name={b.name} marketing={b.marketingConsent} trigger="Not going ahead" triggerClass="btn-secondary btn-lg" />
  );
  const logFollowUpBtn = (label: string) => canEdit && (
    <FollowUpDialog action={updateFollowUpForm} mode="update" bookingId={b.id} name={b.name} marketing={b.marketingConsent} trigger={label} triggerClass="btn-secondary btn-lg" />
  );
  const wizardBtn = can(u, "customers.create") && (
    <CreateApplicationWizard data={wizard} action={createFromWizard} trigger="Start visa application" triggerClass="btn-primary shrink-0" />
  );

  // Next-step banner
  let next: { title: string; text: string; action?: React.ReactNode; tone?: "blue" | "gray" | "red" | "amber" };
  if (cancelled) next = { title: "This booking was cancelled", text: b.lostReason && b.lostReason !== "Cancelled" ? `Reason: ${b.lostReason}` : "It no longer appears on the calendar.", tone: "gray" };
  else if (app) next = { title: "Visa application started", text: `${appRef(app.ref)} was created from this booking.`, action: <Link href={`/applications/${app.id}`} className="btn-primary btn-lg">Open application</Link> };
  else if (followUp) next = {
    title: `Follow up with ${b.name}${b.followUpAt ? ` · ${format(b.followUpAt, "EEE d MMM")}` : ""}`,
    text: `${b.lostReason ?? "Not going ahead yet"}. If they're ready now, start the visa application.`,
    tone: due?.tone === "red" ? "red" : due?.tone === "amber" ? "amber" : "gray",
    action: <div className="flex flex-wrap gap-3">{logFollowUpBtn("Log follow-up")}{wizardBtn}</div>,
  };
  else if (notAhead) next = {
    title: "Not going ahead", text: `${b.lostReason ?? "No reason recorded"}. No follow-up planned${b.marketingConsent ? " · agreed to marketing" : ""}.`, tone: "gray",
    action: <div className="flex flex-wrap gap-3">{logFollowUpBtn("Follow up again")}{wizardBtn}</div>,
  };
  else if (!b.assignedToId) next = { title: "Next step: assign a Visa Consultant", text: "The booking is confirmed. The customer is waiting for meeting details.", tone: "red", action: can(u, "bookings.assign") ? assign("Assign Visa Consultant", "btn-primary btn-lg") : undefined };
  else if (b.consultationStatus === "ATTENDED") next = { title: "Next step: start the visa application", text: `The consultation is done${paid ? " and paid" : ""}. Starting the application also creates the customer's website login. Not ready yet? Save them for follow-up.`, action: <div className="flex flex-wrap gap-3">{notGoingAheadBtn}{wizardBtn}</div> };
  else if (b.consultationStatus === "NO_SHOW") next = { title: "The customer did not attend", text: "Reschedule, mark it attended if they joined late, or save them for follow-up.", action: canEdit && <div className="flex flex-wrap gap-3">{notGoingAheadBtn}<StatusButton id={b.id} status="ATTENDED" label="Mark attended" cls="btn-primary btn-lg" /></div> };
  else next = {
    title: "Next step: hold the consultation", text: b.meetingSentAt ? `Meeting details sent ${format(b.meetingSentAt, "EEE d MMM, HH:mm")}.` : "Send the meeting details, then record how it went.",
    action: canEdit && <div className="flex gap-2"><StatusButton id={b.id} status="NO_SHOW" label="No-show" cls="btn-secondary btn-lg" /><StatusButton id={b.id} status="ATTENDED" label="Mark attended" cls="btn-primary btn-lg" /></div>,
  };
  const banner = { blue: "bg-[#e4f2ff] text-brand", gray: "bg-[#f2f4f7] text-ink-2", red: "bg-[#fef3f2] text-[#b42318]", amber: "bg-[#fef3c7] text-[#b45309]" }[next.tone ?? "blue"];

  return (
    <>
      <Link href="/bookings" className="mb-6 inline-flex items-center gap-2 text-body-lg font-medium text-ink hover:text-brand"><Icon name="chevron-left" size={18} />Bookings</Link>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
       <div>
        <h1 className="flex flex-wrap items-center gap-4 text-display font-semibold text-ink">
          {bookingRef(b.ref)}
          <ConsultBadge s={b.consultationStatus} />
          {b.status === "CONVERTED" ? <Badge t="green">Converted</Badge> : followUp ? <Badge t={due?.tone === "red" ? "red" : "amber"}>Follow-up{due ? ` · ${due.label}` : ""}</Badge> : notAhead ? <Badge>Not going ahead</Badge> : !b.assignedToId && !cancelled && <Badge t="red">Unassigned</Badge>}
        </h1>
        <p className="mt-2 text-body-lg text-ink-3">{b.name} · {CONSULT_TYPE[b.consultationType]} · <span className="font-medium text-ink-2">{when}</span></p>
       </div>
          {!cancelled && !app && (
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Dialog trigger={<><Icon name="video" />{b.meetingSentAt ? "Resend meeting link" : "Send meeting link"}</>} triggerClass="btn-secondary" title="Send meeting details" sub={`${b.email ?? "No email on file"} · ${when}`} width={520}>
                <ActionForm action={sendMeetingLink}>
                  <input type="hidden" name="id" value={b.id} />
                  <DialogBody>
                    <Field label={b.consultationType === "VIDEO" ? "Meeting link" : "Meeting link (optional)"}><CheckedInput kind="url" name="meetingLink" required={b.consultationType === "VIDEO"} defaultValue={b.meetingLink ?? ""} placeholder="https://meet.google.com/…" /></Field>
                    <Field label="Message (optional)"><textarea name="message" rows={3} maxLength={2000} placeholder={b.consultationType === "OFFICE" ? "e.g. Our office is at 12 Galle Road, Colombo 3." : "Anything the customer should prepare"} className="textarea" /></Field>
                  </DialogBody>
                  <DialogFooter><DialogClose /><Submit className="btn-dialog-primary" pending="Sending…">Send</Submit></DialogFooter>
                </ActionForm>
              </Dialog>
            )}
            {can(u, "bookings.cancel") && (
              <Dialog trigger="Cancel booking" triggerClass="btn-danger" title="Cancel booking?" sub={`${bookingRef(b.ref)} · ${b.name}. It leaves the calendar and the customer is not contacted automatically.`} width={460}>
                <form action={cancelBooking}>
                  <input type="hidden" name="id" value={b.id} />
                  <DialogBody><Field label="Reason (optional)"><textarea maxLength={1000} name="reason" rows={3} placeholder="e.g. Customer asked to cancel" className="textarea" /></Field></DialogBody>
                  <DialogFooter><DialogClose>Keep booking</DialogClose><Submit className="btn-dialog-danger">Cancel booking</Submit></DialogFooter>
                </form>
              </Dialog>
            )}
          </div>
        )}
        {cancelled && can(u, "bookings.cancel") && <StatusButton id={b.id} status="SCHEDULED" label="Reopen booking" cls="btn-secondary" />}
      </div>

      <div className={`mb-10 flex flex-wrap items-center justify-between gap-4 rounded-md px-3 py-5 ${banner}`}>
        <div>
          <p className="text-heading font-semibold">{next.title}</p>
          <p className="text-body">{next.text}</p>
        </div>
        {next.action}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_306px] 2xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <section className="card px-[18px] py-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-ink text-heading font-semibold">Customer</h2>
              {canEdit && (
                <Dialog trigger="Edit" triggerClass="link text-body" title="Edit booking" sub={bookingRef(b.ref)}>
                  <BookingForm action={updateBooking} countries={countries} b={b} submit="Save changes" />
                </Dialog>
              )}
            </div>
            <Fields items={[
              ["Full name", b.name],
              ["Email", b.email],
              ["Contact number", b.phone],
              ["Preferred destination", b.destinationCountry?.name ?? "Not decided"],
              ["Customer record", b.customer ? <Link href={`/customers/${b.customer.id}`} className="link">{b.customer.fullName}{b.customer.username ? " · portal login set" : ""}</Link> : "New customer"],
              ["Previous bookings", previous ? `${previous}` : "None"],
            ]} />
          </section>

          <section className="card px-[18px] py-6">
            <h2 className="mb-4 text-ink text-heading font-semibold">Consultation</h2>
            <Fields items={[
              ["Consultation", CONSULT_TYPE[b.consultationType]],
              ["Date", slot ? format(slot.start, "EEE d MMM yyyy") : "Not scheduled"],
              ["Time", slot ? `${format(slot.start, "HH:mm")}–${format(slot.end, "HH:mm")}` : "—"],
              ["Purpose", b.purpose],
              ["Consultation status", CONSULT_STATUS[b.consultationStatus][0]],
              ["Meeting details", b.meetingSentAt ? `Sent ${format(b.meetingSentAt, "EEE d MMM, HH:mm")}` : "Not yet sent"],
            ]} />
            {b.notes && <p className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-body text-ink-2">{b.notes}</p>}
          </section>

          <section className="card px-[18px] py-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-ink text-heading font-semibold">Payment</h2>
              {u.role === "ADMIN" && (
                <Dialog trigger={paid ? "Edit" : "Record payment"} triggerClass="link text-body" title={paid ? "Edit payment" : "Record payment"} sub="Only a Super Admin can change payment details." width={520}>
                  <ActionForm action={recordPayment}>
                    <input type="hidden" name="id" value={b.id} />
                    <DialogBody>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Amount (LKR)"><CheckedInput kind="amount" name="amount" required defaultValue={b.paymentAmount ?? ""} placeholder="e.g. 15000" /></Field>
                        <Field label="Method"><input name="method" maxLength={40} defaultValue={b.paymentMethod ?? ""} placeholder="e.g. Card ending 4242" className="input" /></Field>
                        <Field label="Transaction reference"><CheckedInput kind="reference" name="reference" defaultValue={b.paymentRef ?? ""} placeholder="e.g. TXN-8F2K91" /></Field>
                        <Field label="Paid on"><input name="paidAt" type="datetime-local" max={toInputDateTime(new Date(Date.now() + 864e5))} defaultValue={toInputDateTime(b.paidAt ?? new Date())} className="input" /></Field>
                      </div>
                    </DialogBody>
                    <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">Save payment</Submit></DialogFooter>
                  </ActionForm>
                </Dialog>
              )}
            </div>
            {paid ? (
              <Fields items={[
                ["Amount", money(b.paymentAmount!, b.paymentCurrency)],
                ["Method", b.paymentMethod],
                ["Transaction reference", b.paymentRef],
                ["Paid on", b.paidAt ? format(b.paidAt, "EEE d MMM, HH:mm") : "—"],
              ]} />
            ) : <p className="text-body text-ink-3">No payment recorded yet.</p>}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-3">
            <h2 className="mb-3 text-ink text-heading font-semibold">Assignment</h2>
            {b.assignedTo ? (
              <div className="mb-5 flex items-center gap-3 rounded-[10px] bg-[#f2f4f7] p-3">
                <Avatar name={b.assignedTo.name} tint size={36} />
                <div><p className="text-body font-semibold text-ink">{b.assignedTo.name}</p><p className="text-small text-ink-3">Added to their calendar</p></div>
              </div>
            ) : (
              <div className="mb-3 rounded-[10px] bg-[#fee4e2] p-3">
                <p className="text-small font-semibold text-danger">No Visa Consultant assigned</p>
                <p className="mt-2 text-small text-ink-3">{paid ? "Paid and confirmed" : "Confirmed"} {(() => { const d = differenceInDays(new Date(), b.createdAt); return d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; })()}. The customer is waiting for meeting details.</p>
              </div>
            )}
            {can(u, "bookings.assign") && !cancelled && !app && assign(b.assignedTo ? "Reassign" : "Assign Visa Consultant", "flex w-full items-center justify-center gap-2 rounded-md border border-[#eaecf0] bg-white py-2 text-body text-ink hover:bg-slate-50")}
          </section>

          {(followUp || notAhead) && (
            <section className="card p-4">
              <h2 className="mb-3 text-ink text-heading font-semibold">Follow-up</h2>
              <dl className="space-y-3 text-body">
                <div><dt className="text-small font-semibold text-ink-3">Next contact</dt><dd className="text-ink">{b.followUpAt && followUp ? `${format(b.followUpAt, "EEE d MMM yyyy")} · ${due?.label}` : "None planned"}</dd></div>
                <div><dt className="text-small font-semibold text-ink-3">Reason</dt><dd className="text-ink">{b.lostReason ?? "—"}</dd></div>
                <div><dt className="text-small font-semibold text-ink-3">Marketing</dt><dd className={b.marketingConsent ? "text-success" : "text-ink-2"}>{b.marketingConsent ? "Agreed" : "Not agreed"}</dd></div>
                {b.followUpNote && <div><dt className="text-small font-semibold text-ink-3">Notes</dt><dd className="whitespace-pre-line text-ink-2">{b.followUpNote}</dd></div>}
              </dl>
            </section>
          )}

          <section className="card p-4">
            <h2 className="mb-3 text-ink text-heading font-semibold">History</h2>
            <ol className="relative ml-1 space-y-3 border-l border-[#e4e7ec] pl-4">
              {!b.assignedToId && !cancelled && <HistoryItem color="bg-[#dc8a0b]" title="Waiting for assignment" text="Booking appears in the unassigned list" />}
              {history.length === 0 && (b.assignedToId || cancelled) && <li className="text-body text-ink-3">No changes recorded yet.</li>}
              {history.map((a) => {
                const p = (a.payload ?? {}) as Record<string, string>;
                const t = HISTORY[a.action] ?? { title: a.action.replace(/_/g, " "), color: "bg-brand" };
                const text = a.action === "payment_recorded" && paid
                  ? `${money(b.paymentAmount!, b.paymentCurrency)}${b.paymentRef ? ` · ${b.paymentRef}` : ""} · ${format(a.createdAt, "EEE d MMM, HH:mm")}`
                  : `${a.action === "created" ? `Reference ${bookingRef(b.ref)} created ${a.actorName ? `by ${a.actorName}` : "automatically"}` : [a.actorName, p.to, p.reason].filter(Boolean).join(" · ")} · ${format(a.createdAt, "EEE d MMM, HH:mm")}`;
                return <HistoryItem key={a.id} color={t.color} title={t.title} text={text} />;
              })}
            </ol>
          </section>

        </div>
      </div>
    </>
  );
}

const HISTORY: Record<string, { title: string; color: string }> = {
  created: { title: "Booking confirmed", color: "bg-brand" },
  assigned: { title: "Visa Consultant assigned", color: "bg-brand" },
  payment_recorded: { title: "Payment received", color: "bg-brand" },
  meeting_sent: { title: "Meeting details sent", color: "bg-brand" },
  consulted: { title: "Consultation attended", color: "bg-success" },
  no_show: { title: "Customer did not attend", color: "bg-[#d92d20]" },
  cancelled: { title: "Booking cancelled", color: "bg-[#d92d20]" },
  reopened: { title: "Booking reopened", color: "bg-brand" },
  converted: { title: "Visa application started", color: "bg-success" },
  updated: { title: "Details updated", color: "bg-[#98a2b3]" },
  not_going_ahead: { title: "Not going ahead", color: "bg-[#dc8a0b]" },
  followed_up: { title: "Follow-up logged", color: "bg-[#dc8a0b]" },
};

function HistoryItem({ color, title, text }: { color: string; title: string; text: string }) {
  return (
    <li className="relative">
      <span className={`absolute top-1.5 -left-[21px] size-2 rounded-full ${color}`} />
      <p className="text-body font-medium text-ink-2">{title}</p>
      <p className="text-small text-ink-3">{text}</p>
    </li>
  );
}

function StatusButton({ id, status, label, cls }: { id: string; status: string; label: string; cls: string }) {
  return (
    <form action={setConsultationStatus}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} />
      <Submit className={cls} pending="Saving…">{label}</Submit>
    </form>
  );
}
