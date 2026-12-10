import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { addDays, format, startOfDay } from "date-fns";
import { db } from "@/lib/db";
import { can, requirePermission, seesAll } from "@/lib/permissions";
import { bookingRef, parseRef } from "@/lib/refs";
import { CONSULT_TYPE } from "@/lib/labels";
import { Badge, ConsultBadge, Empty, Icon, PageHeader, Pager, Person, RowLink, Segmented, Tabs, UnassignedBadge } from "@/components/ui";
import { Dialog } from "@/components/client";
import { BookingForm } from "./booking-form";
import { createBooking } from "./actions";
import { followUpDue } from "@/lib/follow-up";

const TABS = { all: "All", unassigned: "Unassigned", assigned: "Assigned", followup: "Follow-up", closed: "Not going ahead", cancelled: "Cancelled" } as const;
const PERIODS = { today: ["Today", 1], "7d": ["7 days", 7], "30d": ["30 days", 30] } as const;
const PAGE = 20;

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; period?: string; page?: string; new?: string }> }) {
  const u = await requirePermission("bookings.view");
  const sp = await searchParams;
  const tab = (sp.tab && sp.tab in TABS ? sp.tab : "all") as keyof typeof TABS;
  const period = sp.period && sp.period in PERIODS ? (sp.period as keyof typeof PERIODS) : null;
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);

  const where: Prisma.BookingWhereInput[] = [{ organizationId: u.organizationId }];
  if (!seesAll(u)) where.push({ assignedToId: u.id });
  if (period) {
    const from = startOfDay(new Date());
    where.push({ consultationAt: { gte: from, lt: addDays(from, PERIODS[period][1]) } });
  }
  if (q) {
    const ref = parseRef(q);
    where.push({ OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, ...(ref ? [{ ref }] : [])] });
  }

  const TAB_WHERE: Record<keyof typeof TABS, Prisma.BookingWhereInput> = {
    all: {},
    unassigned: { assignedToId: null, consultationStatus: { not: "CANCELLED" } },
    assigned: { assignedToId: { not: null }, consultationStatus: { not: "CANCELLED" } },
    followup: { status: "FOLLOW_UP" },
    closed: { status: "LOST", consultationStatus: { not: "CANCELLED" } },
    cancelled: { consultationStatus: "CANCELLED" },
  };
  const outcomeTab = tab === "followup" || tab === "closed";
  const keys = Object.keys(TABS) as (keyof typeof TABS)[];
  const [bookings, countries, ...counts] = await Promise.all([
    db.booking.findMany({
      where: { AND: [...where, TAB_WHERE[tab]] },
      include: { assignedTo: { select: { name: true } } },
      orderBy: tab === "followup" ? [{ followUpAt: "asc" }] : tab === "closed" ? [{ updatedAt: "desc" }] : [{ consultationAt: { sort: period ? "asc" : "desc", nulls: "last" } }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
    }),
    db.country.findMany({ where: { organizationId: u.organizationId }, orderBy: { name: "asc" } }),
    ...keys.map((k) => db.booking.count({ where: { AND: [...where, TAB_WHERE[k]] } })),
  ]);
  const count = Object.fromEntries(keys.map((k, i) => [k, counts[i]])) as Record<keyof typeof TABS, number>;
  const href = (p: Record<string, string | null>) => {
    const s = new URLSearchParams();
    const next = { tab, period, q: q || null, page: null, ...p };
    for (const [k, v] of Object.entries(next)) if (v && !(k === "tab" && v === "all")) s.set(k, v);
    return `/bookings${s.size ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Bookings" sub="View, assign, reassign and cancel consultation bookings.">
        {can(u, "bookings.edit") && (
          <Dialog autoOpen={sp.new === "1"} trigger={<><Icon name="plus" />New booking</>} triggerClass="btn-primary" title="New booking" sub="Phone, walk-in and WhatsApp bookings. Website bookings arrive here by themselves.">
            <BookingForm action={createBooking} countries={countries} submit="Add booking" />
          </Dialog>
        )}
      </PageHeader>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <Tabs active={tab} items={keys.map((k) => ({ key: k, label: TABS[k], count: count[k], href: href({ tab: k }) }))} />
          <div className="flex flex-wrap items-center gap-3 xl:flex-nowrap">
          <Segmented size="sm" active={period} items={Object.entries(PERIODS).map(([k, [label]]) => ({ key: k, label, href: href({ period: period === k ? null : k }) }))} />
          <form action="/bookings" className="flex h-9 w-full max-w-[280px] items-center gap-2 rounded-lg border border-line-strong px-3">
            {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
            {period && <input type="hidden" name="period" value={period} />}
            <Icon name="search" className="text-ink-3" />
            <input name="q" aria-label="Search" defaultValue={q} placeholder="Search name, phone or booking ID" className="min-w-0 flex-1 text-body outline-none placeholder:text-ink-3" />
          </form>
          </div>
        </div>
        {outcomeTab && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f9fafb] px-4 py-3">
            <p className="text-body text-ink-2">{tab === "followup" ? "Customers who aren't ready yet. The most urgent are at the top, and you're reminded on the day." : "Customers who decided not to go ahead. Their details stay saved."}</p>
            {can(u, "reports.export") && <a href="/api/reports/marketing" className="btn-secondary btn-sm">Export marketing list</a>}
          </div>
        )}
        {bookings.length === 0 ? <Empty>{q ? `No bookings match “${q}”.` : tab === "followup" ? "No follow-ups. When a customer isn't ready after their consultation, choose “Not going ahead” on the booking." : tab === "closed" ? "Nobody here yet." : period ? "No consultations in this period." : "No bookings here."}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Booking</th>{outcomeTab ? <><th className="th">Reason</th><th className="th">{tab === "followup" ? "Follow up" : "Updated"}</th></> : <><th className="th">Type</th><th className="th">Date &amp; time</th></>}<th className="th">Visa consultant</th><th className="th">{outcomeTab ? "Marketing" : "Consultation"}</th><th className="th" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60">
                    <td className="td">
                      <Link href={`/bookings/${b.id}`} className="block font-semibold text-ink hover:text-brand">{b.name}</Link>
                      <span className="text-small text-ink-3">{bookingRef(b.ref)}</span>
                    </td>
                    {outcomeTab ? <>
                      <td className="td max-w-[260px] text-ink-2"><span className="block truncate">{b.lostReason ?? "—"}</span></td>
                      <td className="td whitespace-nowrap">{tab === "followup" && b.followUpAt ? (() => { const d = followUpDue(b.followUpAt); return <span className="flex flex-col items-start gap-1"><span className="text-ink-2">{format(b.followUpAt, "EEE d MMM")}</span>{d && d.tone !== "gray" ? <Badge t={d.tone}>{d.label}</Badge> : <span className="text-small text-ink-3">{d?.label}</span>}</span>; })() : <span className="text-ink-2">{format(b.updatedAt, "EEE d MMM")}</span>}</td>
                    </> : <>
                      <td className="td text-ink-2">{CONSULT_TYPE[b.consultationType]}</td>
                      <td className="td whitespace-nowrap text-ink-2">{b.consultationAt ? format(b.consultationAt, "EEE d MMM · HH:mm") : "Not scheduled"}</td>
                    </>}
                    <td className="td">{b.assignedTo ? <Person name={b.assignedTo.name} size={24} /> : <UnassignedBadge />}</td>
                    <td className="td">{outcomeTab ? (b.marketingConsent ? <Badge t="green">Agreed</Badge> : <span className="text-ink-3">—</span>) : <ConsultBadge s={b.consultationStatus} />}</td>
                    <RowLink href={`/bookings/${b.id}`} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} size={PAGE} total={count[tab]} href={(n) => href({ page: n > 1 ? String(n) : null })} />
      </div>
    </>
  );
}
