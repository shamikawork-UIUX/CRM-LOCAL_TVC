import Link from "next/link";
import {
  addDays, addMinutes, addMonths, differenceInHours, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, parseISO, startOfDay, startOfMonth, startOfWeek,
} from "date-fns";
import { db } from "@/lib/db";
import { requirePermission, seesAll } from "@/lib/permissions";
import { bookingRef } from "@/lib/refs";
import { NEEDS_SP, OFF_COLOR, STAFF_COLORS, UNAVAILABLE_TYPE } from "@/lib/labels";
import { Icon, PageHeader } from "@/components/ui";
import { Popover } from "@/components/client";
import { UnavailableDialog } from "./unavailable-dialog";
import { removeUnavailable } from "./actions";

type View = "day" | "week" | "month";
type Ev = { id: string; start: Date; end: Date; title: string; sub?: string; href?: string; color: { solid: string; soft: string; text: string }; video?: boolean; offId?: string };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string; assign?: string; staff?: string }> }) {
  const u = await requirePermission("bookings.view");
  const sp = await searchParams;
  const view: View = sp.view === "day" || sp.view === "month" ? sp.view : "week";
  const day = sp.date ? startOfDay(parseISO(sp.date)) : startOfDay(new Date());
  const assign = sp.assign === "assigned" || sp.assign === "unassigned" ? sp.assign : "all";
  const all = seesAll(u);
  const staffFilter = all ? sp.staff ?? "all" : u.id;

  const from = view === "day" ? day : view === "week" ? startOfWeek(day, { weekStartsOn: 1 }) : startOfWeek(startOfMonth(day), { weekStartsOn: 1 });
  const to = view === "day" ? addDays(day, 1) : view === "week" ? addDays(from, 7) : addDays(endOfWeek(endOfMonth(day), { weekStartsOn: 1 }), 1);

  const [staff, bookings, off, unassigned] = await Promise.all([
    db.user.findMany({ where: { organizationId: u.organizationId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, workStart: true, workEnd: true } }),
    db.booking.findMany({
      where: {
        organizationId: u.organizationId,
        consultationAt: { gte: from, lt: to },
        consultationStatus: { not: "CANCELLED" },
        ...(staffFilter !== "all" ? { assignedToId: staffFilter } : assign === "assigned" ? { assignedToId: { not: null } } : assign === "unassigned" ? { assignedToId: null } : {}),
        ...(!all ? { assignedToId: u.id } : {}),
      },
      orderBy: { consultationAt: "asc" },
    }),
    db.unavailablePeriod.findMany({
      where: { organizationId: u.organizationId, startsAt: { lt: to }, endsAt: { gt: from }, ...(staffFilter !== "all" ? { userId: staffFilter } : {}) },
      include: { user: { select: { name: true } } },
    }),
    all ? db.booking.findMany({ where: { organizationId: u.organizationId, assignedToId: null, consultationStatus: "SCHEDULED", status: { not: "CONVERTED" } }, orderBy: [{ consultationAt: { sort: "asc", nulls: "last" } }] }) : Promise.resolve([]),
  ]);

  const colorOf = new Map(staff.map((s, i) => [s.id, STAFF_COLORS[i % STAFF_COLORS.length]]));
  const events: Ev[] = [
    ...bookings.map((b) => ({
      id: b.id, start: b.consultationAt!, end: addMinutes(b.consultationAt!, b.durationMin), title: b.name,
      sub: b.assignedToId ? undefined : "Needs to assign", href: `/bookings/${b.id}`, video: b.consultationType === "VIDEO",
      color: b.assignedToId ? colorOf.get(b.assignedToId) ?? OFF_COLOR : NEEDS_SP,
    })),
    ...(assign === "unassigned" ? [] : off.map((p) => ({
      id: p.id, offId: p.id, start: p.startsAt, end: p.endsAt, title: `${p.user.name} · ${UNAVAILABLE_TYPE[p.type]}`, sub: p.reason ?? undefined, color: OFF_COLOR,
    }))),
  ];
  const overdue = unassigned.filter((b) => differenceInHours(new Date(), b.createdAt) >= 4).length;

  const q = (p: Record<string, string | null>) => {
    const s = new URLSearchParams();
    const next = { view, date: format(day, "yyyy-MM-dd"), assign: assign === "all" ? null : assign, staff: staffFilter === "all" || !all ? null : staffFilter, ...p };
    for (const [k, v] of Object.entries(next)) if (v) s.set(k, v);
    return `/calendar?${s}`;
  };
  const step = (n: number) => format(view === "day" ? addDays(day, n) : view === "week" ? addDays(day, 7 * n) : addMonths(day, n), "yyyy-MM-dd");
  const title = view === "day" ? format(day, "EEEE d MMMM yyyy") : view === "week" ? `${format(from, "d")} – ${format(addDays(from, 5), "d MMMM yyyy")}` : format(day, "MMMM yyyy");
  const filters = (assign !== "all" ? 1 : 0) + (all && staffFilter !== "all" ? 1 : 0);

  // hour rows covering everyone's working day plus any events outside it
  const earliest = Math.min(8, ...staff.map((s) => +s.workStart.slice(0, 2)), ...events.filter((e) => !e.offId).map((e) => e.start.getHours()));
  const latest = Math.max(18, ...events.filter((e) => !e.offId).map((e) => e.end.getHours() + 1), ...staff.map((s) => Math.ceil(+s.workEnd.slice(0, 2) + +s.workEnd.slice(3) / 60)));
  const hours = Array.from({ length: Math.min(24, latest) - Math.max(0, earliest) }, (_, i) => Math.max(0, earliest) + i);
  const weekDays = eachDayOfInterval({ start: from, end: addDays(from, events.some((e) => !e.offId && e.start.getDay() === 0 && e.start >= from && e.start < to) ? 6 : 5) });
  const cols = view === "day" ? [day] : weekDays;
  const now = new Date();

  const inCell = (d: Date, h: number) => {
    const s = new Date(d); s.setHours(h, 0, 0, 0);
    const e = addMinutes(s, 60);
    return events.filter((ev) => (ev.offId ? ev.start < e && ev.end > s : ev.start >= s && ev.start < e));
  };

  return (
    <>
      <PageHeader title="Calendar & availability" sub="Manage consultations, staff schedules and availability.">
        <UnavailableDialog staff={u.role === "ADMIN" ? staff.map((s) => ({ id: s.id, name: s.name })) : null} self={u.id} today={format(new Date(), "yyyy-MM-dd")} />
      </PageHeader>

      {all && unassigned.length > 0 && (
        <details className="group card mb-6 px-4 py-3">
          <summary className="flex cursor-pointer list-none items-center gap-3 text-body">
            <span className="size-2 rounded-full bg-danger" />
            <b className="font-semibold text-ink">Unassigned bookings</b>
            <span className="flex size-5 items-center justify-center rounded-full bg-[#d92d20] text-small font-semibold text-white">{unassigned.length}</span>
            {overdue > 0 && <span className="text-small text-ink-3"><span className="text-danger">{overdue} overdue</span> · confirmed more than 4 h ago</span>}
            <Icon name="chevron-down" className="ml-auto text-ink-3 transition group-open:rotate-180" />
          </summary>
          <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
            {unassigned.map((b) => (
              <li key={b.id}>
                <Link href={`/bookings/${b.id}`} className="flex items-center justify-between gap-3 py-2.5 text-body hover:text-brand">
                  <span>{bookingRef(b.ref)} · {b.name}</span>
                  <span className="text-small text-ink-3">{b.consultationAt ? format(b.consultationAt, "EEE d MMM, HH:mm") : "No time set"} · <span className="text-brand">Assign</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex rounded-md border border-slate-200 bg-white">
            <Link href={q({ date: step(-1) })} aria-label="Previous" className="flex size-[34px] items-center justify-center border-r border-slate-200 hover:bg-slate-50"><Icon name="chevron-left" /></Link>
            <Link href={q({ date: step(1) })} aria-label="Next" className="flex size-[34px] items-center justify-center hover:bg-slate-50"><Icon name="chevron-right" /></Link>
          </div>
          <Link href={q({ date: null })} className={`rounded-md px-3 py-1.5 text-body font-medium ${isToday(day) ? "bg-brand text-white" : "border border-slate-200 bg-white text-ink-3 hover:text-ink"}`}>Today</Link>
          <span className="text-heading font-semibold text-ink">{title}</span>
        </div>
        <div className="flex items-center gap-4">
          <Popover width={300} triggerClass="flex items-center gap-2 rounded-md bg-white px-3 py-2 text-body font-medium text-ink shadow-card hover:bg-slate-50" trigger={
            <><Icon name="filter" />Filters{filters > 0 && <span className="flex size-4 items-center justify-center rounded-full bg-ink text-small text-white">{filters}</span>}</>
          }>
            <div className="space-y-3 p-3">
              <div>
                <p className="mb-2 text-body text-ink-3">Assignment</p>
                <div className="flex rounded-lg bg-[#f2f4f7] p-1">
                  {(["all", "assigned", "unassigned"] as const).map((a) => (
                    <Link key={a} href={q({ assign: a === "all" ? null : a })} className={`flex-1 rounded-md py-1.5 text-center text-body capitalize ${assign === a ? "bg-white font-medium text-ink shadow-card" : "text-ink-2"}`}>{a}</Link>
                  ))}
                </div>
              </div>
              {all && (
                <div>
                  <p className="mb-2 text-body text-ink-3">Staff</p>
                  <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                    <Link href={q({ staff: null })} className={`rounded-md px-2 py-1.5 text-body ${staffFilter === "all" ? "bg-[#edf6ff] font-medium text-brand" : "hover:bg-slate-50"}`}>Everyone</Link>
                    {staff.map((s) => (
                      <Link key={s.id} href={q({ staff: s.id })} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-body ${staffFilter === s.id ? "bg-[#edf6ff] font-medium text-brand" : "hover:bg-slate-50"}`}>
                        <span className="size-2.5 rounded-sm" style={{ background: colorOf.get(s.id)!.solid }} />{s.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Popover>
          <Link href={`/calendar?view=${view}`} className="text-body font-medium text-ink hover:text-brand">Reset</Link>
          <div className="flex rounded-md border border-slate-200 bg-[#f2f4f7] p-1">
            {(["day", "week", "month"] as const).map((v) => (
              <Link key={v} href={q({ view: v })} className={`rounded px-6 py-1 text-body capitalize ${view === v ? "bg-white font-medium text-ink" : "text-ink-2"}`}>{v}</Link>
            ))}
          </div>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2 rounded-md bg-white px-4 py-3 text-body font-medium text-ink-2">
        {staff.filter((s) => !all || staffFilter === "all" || s.id === staffFilter).filter((s) => all || s.id === u.id).map((s) => (
          <span key={s.id} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: colorOf.get(s.id)!.solid }} />{s.name.split(" ")[0]}</span>
        ))}
        {all && <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: NEEDS_SP.solid }} />Needs a Visa Consultant</span>}
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: OFF_COLOR.solid }} />Unavailable or on leave</span>
      </div>

      {view !== "month" ? (
        <div className="card overflow-x-auto p-3">
          <div className="grid min-w-[760px] gap-2" style={{ gridTemplateColumns: `52px repeat(${cols.length}, minmax(0, 1fr))` }}>
            <div className="self-center text-small text-ink-3">Time</div>
            {cols.map((d) => (
              <Link key={d.toISOString()} href={q({ view: "day", date: format(d, "yyyy-MM-dd") })}
                className={`rounded-lg px-3 py-2 text-body font-medium ${isToday(d) ? "bg-brand text-white" : "bg-[#f2f4f7] text-ink-2"}`}>
                <b className="mr-2 font-semibold">{format(d, "d")}</b>{format(d, "EEEE")}
              </Link>
            ))}
            {hours.map((h) => (
              <Row key={h} h={h} first={h === hours[0]} cols={cols} inCell={inCell} now={now} compact={view === "week"} dayHref={(d) => q({ view: "day", date: format(d, "yyyy-MM-dd") })} />
            ))}
          </div>
        </div>
      ) : (
        <div className="card overflow-x-auto p-3">
          <div className="grid min-w-[760px] grid-cols-7 gap-2">
            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d) => (
              <div key={d} className={`rounded-md px-2 py-1.5 text-body font-medium ${d === "Sunday" ? "bg-[#ffeff0] text-danger" : "bg-[#f2f4f7] text-ink-2"}`}>{d}</div>
            ))}
            {eachDayOfInterval({ start: from, end: addDays(to, -1) }).map((d) => {
              const evs = events.filter((e) => (e.offId ? e.start < addDays(d, 1) && e.end > d : isSameDay(e.start, d)));
              const sunday = d.getDay() === 0;
              return (
                <div key={d.toISOString()} className={`min-h-[104px] rounded-lg border p-2 ${!isSameMonth(d, day) ? "border-transparent bg-[#f2f4f7]" : sunday ? "border-[#fecdca] bg-[#fff5f5]" : "border-slate-200"}`}>
                  <Link href={q({ view: "day", date: format(d, "yyyy-MM-dd") })} className={`mb-1.5 inline-flex size-6 items-center justify-center rounded-full text-small font-semibold ${isToday(d) ? "bg-brand text-white" : sunday ? "text-danger" : isSameMonth(d, day) ? "text-ink" : "text-ink-3"}`}>{format(d, "dd")}</Link>
                  <div className="space-y-1">
                    {evs.slice(0, 2).map((e) => <Chip key={e.id + d.toISOString()} e={e} pill />)}
                    {evs.length > 2 && <Link href={q({ view: "day", date: format(d, "yyyy-MM-dd") })} className="block px-1 text-small text-ink-3 hover:text-brand">+{evs.length - 2} more</Link>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

function Row({ h, first, cols, inCell, now, compact, dayHref }: { h: number; first: boolean; cols: Date[]; inCell: (d: Date, h: number) => Ev[]; now: Date; compact: boolean; dayHref: (d: Date) => string }) {
  return (
    <>
      <div className="relative pt-3 text-small text-ink-3">
        {String(h).padStart(2, "0")}:00
        {cols.some((d) => isSameDay(d, now)) && now.getHours() === h && <span className="absolute top-[-2px] left-0 rounded bg-danger px-1 text-small font-medium text-white">{format(now, "HH:mm")}</span>}
      </div>
      {cols.map((d) => {
        const evs = inCell(d, h);
        const isNow = isSameDay(d, now) && now.getHours() === h;
        return (
          <div key={d.toISOString()} className={`relative flex min-h-[62px] gap-1 rounded-lg border p-1.5 ${evs.length && evs.every((e) => e.offId) ? "border-transparent bg-[#ececec]" : "border-slate-200"}`}>
            {isNow && (
              <span className="pointer-events-none absolute right-1 left-0 z-10 border-t border-danger" style={{ top: `${(now.getMinutes() / 60) * 100}%` }}>
                <span className="absolute -top-1 -left-1 size-2 rounded-full bg-danger" />
              </span>
            )}
            {(() => {
              const shown = evs.filter((e) => !e.offId || first || e.start.getHours() === h && isSameDay(e.start, d));
              // Week view: at most two chips per hour so times stay readable; the rest go to the day view.
              const max = compact ? 2 : shown.length;
              return <>
                {shown.slice(0, max).map((e) => <Chip key={e.id} e={e} />)}
                {shown.length > max && <Link href={dayHref(d)} className="flex shrink-0 items-center rounded-md px-1.5 text-small font-medium text-brand hover:underline">+{shown.length - max} more</Link>}
              </>;
            })()}
          </div>
        );
      })}
    </>
  );
}

function Chip({ e, pill, compact }: { e: Ev; pill?: boolean; compact?: boolean }) {
  const style = { background: e.color.soft, color: e.color.text, borderColor: e.color.solid };
  const label = e.offId ? (e.end.getTime() - e.start.getTime() >= 864e5 - 60e3 ? e.title : `${format(e.start, "HH:mm")} ${e.title}`) : `${format(e.start, "HH:mm")} ${e.title}`;
  if (pill) {
    const cls = "block truncate rounded-full px-2.5 py-0.5 text-small font-medium";
    return e.href ? <Link href={e.href} className={cls} style={style}>{label}</Link> : <span className={cls} style={style}>{label}</span>;
  }
  const body = (
    <>
      <span className="flex items-center gap-1 text-small">{e.video && <Icon name="video" size={10} />}{format(e.start, "HH:mm")}–{format(e.end, "HH:mm")}</span>
      <span className={`block font-medium ${compact ? "break-all" : "truncate"}`}>{e.title}</span>
      {e.sub && !compact && <span className="block truncate text-small opacity-80">{e.sub}</span>}
    </>
  );
  const cls = "min-w-0 flex-1 rounded-md border-l-2 px-2 py-1.5 text-small leading-tight";
  if (e.href) return <Link href={e.href} className={`${cls} hover:brightness-95`} style={style}>{body}</Link>;
  return (
    <form action={removeUnavailable} className={cls} style={style}>
      <input type="hidden" name="id" value={e.offId} />
      {body}
      <button className="mt-0.5 text-small underline opacity-70 hover:opacity-100" title="Remove this unavailable period">Remove</button>
    </form>
  );
}
