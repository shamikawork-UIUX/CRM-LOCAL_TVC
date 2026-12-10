import Link from "next/link";
import { followUpDue } from "@/lib/follow-up";
import type { Prisma } from "@prisma/client";
import { addDays, differenceInHours, endOfDay, format, startOfDay, subDays } from "date-fns";
import { db } from "@/lib/db";
import { requirePermission, seesAll } from "@/lib/permissions";
import { appRef, bookingRef } from "@/lib/refs";
import { CONSULT_TYPE, STATUS_GROUPS, statusGroup } from "@/lib/labels";
import { FINISHED_STAGES } from "@/lib/rules";
import { dayStatus, type StaffDay } from "@/lib/availability";
import { loadStaffDays } from "@/lib/staff";
import { detail, verb } from "@/lib/activity-text";
import { Avatar, Badge, ConsultBadge, Icon, Segmented, ago } from "@/components/ui";

const PERIODS = { today: ["Today", 1], "7d": ["7 days", 7], "30d": ["30 days", 30] } as const;

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const u = await requirePermission("dashboard.view");
  const sp = await searchParams;
  const period = (sp.period && sp.period in PERIODS ? sp.period : "today") as keyof typeof PERIODS;
  const days = PERIODS[period][1];
  const now = new Date();
  const from = startOfDay(subDays(now, days - 1));
  const prevFrom = subDays(from, days);
  const org = u.organizationId;
  const all = seesAll(u);
  const bOwn: Prisma.BookingWhereInput = all ? {} : { assignedToId: u.id };
  const aOwn: Prisma.ApplicationWhereInput = all ? {} : { assignedToId: u.id };
  const created = (gte: Date, lt: Date) => ({ createdAt: { gte, lt } });
  const live = { consultationStatus: { not: "CANCELLED" as const } };
  const openApp: Prisma.ApplicationWhereInput = { stage: { notIn: FINISHED_STAGES } };

  const [
    total, totalPrev, confirmed, confirmedPrev, unassigned, unassignedPrev, active, activePrev, reviews, reviewsPrev,
    todays, unassignedList, docsToReview, apps, activity, staff, followDue,
  ] = await Promise.all([
    db.booking.count({ where: { organizationId: org, ...bOwn, ...created(from, endOfDay(now)) } }),
    db.booking.count({ where: { organizationId: org, ...bOwn, ...created(prevFrom, from) } }),
    db.booking.count({ where: { organizationId: org, ...bOwn, ...live, ...created(from, endOfDay(now)) } }),
    db.booking.count({ where: { organizationId: org, ...bOwn, ...live, ...created(prevFrom, from) } }),
    db.booking.count({ where: { organizationId: org, assignedToId: null, status: { not: "CONVERTED" }, ...live } }),
    db.booking.count({ where: { organizationId: org, assignedToId: null, ...live, ...created(prevFrom, from) } }),
    db.application.count({ where: { organizationId: org, ...aOwn, ...openApp } }),
    db.application.count({ where: { organizationId: org, ...aOwn, ...openApp, createdAt: { lt: from } } }),
    db.applicationDocument.count({ where: { status: "UPLOADED", application: { organizationId: org, ...aOwn } } }),
    db.applicationDocument.count({ where: { status: "UPLOADED", updatedAt: { lt: from }, application: { organizationId: org, ...aOwn } } }),
    db.booking.findMany({
      where: { organizationId: org, ...bOwn, consultationAt: { gte: startOfDay(now), lt: endOfDay(now) } },
      orderBy: { consultationAt: "asc" }, take: 8,
    }),
    all ? db.booking.findMany({ where: { organizationId: org, assignedToId: null, status: { not: "CONVERTED" }, ...live }, orderBy: [{ consultationAt: { sort: "asc", nulls: "last" } }], take: 3 }) : Promise.resolve([]),
    db.applicationDocument.findMany({
      where: { status: "UPLOADED", application: { organizationId: org, ...aOwn } },
      include: { application: { select: { id: true, customer: { select: { fullName: true } } } }, files: { orderBy: { version: "desc" }, take: 1 } },
      orderBy: { updatedAt: "asc" }, take: 3,
    }),
    db.application.findMany({
      where: { organizationId: org, ...aOwn },
      select: { id: true, ref: true, stage: true, outcome: true, onHold: true, isDelayed: true, delayReason: true, customer: { select: { fullName: true } }, assignedTo: { select: { name: true, active: true } } },
    }),
    db.activity.findMany({
      where: { organizationId: org, action: { not: "doc_viewed" }, ...(all ? {} : { actorId: u.id }) },
      orderBy: { createdAt: "desc" }, take: 4,
    }),
    all ? loadStaffDays(org, startOfDay(now), addDays(startOfDay(now), 1), { includeInactive: true, salesOnly: true }) : Promise.resolve([] as StaffDay[]),
    db.booking.findMany({ where: { organizationId: org, ...bOwn, status: "FOLLOW_UP", followUpAt: { lte: endOfDay(now) } }, orderBy: { followUpAt: "asc" } }),
  ]);

  const attention = apps
    .filter((a) => !FINISHED_STAGES.includes(a.stage) && (a.onHold || a.isDelayed || (a.assignedTo && !a.assignedTo.active)))
    .map((a) => ({ ...a, why: a.onHold ? "On hold" : a.assignedTo && !a.assignedTo.active ? "Assigned staff inactive" : "Delayed" }));
  const groups = STATUS_GROUPS.map((g) => ({ ...g, n: apps.filter((a) => statusGroup(a) === g.key).length }));
  const groupsTotal = groups.reduce((s, g) => s + g.n, 0);
  const workload = staff.map((s) => ({ s, d: dayStatus(s, now) }));
  const counts = { AVAILABLE: 0, FULL: 0, UNAVAILABLE: 0 };
  for (const w of workload) counts[w.d.status]++;
  const hour = now.getHours();

  // Action tiles: the counts someone has to act on. Each is a link to the list that clears it.
  const actions = [
    all
      ? { label: "Unassigned bookings", n: unassigned, prev: unassignedPrev, href: "/bookings?tab=unassigned", hint: "Waiting for a Visa Consultant" }
      : { label: "Your consultations today", n: todays.length, prev: null, href: "/calendar?view=day", hint: "On your calendar" },
    { label: "Documents to review", n: reviews, prev: reviewsPrev, href: "/applications", hint: "Uploaded by customers" },
    { label: "Applications needing attention", n: attention.length, prev: null, href: "/applications", hint: "On hold, delayed or staff inactive" },
  ];
  // Summary row: volume for the selected period. More is good, so increases are green.
  const summary = [
    { label: all ? "Bookings" : "Your bookings", n: total, prev: totalPrev },
    { label: "Confirmed", n: confirmed, prev: confirmedPrev },
    { label: all ? "Open applications" : "Your open applications", n: active, prev: activePrev },
  ];
  const vs = period === "today" ? "yesterday" : `previous ${days} days`;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-display font-semibold text-ink">Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, {u.name.split(" ")[0]}</h1>
          <p className="mt-1 text-body-lg text-ink-3">{all ? "What needs attention across the business today." : "Your consultations, applications and reviews."}</p>
        </div>
        <Link href={all ? "/bookings" : "/applications"} className="btn-secondary">{all ? "View all bookings" : "My applications"}</Link>
      </div>

      <h2 className="sr-only">Needs action</h2>
      <div className="mb-6 grid gap-6 md:grid-cols-3">
        {actions.map((t) => {
          const diff = t.prev === null ? null : t.n - t.prev;
          return (
            <Link key={t.label} href={t.href} className="group card flex items-center justify-between gap-4 px-5 py-4 hover:border-brand">
              <div>
                <p className="flex items-center gap-2 text-body font-medium text-ink-2">
                  {t.n > 0 && <span aria-hidden className="size-2 rounded-full bg-danger" />}{t.label}
                </p>
                <p className="mt-1 text-number text-ink">{t.n}</p>
                <p className="text-small text-ink-3">
                  {t.n === 0 ? "Nothing waiting" : t.hint}
                  {diff !== null && diff !== 0 && <span className={diff > 0 ? "text-danger" : "text-success"}> · {diff > 0 ? "+" : ""}{diff} vs {vs}</span>}
                </p>
              </div>
              <Icon name="arrow-right" className="text-ink-3 group-hover:text-brand" />
            </Link>
          );
        })}
      </div>

      <section aria-label="Summary" className="card mb-4 flex flex-wrap items-center justify-between gap-4 px-5 py-3">
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {summary.map((t) => {
            const diff = t.n - t.prev;
            return (
              <div key={t.label} className="flex items-baseline gap-2">
                <dt className="text-body text-ink-3">{t.label}</dt>
                <dd className="text-heading font-semibold text-ink">{t.n}</dd>
                {diff !== 0 && <dd className={`text-small ${diff > 0 ? "text-success" : "text-ink-3"}`}>{diff > 0 ? "+" : ""}{diff} vs {vs}</dd>}
              </div>
            );
          })}
        </dl>
        <Segmented size="sm" active={period} items={Object.entries(PERIODS).map(([k, [label]]) => ({ key: k, label, href: k === "today" ? "/dashboard" : `/dashboard?period=${k}` }))} />
      </section>

      {/* min-w-0 lets the columns shrink on phones instead of widening the page */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <section className="card p-[18px]">
            <h2 className="mb-4 text-ink text-heading font-semibold">Today&apos;s consultations</h2>
            {todays.length === 0 ? <p className="text-body text-ink-3">No consultations today.</p> : (
              <ul className="space-y-4">
                {todays.map((b) => (
                  <li key={b.id}>
                    <Link href={`/bookings/${b.id}`} className="flex items-center justify-between gap-3 text-body text-ink hover:text-brand">
                      <span>{format(b.consultationAt!, "HH:mm")} · {b.name} · {CONSULT_TYPE[b.consultationType]}{!b.assignedToId && <span className="ml-2 text-small text-danger">No Visa Consultant</span>}</span>
                      {b.consultationStatus === "SCHEDULED" ? <Badge t="amber" dot>Scheduled</Badge> : <ConsultBadge s={b.consultationStatus} />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {all && (
            <section className="card p-[18px]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-ink text-heading font-semibold">Staff workload</h2>
                <Link href="/calendar" className="text-small font-medium text-brand hover:underline">View schedules</Link>
              </div>
              <div className="mb-3 flex flex-wrap gap-6 text-small text-ink-3">
                <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-brand" />{counts.AVAILABLE} available</span>
                <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-[#f79009]" />{counts.FULL} fully booked</span>
                <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-slate-300" />{counts.UNAVAILABLE} unavailable</span>
              </div>
              <ul className="divide-y divide-slate-200 border-t border-slate-200">
                {workload.map(({ s, d }) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-4 py-4">
                    <Avatar name={s.name} size={30} className="bg-[#e8ecf4]" />
                    <div className="min-w-[150px] flex-1">
                      <p className="text-small font-medium text-ink">{s.name}</p>
                      <p className="flex items-center gap-1.5 text-small text-ink-3">
                        <span className={`size-2 rounded-full ${d.status === "AVAILABLE" ? "bg-success" : d.status === "FULL" ? "bg-[#f79009]" : "bg-slate-400"}`} />{d.label}
                      </p>
                    </div>
                    <span className="min-w-[150px] text-small text-ink-3">{s.appointments.length} booking{s.appointments.length === 1 ? "" : "s"} · {s.openItems} open item{s.openItems === 1 ? "" : "s"}</span>
                    <div className="flex w-[180px] items-center gap-2">
                      <div className="h-1.5 flex-1 rounded-full bg-[#eaecf0]"><div className={`h-1.5 rounded-full ${d.percent >= 100 ? "bg-[#f79009]" : "bg-success"}`} style={{ width: `${Math.min(100, d.percent)}%` }} /></div>
                      <span className="w-9 text-right text-small text-ink">{d.percent}%</span>
                    </div>
                    {d.status === "UNAVAILABLE" && s.appointments.length > 0 && (
                      <Link href={`/bookings/${s.appointments[0].bookingId}`} className="flex items-center gap-1 rounded-full border border-[#fda29b] bg-[#fef3f2] px-2 py-0.5 text-small font-medium text-danger"><Icon name="user-reassign" size={12} />Reassign</Link>
                    )}
                  </li>
                ))}
                {workload.length === 0 && <li className="py-4 text-body text-ink-3">No staff yet.</li>}
              </ul>
            </section>
          )}

          <section className="card p-[18px]">
            <h2 className="mb-5 text-ink text-heading font-semibold">Visa application status</h2>
            {groupsTotal === 0 ? <p className="text-body text-ink-3">No applications yet.</p> : (
              <>
                <div className="mb-5 flex h-2 gap-1">
                  {groups.filter((g) => g.n).map((g) => <span key={g.key} className="rounded-full" style={{ background: g.color, flexGrow: g.n }} title={`${g.label}: ${g.n}`} />)}
                </div>
                <ul className="space-y-2.5">
                  {[...groups].sort((a, b) => b.n - a.n).map((g) => (
                    <li key={g.key} className="flex items-center justify-between text-small text-ink-3">
                      <span className="flex items-center gap-3"><span className="size-2 rounded-full" style={{ background: g.color }} />{g.label}</span>
                      <span className="font-medium text-ink">{g.n}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          <section className="card">
            <h2 className="border-b border-slate-200 px-[18px] py-5 text-ink text-heading font-semibold">Pending Tasks</h2>
            {all && (
              <Task icon="user-plus" title="Unassigned bookings" count={unassigned} href="/bookings?tab=unassigned">
                {unassignedList.map((b) => {
                  const overdue = differenceInHours(now, b.createdAt) >= 4 || (b.consultationAt && differenceInHours(b.consultationAt, now) < 24);
                  return (
                    <TaskRow key={b.id} href={`/bookings/${b.id}`} main={`${bookingRef(b.ref)} · ${b.name}`}
                      side={overdue ? <Badge t="red" icon="alert">Overdue</Badge> : <span className="text-small text-ink-3">{b.consultationAt ? format(b.consultationAt, "EEE d MMM, h:mm a") : "No time set"}</span>} />
                  );
                })}
              </Task>
            )}
            <Task icon="clock" title="Follow-ups due" count={followDue.length} href="/bookings?tab=followup">
              {followDue.slice(0, 3).map((b) => {
                const d = followUpDue(b.followUpAt, now);
                return <TaskRow key={b.id} href={`/bookings/${b.id}`} main={`${b.name} · ${b.lostReason ?? "Follow up"}`} side={d && <Badge t={d.tone === "red" ? "red" : "amber"}>{d.label}</Badge>} />;
              })}
            </Task>
            <Task icon="file-check" title="Documents awaiting review" count={reviews} href="/applications">
              {docsToReview.map((d) => (
                <TaskRow key={d.id} href={`/applications/${d.application.id}?tab=documents`} main={`${d.name} · ${d.application.customer.fullName}`}
                  side={<span className="text-small whitespace-nowrap text-ink-3">Submitted {format(d.files[0]?.createdAt ?? d.updatedAt, "EEE d MMM")}</span>} />
              ))}
            </Task>
            <Task icon="folder" title="Applications requiring attention" count={attention.length} href="/applications">
              {attention.slice(0, 3).map((a) => (
                <TaskRow key={a.id} href={`/applications/${a.id}`} main={`${appRef(a.ref)} · ${a.why}`} sub={a.customer.fullName}
                  side={a.why === "On hold" ? <Badge t="amber">On hold</Badge> : a.why === "Delayed" ? <Badge t="red">Delayed</Badge> : <Badge t="red" icon="user-reassign">Reassign</Badge>} />
              ))}
            </Task>
          </section>

          <section className="card">
            <div className="flex items-center justify-between border-b border-slate-200 px-[18px] py-5">
              <h2 className="text-ink text-heading font-semibold">Recent activity</h2>
              {u.role === "ADMIN" && <Link href="/activity" className="text-small font-medium text-brand hover:underline">View all</Link>}
            </div>
            <ul className="space-y-5 px-[18px] py-5">
              {activity.map((a) => {
                const d = detail(a);
                return (
                  <li key={a.id} className="flex gap-3">
                    <Avatar name={a.actorName ?? "System"} size={30} className="bg-[#e8ecf4]" />
                    <p className="flex-1 text-small text-ink"><b className="font-semibold">{a.actorName ?? "System"}</b> {verb(a)}{d && ` · ${d}`}</p>
                    <span className="text-small whitespace-nowrap text-ink-3">{ago(a.createdAt)}</span>
                  </li>
                );
              })}
              {activity.length === 0 && <li className="text-body text-ink-3">Nothing yet.</li>}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

function Task({ icon, title, count, href, children }: { icon: string; title: string; count: number; href: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-slate-200 px-[18px] py-4 last:border-0">
      <div className="mb-1 flex items-center justify-between border-b border-slate-100 pb-3">
        <span className="flex items-center gap-3 text-body font-medium text-ink"><Icon name={icon} className="text-ink" />{title}</span>
        <span className="flex size-5 items-center justify-center rounded-full bg-[#f2f4f7] text-small font-semibold text-ink">{count}</span>
      </div>
      <ul className="divide-y divide-slate-100">{children}</ul>
      {count === 0 ? <p className="pt-3 text-small text-ink-3">All clear.</p> : <Link href={href} className="mt-3 inline-block text-small font-medium text-brand hover:underline">View all</Link>}
    </div>
  );
}

function TaskRow({ href, main, sub, side }: { href: string; main: string; sub?: string; side: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 py-3 hover:text-brand">
        <span className="min-w-0"><span className="block text-small text-ink">{main}</span>{sub && <span className="block text-small text-ink-3">{sub}</span>}</span>
        <span className="shrink-0">{side}</span>
      </Link>
    </li>
  );
}
