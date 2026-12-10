import Link from "next/link";
import { handledLabel } from "@/lib/doc-catalog";
import { notFound } from "next/navigation";
import { differenceInDays, format } from "date-fns";
import { db } from "@/lib/db";
import { can, requireStaff, seesAll } from "@/lib/permissions";
import { appRef, bookingRef } from "@/lib/refs";
import { PROGRESS_STEPS, progressIndex } from "@/lib/labels";
import { PROCESS_LABEL } from "@/lib/rules";
import { timelineTitle } from "@/lib/activity-text";
import { candidatesFor } from "@/lib/candidates";
import { AppBadge, Avatar, Badge, DocBadge, Field, Icon, Progress, UnderlineTabs, ago, fmtDate, toInputDate, toInputDateTime } from "@/components/ui";
import { Dialog, DialogBody, DialogClose, DialogFooter, Submit , ActionForm} from "@/components/client";
import { AssignDialog } from "@/components/assign-dialog";
import { SignInLinkDialog } from "@/components/sign-in-link";
import { AppMoreMenu, AssignDocuments, DocActions, StatusDialog } from "./app-client";
import type { CurrentStatus } from "@/lib/status-flow";
import { approveAllUploaded, assignApplication, assignDocuments, reopenApplication, updateApplication, withdrawApplication } from "../actions";
import { CheckedInput } from "@/components/checked-input";

export default async function ApplicationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; share?: string }> }) {
  const u = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const tab = sp.tab ?? "overview";
  const a = await db.application.findFirst({
    where: { id, organizationId: u.organizationId, ...(seesAll(u) ? {} : { assignedToId: u.id }) },
    include: {
      customer: true,
      assignedTo: true,
      booking: { select: { id: true, ref: true, consultationAt: true } },
      visaType: { include: { country: true } },
      documents: { orderBy: { sortOrder: "asc" }, include: { files: { orderBy: { version: "desc" }, take: 1 } } },
    },
  });
  if (!a) notFound();

  const country = a.visaType.country;
  const docs = a.documents.filter((d) => d.status !== "NOT_NEEDED");
  const required = docs.filter((d) => d.required && d.status !== "CUSTOMER_HANDLES");
  const approvedReq = required.filter((d) => d.status === "APPROVED").length;
  const toReview = docs.filter((d) => d.status === "UPLOADED");
  const outstanding = docs.filter((d) => ["UPLOADED", "REQUESTED", "REJECTED", "NOT_REQUESTED"].includes(d.status));
  const step = progressIndex(a.stage);
  const closed = a.stage === "CLOSED";
  const first = a.customer.fullName.split(" ")[0];
  const base = `/applications/${a.id}`;
  const perms = { approve: can(u, "documents.approve"), ret: can(u, "documents.return"), upload: can(u, "documents.upload"), review: can(u, "documents.review") };
  const underlying = a.stage === "DECISION" ? a.outcome : ["SUBMITTED", "PROCESSING", "HANDED_OVER"].includes(a.stage) ? a.stage : null;
  const currentStatus = a.onHold ? "ON_HOLD" : underlying;

  const [candidates, library, activity] = await Promise.all([
    can(u, "applications.assign") ? candidatesFor(u.organizationId, null) : Promise.resolve([]),
    db.libraryDocument.findMany({ where: { organizationId: u.organizationId }, orderBy: { name: "asc" } }),
    tab === "timeline" ? db.activity.findMany({ where: { entityType: "APPLICATION", entityId: a.id, action: { not: "doc_viewed" } }, orderBy: { createdAt: "desc" }, take: 100 }) : Promise.resolve([]),
  ]);
  const assignDocs = can(u, "applications.edit") && !closed && (
    <AssignDocuments action={assignDocuments} appId={a.id} triggerClass="h-11 rounded-md border border-[#eaecf0] bg-white px-4 text-body font-medium text-ink hover:bg-slate-50"
      library={library.filter((l) => !docs.some((d) => d.name === l.name)).map((l) => ({ id: l.id, name: l.name, instructions: l.instructions, customer: l.handledBy === "AGENCY_COLLECTS" ? null : handledLabel(l.handledBy) }))}
      outstanding={docs.filter((d) => ["NOT_REQUESTED", "REQUESTED", "REJECTED"].includes(d.status)).map((d) => ({ id: d.id, name: d.name }))} />
  );

  // When each step was reached (for the progress captions)
  const since = [a.createdAt, a.submittedAt, a.stage === "PROCESSING" ? a.stageChangedAt : null, a.decisionAt, a.handedOverAt];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-display font-semibold text-ink">
            <Link href="/applications" aria-label="Back to applications" className="mr-2 text-ink hover:text-brand"><Icon name="chevron-left" size={22} /></Link>
            {appRef(a.ref)}
            <AppBadge a={a} />
            {a.isDelayed && !closed && <Badge t="red">Delayed</Badge>}
          </h1>
          <p className="mt-2 pl-[34px] text-body-lg text-ink-3">
            <Link href={`/customers/${a.customer.id}`} className="hover:text-brand">{a.customer.fullName}</Link> · {country.name} · {a.visaType.name}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {a.assignedTo ? (
            <div className="flex items-center gap-3">
              <Avatar name={a.assignedTo.name} tint size={36} />
              <div><p className="text-small text-ink-3">Assigned staff</p><p className="text-body font-semibold text-ink">{a.assignedTo.name}</p></div>
            </div>
          ) : <Badge t="red" icon="user-reassign">Unassigned</Badge>}
          <span className="mx-1 hidden h-8 w-px bg-slate-200 sm:block" />
          {can(u, "applications.assign") && !closed && (
            <AssignDialog action={assignApplication} id={a.id} candidates={candidates} currentId={a.assignedToId} kind="application" slot={null}
              sub={`${appRef(a.ref)} · ${a.customer.fullName} · ${country.name} ${a.visaType.name}`}
              trigger={a.assignedTo ? "Change" : "Assign"} triggerClass={a.assignedTo ? "btn-secondary" : "btn-primary"} />
          )}
          {can(u, "applications.status") && !closed && (
            <StatusDialog id={a.id} current={currentStatus as CurrentStatus} resume={underlying as CurrentStatus} message={a.customerMessage} note={a.internalNote} primary={!!a.assignedTo} />
          )}
          {can(u, "customers.edit") && !closed && <SignInLinkDialog customerId={a.customer.id} name={a.customer.fullName} phone={a.customer.phone} email={a.customer.email} username={a.customer.username} autoOpen={sp.share === "1"} />}
          <AppMoreMenu id={a.id} label={appRef(a.ref)} closed={closed} canStatus={can(u, "applications.status")} withdraw={withdrawApplication} reopen={reopenApplication} />
        </div>
      </div>

      <UnderlineTabs active={tab} items={[
        { key: "overview", label: "Overview", href: base },
        { key: "documents", label: `Documents${toReview.length ? ` (${toReview.length})` : ""}`, href: `${base}?tab=documents` },
        { key: "timeline", label: "Timeline", href: `${base}?tab=timeline` },
      ]} />

      {tab === "overview" && (
        <div>
          <div className="space-y-6">
            <section className="card p-3">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-ink text-heading font-semibold">Visa progress</h2>
                <span className="flex items-center gap-1.5 text-small text-ink-3"><Icon name="user-circle" size={14} />The customer sees this progress on the website</span>
              </div>
              {closed ? <p className="pb-2 text-body text-ink-3">This application was withdrawn {fmtDate(a.stageChangedAt)}.</p> : (
                <div className="grid grid-cols-5 gap-4">
                  {PROGRESS_STEPS.map((s, i) => (
                    <div key={s}>
                      <div className={`mb-4 h-2 rounded-full ${i <= step ? (a.outcome === "REJECTED" && i === 3 ? "bg-[#d92d20]" : "bg-brand") : "bg-[#eaecf0]"}`} />
                      <p className="text-body font-medium text-ink">{i === 3 && a.outcome ? (a.outcome === "APPROVED" ? "Approved" : "Rejected") : s}</p>
                      <p className="text-small text-ink-3">{i < step ? `Done${since[i] ? ` ${format(since[i]!, "d MMM")}` : ""}` : i === step ? `Since ${format(i === 0 ? a.createdAt : a.stageChangedAt, "EEE d MMM")}` : "Not started"}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card p-[18px]">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-ink text-heading font-semibold">Application details</h2>
                {can(u, "applications.edit") && (
                  <Dialog trigger="Edit" triggerClass="link text-body" title="Edit application details" sub={appRef(a.ref)} width={560}>
                    <ActionForm action={updateApplication}>
                      <input type="hidden" name="id" value={a.id} />
                      <DialogBody>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field label="Intended travel date"><CheckedInput kind="future" label="Travel date" name="travelDate" defaultValue={toInputDate(a.travelDate)} /></Field>
                          <Field label="Embassy appointment"><input name="appointmentDate" type="datetime-local" min={a.appointmentDate ? undefined : toInputDateTime(new Date())} defaultValue={toInputDateTime(a.appointmentDate)} className="input" /></Field>
                          <Field label="Embassy reference"><CheckedInput kind="reference" name="referenceNo" defaultValue={a.referenceNo ?? ""} placeholder="e.g. VFS/2026/1234" /></Field>
                          <Field label="Submission">
                            <select name="submissionMethod" defaultValue={a.submissionMethod} className="input">
                              <option value="ONLINE">Online</option><option value="EMBASSY">At the embassy</option><option value="CUSTOMER_SELF">Customer submits</option>
                            </select>
                          </Field>
                          <div className="sm:col-span-2"><Field label="Travel purpose"><input name="purpose" maxLength={300} defaultValue={a.purpose ?? ""} className="input" /></Field></div>
                        </div>
                      </DialogBody>
                      <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">Save</Submit></DialogFooter>
                    </ActionForm>
                  </Dialog>
                )}
              </div>
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
                {([
                  ["Customer", a.customer.fullName],
                  ["Destination", `${country.name} · ${PROCESS_LABEL[country.processType]}`],
                  ["Intended travel date", a.travelDate ? fmtDate(a.travelDate) : "Not set"],
                  ["Visa category", a.visaType.name],
                  ["Travel purpose", a.purpose ?? "—"],
                  ["Linked consultation", a.booking ? <Link key="b" href={`/bookings/${a.booking.id}`} className="link">{bookingRef(a.booking.ref)}{a.booking.consultationAt ? ` · ${format(a.booking.consultationAt, "d MMM")}` : ""}</Link> : "None"],
                  ["Created", `${format(a.createdAt, "EEE d MMM yyyy")}`],
                  ["Embassy reference", a.referenceNo ?? (a.appointmentDate ? `Appointment ${format(a.appointmentDate, "d MMM, HH:mm")}` : "—")],
                ] as [string, React.ReactNode][]).map(([k, v]) => (
                  <div key={k}><dt className="text-small font-semibold text-ink-3">{k}</dt><dd className="text-body text-ink">{v}</dd></div>
                ))}
              </dl>
            </section>

            <section className="card p-[18px]">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-ink text-heading font-semibold">Document completion</h2>
                <div className="flex items-center gap-5">
                  {assignDocs}
                  {toReview.length > 0 && <Link href={`${base}?tab=documents`} className="text-small text-brand hover:underline">Open reviews</Link>}
                </div>
              </div>
              <div className="mb-5 flex items-center gap-9">
                <Progress value={approvedReq} total={required.length} className="h-2 flex-1" />
                <span className="text-small font-medium text-ink">{approvedReq} of {required.length} required approved</span>
              </div>
              <p className="mb-3 text-body font-medium text-ink-3">Outstanding requirements</p>
              {outstanding.length === 0 ? <p className="text-body text-ink-3">Nothing outstanding.</p> : (
                <ul className="space-y-3">
                  {outstanding.map((d) => {
                    const days = differenceInDays(new Date(), d.files[0]?.createdAt ?? d.requestedAt ?? d.createdAt);
                    return (
                      <li key={d.id} className="flex items-center justify-between gap-3">
                        <span className="text-body font-semibold text-ink">{d.name}{d.handledBy === "UPLOAD_AND_ORIGINAL" && <span className="ml-2 text-small font-medium text-brand">+ original at appointment</span>}</span>
                        {d.status === "UPLOADED" ? <Badge t="amber">Awaiting review · {days}d</Badge>
                          : d.status === "REJECTED" ? <Badge t="red">Returned · {days}d</Badge>
                          : d.status === "REQUESTED" ? <Badge t="gray">Waiting for customer · {days}d</Badge>
                          : <Badge t="gray">Not requested</Badge>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

        </div>
      )}

      {tab === "documents" && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <h2 className="text-ink text-heading font-semibold">Document requirements</h2>
            <div className="flex items-center gap-3">
              {toReview.length > 1 && perms.approve && (
                <form action={approveAllUploaded}><input type="hidden" name="id" value={a.id} /><Submit className="h-11 rounded-md px-4 text-body font-medium text-success hover:bg-[#e7ffe4]">Approve all {toReview.length}</Submit></form>
              )}
              {assignDocs}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Document</th><th className="th">Requirement</th><th className="th">Status</th><th className="th">Submitted</th><th className="th">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {a.documents.map((d) => {
                  const f = d.files[0];
                  return (
                    <tr key={d.id} className={d.status === "NOT_NEEDED" ? "opacity-50" : ""}>
                      <td className="td">
                        <p className="font-medium text-ink">{d.name}{d.handledBy === "UPLOAD_AND_ORIGINAL" && <span className="ml-2 text-small font-medium text-brand">+ original at appointment</span>}</p>
                        <p className="text-body text-ink-3">{d.required ? "Required" : "Optional"}{f ? ` · ${f.fileName}` : d.instructions ? ` · ${d.instructions}` : ""}</p>
                        {d.status === "REJECTED" && d.rejectionNote && <p className="text-small text-danger">Returned: {d.rejectionNote}</p>}
                        {f?.source && <p className="text-small text-ink-3">{f.source}</p>}
                      </td>
                      <td className="td text-ink-2">{d.required ? "Required" : "Optional"}</td>
                      <td className="td"><DocBadge s={d.status} /></td>
                      <td className="td whitespace-nowrap text-ink-2">{f ? ago(f.createdAt) : d.requestedAt ? `Asked ${ago(d.requestedAt)}` : "—"}</td>
                      <td className="td">
                        {d.status === "CUSTOMER_HANDLES" || d.status === "NOT_NEEDED" ? <span className="text-small text-ink-3">{d.status === "NOT_NEEDED" ? "Not needed" : "Customer does it themselves"}</span> : (
                          <DocActions appId={a.id} can={perms} doc={{ id: d.id, name: d.name, status: d.status, fileId: f?.id ?? null, fileName: f?.fileName ?? null, customerFirst: first }} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-200 px-5 py-4 text-body text-ink-2">Visa Consultants and Super Admins can upload hard copies on the customer&apos;s behalf. The customer is notified of every change.</p>
        </section>
      )}

      {tab === "timeline" && (
        <section className="card p-4">
          <div className="mb-3 flex flex-wrap justify-between gap-2 text-small">
            <h2 className="text-ink text-heading font-semibold">Timeline</h2>
            <span className="text-ink-2">Created {format(a.createdAt, "EEE d MMM")} · Last updated {ago(a.updatedAt)}</span>
          </div>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {activity.map((e) => {
              const recent = Date.now() - e.createdAt.getTime() < 3600e3;
              return (
                <li key={e.id} className="flex items-center justify-between gap-4 py-2.5">
                  <div className="flex gap-2.5">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-slate-400" />
                    <div>
                      <p className="text-body text-ink">{timelineTitle(e)}</p>
                      <p className="text-small text-ink-3">{e.actorName ?? "System"}</p>
                    </div>
                  </div>
                  <span className={`text-small whitespace-nowrap ${recent ? "text-success" : "text-ink-2"}`}>{recent ? ago(e.createdAt) : format(e.createdAt, "EEE d MMM, h:mm a")}</span>
                </li>
              );
            })}
            {activity.length === 0 && <li className="py-6 text-center text-body text-ink-3">Nothing yet.</li>}
          </ul>
        </section>
      )}
    </>
  );
}
