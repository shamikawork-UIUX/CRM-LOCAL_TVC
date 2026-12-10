import Link from "next/link";
import { Suspense } from "react";
import type { Prisma } from "@prisma/client";
import { addDays, differenceInHours, endOfDay, format, startOfDay, subDays } from "date-fns";
import { db } from "@/lib/db";
import { can, requirePermission, seesAll, type Staff } from "@/lib/permissions";
import { followUpDue } from "@/lib/follow-up";
import { appRef, bookingRef } from "@/lib/refs";
import { CONSULT_TYPE, STATUS_GROUPS, statusGroup } from "@/lib/labels";
import { FINISHED_STAGES } from "@/lib/rules";
import { dayStatus } from "@/lib/availability";
import { loadStaffDays } from "@/lib/staff";
import { detail, verb } from "@/lib/activity-text";
import { Avatar, Badge, ConsultBadge, Icon, Segmented, ago } from "@/components/ui";
import { MetricsSkeleton, ScheduleSkeleton, SideSkeleton, TilesSkeleton } from "./skeletons";

// Colour rule for the whole page: red = overdue or blocked, amber = waiting on us, green = all clear,
// blue = the action to take. Grey is information only.

const PERIODS = { today: ["Today", 1], "7d": ["7 days", 7], "30d": ["30 days", 30] } as const;
type Period = keyof typeof PERIODS;
type Ctx = { u: Staff; all: boolean; now: Date };

const bScope = (c: Ctx): Prisma.BookingWhereInput => ({ organizationId: c.u.organizationId, ...(c.all ? {} : { assignedToId: c.u.id }) });
const aScope = (c: Ctx): Prisma.ApplicationWhereInput => ({ organizationId: c.u.organizationId, ...(c.all ? {} : { assignedToId: c.u.id }) });
const live = { consultationStatus: { not: "CANCELLED" as const } };

/** The page frame renders at once; every section loads its own data and streams in. */
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const u = await requirePermission("dashboard.view");
  const sp = await searchParams;
  const period = (sp.period && sp.period in PERIODS ? sp.period : "today") as Period;
  const now = new Date();
  const c: Ctx = { u, all: seesAll(u), now };
  const hour = now.getHours();

  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-small font-medium text-ink-3">{format(now, "EEEE, d MMMM yyyy")}</p>
          <h1 className="mt-1 text-display font-semibold text-ink">Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, {u.name.split(" ")[0]}</h1>
          <p className="mt-1 text-body-lg text-ink-3">{c.all ? "Start with the cards that are red, then work left to right." : "Your consultations, follow-ups and documents to review."}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/calendar?view=day" className="btn-secondary"><Icon name="calendar" />Open calendar</Link>
          {can(u, "bookings.edit") && <Link href="/bookings?new=1" className="btn-primary"><Icon name="plus" />New booking</Link>}
        </div>
      </header>

      <SectionTitle>Needs your attention</SectionTitle>
      <Suspense fallback={<TilesSkeleton n={c.all ? 4 : 3} />}><NeedsAttention c={c} /></Suspense>

      <div className="mt-8 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_460px]">
        <Suspense fallback={<ScheduleSkeleton />}><TodaySchedule c={c} /></Suspense>
        <Suspense fallback={<SideSkeleton />}>{c.all ? <TeamToday c={c} /> : <Pipeline c={c} />}</Suspense>
      </div>

      <div className="mt-8 mb-3 flex flex-wrap items-center justify-between gap-3">
        <SectionTitle className="mb-0">Overview</SectionTitle>
        <Segmented size="sm" active={period} items={Object.entries(PERIODS).map(([k, [label]]) => ({ key: k, label, href: k === "today" ? "/dashboard" : `/dashboard?period=${k}` }))} />
      </div>
      <Suspense key={period} fallback={<MetricsSkeleton />}><Metrics c={c} period={period} /></Suspense>

      <div className={`mt-4 grid grid-cols-1 gap-4 ${c.all ? "xl:grid-cols-2" : ""}`}>
        {c.all && <Suspense fallback={<SideSkeleton />}><Pipeline c={c} /></Suspense>}
        <Suspense fallback={<SideSkeleton rows={5} />}><RecentActivity c={c} /></Suspense>
      </div>
    </>
  );
}

const SectionTitle = ({ children, className = "mb-3" }: { children: React.ReactNode; className?: string }) => (
  <h2 className={`text-overline text-ink-3 ${className}`}>{children}</h2>
);

// ---------- Needs your attention ----------

async function NeedsAttention({ c }: { c: Ctx }) {
  const { now } = c;
  const unassignedWhere: Prisma.BookingWhereInput = { organizationId: c.u.organizationId, assignedToId: null, status: { not: "CONVERTED" }, ...live };
  const docsWhere: Prisma.ApplicationDocumentWhereInput = { status: "UPLOADED", application: aScope(c) };
  const [unassigned, unassignedN, follow, docs, docsN, attention] = await Promise.all([
    c.all ? db.booking.findMany({ where: unassignedWhere, select: { id: true, ref: true, name: true, createdAt: true, consultationAt: true }, orderBy: [{ consultationAt: { sort: "asc", nulls: "last" } }], take: 50 }) : [],
    c.all ? db.booking.count({ where: unassignedWhere }) : 0,
    db.booking.findMany({ where: { ...bScope(c), status: "FOLLOW_UP", followUpAt: { lte: endOfDay(now) } }, select: { id: true, name: true, lostReason: true, followUpAt: true }, orderBy: { followUpAt: "asc" } }),
    db.applicationDocument.findMany({
      where: docsWhere, orderBy: { updatedAt: "asc" }, take: 2,
      select: { id: true, name: true, updatedAt: true, application: { select: { id: true, customer: { select: { fullName: true } } } }, files: { orderBy: { version: "desc" }, take: 1, select: { createdAt: true } } },
    }),
    db.applicationDocument.count({ where: docsWhere }),
    db.application.findMany({
      where: { ...aScope(c), stage: { notIn: FINISHED_STAGES }, OR: [{ onHold: true }, { isDelayed: true }, { assignedTo: { is: { active: false } } }] },
      select: { id: true, ref: true, onHold: true, isDelayed: true, customer: { select: { fullName: true } }, assignedTo: { select: { active: true } } },
      orderBy: { updatedAt: "asc" }, take: 50,
    }),
  ]);

  const late = (b: (typeof unassigned)[number]) => differenceInHours(now, b.createdAt) >= 4 || (!!b.consultationAt && differenceInHours(b.consultationAt, now) < 24);
  const lateN = unassigned.filter(late).length;
  const followTone = follow.map((b) => followUpDue(b.followUpAt, now));
  const followLate = followTone.filter((d) => d?.tone === "red").length;
  const why = (a: (typeof attention)[number]) => (a.assignedTo && !a.assignedTo.active ? "Staff inactive" : a.isDelayed ? "Delayed" : "On hold");
  const blocked = attention.filter((a) => why(a) !== "On hold").length;
  const waitingSince = docs[0] ? docs[0].files[0]?.createdAt ?? docs[0].updatedAt : null;

  return (
    <div className={`grid gap-4 md:grid-cols-2 ${c.all ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
      {c.all && (
        <Tile icon="user-plus" label="Unassigned bookings" count={unassignedN} tone={lateN ? "red" : unassignedN ? "amber" : "green"}
          status={lateN ? `${lateN} overdue for assignment` : unassignedN ? "Waiting for a Visa Consultant" : "Every booking has a consultant"}
          action="Assign consultants" href="/bookings?tab=unassigned">
          {unassigned.slice(0, 2).map((b) => (
            <Row key={b.id} href={`/bookings/${b.id}`} main={`${bookingRef(b.ref)} · ${b.name}`}
              side={late(b) ? <Badge t="red">Overdue</Badge> : <span className="text-small text-ink-3">{b.consultationAt ? format(b.consultationAt, "d MMM, HH:mm") : "No time"}</span>} />
          ))}
        </Tile>
      )}
      <Tile icon="phone" label="Follow-ups due" count={follow.length} tone={followLate ? "red" : follow.length ? "amber" : "green"}
        status={followLate ? `${followLate} overdue` : follow.length ? "Due today" : "No calls due today"}
        action="Call customers back" href="/bookings?tab=followup">
        {follow.slice(0, 2).map((b, i) => (
          <Row key={b.id} href={`/bookings/${b.id}`} main={b.name} sub={b.lostReason ?? "Follow up"}
            side={followTone[i] && <Badge t={followTone[i]!.tone === "red" ? "red" : "amber"}>{followTone[i]!.label}</Badge>} />
        ))}
      </Tile>
      <Tile icon="file-check" label="Documents to review" count={docsN} tone={docsN ? "amber" : "green"}
        status={waitingSince ? `Oldest waiting ${ago(waitingSince).replace(" ago", "")}` : "Nothing uploaded to check"}
        action="Review documents" href={docs[0] ? `/applications/${docs[0].application.id}?tab=documents` : "/applications"}>
        {docs.map((d) => <Row key={d.id} href={`/applications/${d.application.id}?tab=documents`} main={d.name} sub={d.application.customer.fullName} />)}
      </Tile>
      <Tile icon="folder" label="Applications at risk" count={attention.length} tone={blocked ? "red" : attention.length ? "amber" : "green"}
        status={blocked ? `${blocked} delayed or without active staff` : attention.length ? "On hold" : "All applications on track"}
        action="Resolve issues" href="/applications">
        {attention.slice(0, 2).map((a) => (
          <Row key={a.id} href={`/applications/${a.id}`} main={`${appRef(a.ref)} · ${a.customer.fullName}`}
            side={<Badge t={why(a) === "On hold" ? "amber" : "red"}>{why(a)}</Badge>} />
        ))}
      </Tile>
    </div>
  );
}

const TILE = {
  red: { bar: "border-t-danger", icon: "bg-[#fef3f2] text-danger", text: "text-[#b42318]" },
  amber: { bar: "border-t-[#f79009]", icon: "bg-[#fffaeb] text-[#b54708]", text: "text-[#b54708]" },
  green: { bar: "border-t-success", icon: "bg-[#ecfdf3] text-success", text: "text-success" },
} as const;

function Tile({ icon, label, count, tone, status, action, href, children }: {
  icon: string; label: string; count: number; tone: keyof typeof TILE; status: string; action: string; href: string; children?: React.ReactNode;
}) {
  const t = TILE[tone];
  return (
    <section aria-label={label} className={`card flex flex-col border-t-4 p-4 ${t.bar}`}>
      <div className="flex items-center gap-3">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${t.icon}`}><Icon name={icon} size={18} /></span>
        <h3 className="text-body font-medium text-ink-2">{label}</h3>
      </div>
      <p className="mt-3 text-number text-ink">{count}</p>
      <p className={`flex items-center gap-1.5 text-small font-medium ${t.text}`}>
        {tone === "green" ? <Icon name="check" size={14} /> : tone === "red" ? <Icon name="alert" size={14} /> : null}{status}
      </p>
      {count > 0 && <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">{children}</ul>}
      {count > 0 && <div className="mt-auto pt-4"><Link href={href} className="btn-primary btn-sm w-full">{action}<Icon name="arrow-right" /></Link></div>}
    </section>
  );
}

function Row({ href, main, sub, side }: { href: string; main: string; sub?: string; side?: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 py-2 hover:text-brand">
        <span className="min-w-0"><span className="block truncate text-small font-medium text-ink">{main}</span>{sub && <span className="block truncate text-small text-ink-3">{sub}</span>}</span>
        {side && <span className="shrink-0">{side}</span>}
      </Link>
    </li>
  );
}

// ---------- Today ----------

async function TodaySchedule({ c }: { c: Ctx }) {
  const { now } = c;
  const todays = await db.booking.findMany({
    where: { ...bScope(c), consultationAt: { gte: startOfDay(now), lt: endOfDay(now) } },
    select: { id: true, name: true, consultationAt: true, consultationType: true, consultationStatus: true, assignedTo: { select: { name: true } } },
    orderBy: { consultationAt: "asc" }, take: 12,
  });
  const next = todays.find((b) => b.consultationStatus === "SCHEDULED" && b.consultationAt! >= now);
  const left = todays.filter((b) => b.consultationStatus === "SCHEDULED" && b.consultationAt! >= now).length;

  return (
    <section className="card p-5">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-heading font-semibold text-ink">{c.all ? "Today's consultations" : "Your consultations today"}</h2>
        <span className="text-small text-ink-3">{todays.length === 0 ? "" : left ? `${left} still to come` : "All done for today"}</span>
      </div>
      {todays.length === 0 ? (
        <Empty icon="calendar" text="No consultations booked for today." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {todays.map((b) => {
            const past = b.consultationStatus !== "SCHEDULED" || b.consultationAt! < now;
            const isNext = b.id === next?.id;
            return (
              <li key={b.id}>
                <Link href={`/bookings/${b.id}`} className={`-mx-2 flex items-center gap-4 rounded-lg px-2 py-3 hover:bg-slate-50 ${isNext ? "bg-brand-soft/60" : ""}`}>
                  <span className={`w-14 shrink-0 text-center text-heading font-semibold tabular-nums ${past ? "text-ink-3" : "text-ink"}`}>{format(b.consultationAt!, "HH:mm")}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-body font-medium ${past ? "text-ink-2" : "text-ink"}`}>{b.name}</span>
                    <span className="block truncate text-small text-ink-3">
                      {CONSULT_TYPE[b.consultationType]} · {b.assignedTo ? b.assignedTo.name : <span className="font-medium text-[#b42318]">No consultant assigned</span>}
                    </span>
                  </span>
                  {isNext ? <Badge t="blue">Up next</Badge> : <ConsultBadge s={b.consultationStatus} />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

async function TeamToday({ c }: { c: Ctx }) {
  const day = startOfDay(c.now);
  const staff = await loadStaffDays(c.u.organizationId, day, addDays(day, 1), { includeInactive: true, salesOnly: true });
  const rows = staff.map((s) => ({ s, d: dayStatus(s, c.now) }));
  const n = { AVAILABLE: 0, FULL: 0, UNAVAILABLE: 0 };
  for (const r of rows) n[r.d.status]++;
  const dot = { AVAILABLE: "bg-success", FULL: "bg-[#f79009]", UNAVAILABLE: "bg-slate-400" } as const;

  return (
    <section className="card p-5">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-heading font-semibold text-ink">Team today</h2>
        <Link href="/calendar" className="link text-small">Schedules</Link>
      </div>
      <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-3">
        <span className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${dot.AVAILABLE}`} />{n.AVAILABLE} available</span>
        <span className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${dot.FULL}`} />{n.FULL} fully booked</span>
        <span className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${dot.UNAVAILABLE}`} />{n.UNAVAILABLE} away</span>
      </p>
      {rows.length === 0 ? <Empty icon="staff" text="No Visa Consultants yet." /> : (
        <ul className="divide-y divide-slate-100">
          {rows.map(({ s, d }) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <Avatar name={s.name} size={32} className="bg-[#e8ecf4]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-small font-medium text-ink">{s.name}</p>
                <p className="flex items-center gap-1.5 text-small text-ink-3"><span className={`size-2 shrink-0 rounded-full ${dot[d.status]}`} /><span className="truncate">{d.label} · {s.appointments.length} booking{s.appointments.length === 1 ? "" : "s"}</span></p>
              </div>
              {d.status === "UNAVAILABLE" && s.appointments.length > 0 ? (
                <Link href={`/bookings/${s.appointments[0].bookingId}`} className="btn-danger btn-sm"><Icon name="user-reassign" size={14} />Reassign</Link>
              ) : (
                <div className="flex w-24 items-center gap-2" title={`${d.percent}% of working hours booked`}>
                  <div className="h-1.5 flex-1 rounded-full bg-[#eaecf0]"><div className={`h-1.5 rounded-full ${d.percent >= 100 ? "bg-[#f79009]" : "bg-success"}`} style={{ width: `${Math.min(100, d.percent)}%` }} /></div>
                  <span className="w-9 text-right text-small text-ink tabular-nums">{d.percent}%</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------- Overview ----------

async function Metrics({ c, period }: { c: Ctx; period: Period }) {
  const days = PERIODS[period][1];
  const from = startOfDay(subDays(c.now, days - 1));
  const prevFrom = subDays(from, days);
  const created = (gte: Date, lt: Date) => ({ createdAt: { gte, lt } });
  const openApp: Prisma.ApplicationWhereInput = { ...aScope(c), stage: { notIn: FINISHED_STAGES } };
  const [total, totalPrev, confirmed, confirmedPrev, open, openPrev] = await Promise.all([
    db.booking.count({ where: { ...bScope(c), ...created(from, endOfDay(c.now)) } }),
    db.booking.count({ where: { ...bScope(c), ...created(prevFrom, from) } }),
    db.booking.count({ where: { ...bScope(c), ...live, ...created(from, endOfDay(c.now)) } }),
    db.booking.count({ where: { ...bScope(c), ...live, ...created(prevFrom, from) } }),
    db.application.count({ where: openApp }),
    db.application.count({ where: { ...openApp, createdAt: { lt: from } } }),
  ]);
  const vs = period === "today" ? "yesterday" : `previous ${days} days`;
  const cards = [
    { label: c.all ? "New bookings" : "Your new bookings", n: total, prev: totalPrev, good: true },
    { label: "Confirmed bookings", n: confirmed, prev: confirmedPrev, good: true },
    { label: c.all ? "Open applications" : "Your open applications", n: open, prev: openPrev, good: false },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {cards.map((m) => {
        const diff = m.n - m.prev;
        // more bookings is good news (green); open applications is workload, so its change stays neutral
        const cls = diff === 0 || !m.good ? "text-ink-3" : diff > 0 ? "text-success" : "text-[#b42318]";
        return (
          <div key={m.label} className="card p-5">
            <p className="text-body font-medium text-ink-2">{m.label}</p>
            <p className="mt-2 text-number text-ink tabular-nums">{m.n}</p>
            <p className={`mt-1 text-small ${cls}`}>{diff === 0 ? `Same as ${vs}` : `${diff > 0 ? "↑" : "↓"} ${Math.abs(diff)} vs ${vs}`}</p>
          </div>
        );
      })}
    </div>
  );
}

async function Pipeline({ c }: { c: Ctx }) {
  const apps = await db.application.findMany({ where: aScope(c), select: { stage: true, outcome: true, onHold: true } });
  const groups = STATUS_GROUPS.map((g) => ({ ...g, n: apps.filter((a) => statusGroup(a) === g.key).length }));
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="text-heading font-semibold text-ink">{c.all ? "Applications by status" : "Your applications"}</h2>
        <Link href="/applications" className="link text-small">All applications</Link>
      </div>
      {apps.length === 0 ? <Empty icon="applications" text="No applications yet." /> : (
        <>
          <div className="mb-4 flex h-2.5 gap-1" role="img" aria-label={groups.filter((g) => g.n).map((g) => `${g.label} ${g.n}`).join(", ")}>
            {groups.filter((g) => g.n).map((g) => <span key={g.key} className="rounded-full" style={{ background: g.color, flexGrow: g.n }} />)}
          </div>
          <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {groups.map((g) => (
              <li key={g.key} className={`flex items-center justify-between text-small ${g.n ? "text-ink-2" : "text-ink-3"}`}>
                <span className="flex items-center gap-2.5"><span className="size-2.5 rounded-full" style={{ background: g.color }} />{g.label}</span>
                <span className={`tabular-nums ${g.n ? "font-semibold text-ink" : ""}`}>{g.n}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

async function RecentActivity({ c }: { c: Ctx }) {
  const activity = await db.activity.findMany({
    where: { organizationId: c.u.organizationId, action: { not: "doc_viewed" }, ...(c.all ? {} : { actorId: c.u.id }) },
    orderBy: { createdAt: "desc" }, take: 6,
  });
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="text-heading font-semibold text-ink">Recent activity</h2>
        {c.u.role === "ADMIN" && <Link href="/activity" className="link text-small">View all</Link>}
      </div>
      {activity.length === 0 ? <Empty icon="activity" text="Nothing has happened yet." /> : (
        <ul className="space-y-4">
          {activity.map((a) => {
            const d = detail(a);
            return (
              <li key={a.id} className="flex gap-3">
                <Avatar name={a.actorName ?? "System"} size={30} className="bg-[#e8ecf4]" />
                <p className="min-w-0 flex-1 text-small text-ink"><b className="font-semibold">{a.actorName ?? "System"}</b> {verb(a)}{d && <span className="text-ink-3"> · {d}</span>}</p>
                <span className="text-small whitespace-nowrap text-ink-3">{ago(a.createdAt)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const Empty = ({ icon, text }: { icon: string; text: string }) => (
  <p className="flex items-center gap-3 rounded-lg bg-slate-50 px-4 py-5 text-body text-ink-3"><Icon name={icon} size={18} />{text}</p>
);
