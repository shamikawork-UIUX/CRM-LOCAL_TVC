import Link from "next/link";
import { db } from "@/lib/db";
import { customerScope, requireStaff, seesAll } from "@/lib/permissions";
import { AppBadge, ConsultBadge, Empty, PageHeader } from "@/components/ui";
import { appRef, bookingRef, parseRef } from "@/lib/refs";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireStaff();
  const q = ((await searchParams).q ?? "").trim();
  const org = user.organizationId;
  const c = { contains: q, mode: "insensitive" as const };
  const ref = parseRef(q);
  const own = seesAll(user) ? {} : { assignedToId: user.id };
  const [customers, bookings, apps] = q
    ? await Promise.all([
        db.customer.findMany({ where: { AND: [customerScope(user), { OR: [{ fullName: c }, { phone: c }, { email: c }, { passportNo: c }] }] }, take: 20 }),
        db.booking.findMany({ where: { organizationId: org, ...own, OR: [{ name: c }, { phone: c }, { email: c }, ...(ref ? [{ ref }] : [])] }, orderBy: { createdAt: "desc" }, take: 20 }),
        db.application.findMany({
          where: { organizationId: org, ...own, OR: [...(ref ? [{ ref }] : []), { referenceNo: c }, { customer: { OR: [{ fullName: c }, { passportNo: c }, { phone: c }] } }] },
          include: { customer: true, visaType: { include: { country: true } } },
          take: 20,
        }),
      ])
    : [[], [], []];
  const none = !customers.length && !bookings.length && !apps.length;
  return (
    <>
      <PageHeader title={`Search${q ? `: “${q}”` : ""}`} />
      {none ? <div className="card"><Empty>No matches.</Empty></div> : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Section title="Customers">{customers.map((x) => <Row key={x.id} href={`/customers/${x.id}`} main={x.fullName} sub={`${x.phone}${x.passportNo ? ` · ${x.passportNo}` : ""}`} />)}</Section>
          <Section title="Applications">{apps.map((x) => <Row key={x.id} href={`/applications/${x.id}`} main={x.customer.fullName} sub={`${appRef(x.ref)} · ${x.visaType.country.name} · ${x.visaType.name}`} badge={<AppBadge a={x} />} />)}</Section>
          <Section title="Bookings">{bookings.map((x) => <Row key={x.id} href={`/bookings/${x.id}`} main={x.name} sub={`${bookingRef(x.ref)} · ${x.phone}`} badge={<ConsultBadge s={x.consultationStatus} />} />)}</Section>
        </div>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode[] }) {
  return (
    <div className="card">
      <h2 className="border-b border-slate-200 px-4 py-2 text-heading font-semibold">{title}</h2>
      {children.length ? children : <Empty>None</Empty>}
    </div>
  );
}
function Row({ href, main, sub, badge }: { href: string; main: string; sub: string; badge?: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 last:border-0 hover:bg-slate-50">
      <div><div className="text-body font-medium">{main}</div><div className="text-small text-ink-3">{sub}</div></div>
      {badge}
    </Link>
  );
}
