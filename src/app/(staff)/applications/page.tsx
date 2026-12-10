import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { can, requireStaff, seesAll } from "@/lib/permissions";
import { appRef, parseRef } from "@/lib/refs";
import { AppBadge, Empty, Icon, PageHeader, Pager, Person, Progress, RowLink, Tabs, UnassignedBadge, ago } from "@/components/ui";
import { CreateApplicationWizard } from "@/components/wizard";
import { wizardData } from "@/lib/wizard-data";
import { createFromWizard } from "./wizard-actions";

const TABS = { all: "All", unassigned: "Unassigned", assigned: "Assigned", mine: "My applications", cancelled: "Withdrawn" } as const;
const PAGE = 20;

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; page?: string }> }) {
  const u = await requireStaff();
  const sp = await searchParams;
  const all = seesAll(u);
  const tabs = all ? TABS : { all: "All", cancelled: "Cancelled" };
  const tab = (sp.tab && sp.tab in tabs ? sp.tab : "all") as keyof typeof TABS;
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);

  const where: Prisma.ApplicationWhereInput[] = [{ organizationId: u.organizationId }];
  if (!all) where.push({ assignedToId: u.id });
  const open = { stage: { not: "CLOSED" as const } };
  const TAB_WHERE: Record<keyof typeof TABS, Prisma.ApplicationWhereInput> = {
    all: open,
    unassigned: { ...open, assignedToId: null },
    assigned: { ...open, assignedToId: { not: null } },
    mine: { ...open, assignedToId: u.id },
    cancelled: { stage: "CLOSED" },
  };
  const keys = Object.keys(tabs) as (keyof typeof TABS)[];
  if (q) {
    const ref = parseRef(q);
    where.push({ OR: [{ customer: { fullName: { contains: q, mode: "insensitive" } } }, ...(ref ? [{ ref }, { booking: { ref } }] : [])] });
  }

  const [apps, ...counts] = await Promise.all([db.application.findMany({
    where: { AND: [...where, TAB_WHERE[tab]] },
    include: {
      customer: { select: { fullName: true } },
      visaType: { select: { name: true, country: { select: { name: true } } } },
      assignedTo: { select: { name: true } },
      documents: { where: { required: true, status: { not: "NOT_NEEDED" } }, select: { status: true } },
    },
    orderBy: { updatedAt: "desc" },
    skip: (page - 1) * PAGE,
    take: PAGE,
  }), ...keys.map((k) => db.application.count({ where: { AND: [...where, TAB_WHERE[k]] } }))]);
  const count = Object.fromEntries(keys.map((k, i) => [k, counts[i]])) as Record<string, number>;
  const href = (p: { tab?: string; page?: number }) => {
    const s = new URLSearchParams();
    const t = p.tab ?? tab;
    if (t !== "all") s.set("tab", t);
    if (q) s.set("q", q);
    if (p.page && p.page > 1) s.set("page", String(p.page));
    return `/applications${s.size ? `?${s}` : ""}`;
  };
  const wizard = can(u, "customers.create") && can(u, "applications.create")
    ? await wizardData(u.organizationId, { name: "", phone: "", assignedToId: all ? null : u.id })
    : null;

  return (
    <>
      <PageHeader title="Visa applications" sub="Monitor every application, its documents and who is responsible.">
        {wizard && <CreateApplicationWizard data={wizard} action={createFromWizard} trigger={<><Icon name="plus" />New application</>} triggerClass="btn-primary" />}
      </PageHeader>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <Tabs active={tab} items={keys.map((k) => ({ key: k, label: TABS[k], count: count[k], href: href({ tab: k }) }))} />
          <form action="/applications" className="flex h-9 w-full max-w-[310px] items-center gap-2 rounded-lg border border-line-strong px-3">
            {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
            <Icon name="search" className="text-ink-3" />
            <input name="q" aria-label="Search" defaultValue={q} placeholder="Search name or application ID" className="min-w-0 flex-1 text-body outline-none placeholder:text-ink-3" />
          </form>
        </div>
        {apps.length === 0 ? <Empty>{q ? `No applications match “${q}”.` : "No applications here."}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Application</th><th className="th">Destination</th><th className="th">Status</th><th className="th">Required documents</th><th className="th">Visa consultant</th><th className="th">Updated</th><th className="th" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {apps.map((a) => {
                  const done = a.documents.filter((d) => d.status === "APPROVED" || d.status === "CUSTOMER_HANDLES").length;
                  const total = a.documents.length;
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="td">
                        <Link href={`/applications/${a.id}`} className="block font-semibold text-ink hover:text-brand">{a.customer.fullName}</Link>
                        <span className="text-small text-ink-3">{appRef(a.ref)}</span>
                      </td>
                      <td className="td text-ink-2">{a.visaType.country.name}<span className="block text-small text-ink-3">{a.visaType.name}</span></td>
                      <td className="td"><AppBadge a={a} /></td>
                      <td className="td">
                        <div className="flex items-center gap-2.5">
                          <Progress value={done} total={total} className="h-1.5 w-[94px]" color={total && done === total ? "bg-success" : "bg-brand"} />
                          <span className="text-body text-ink-2">{done}/{total}</span>
                        </div>
                      </td>
                      <td className="td">{a.assignedTo ? <Person name={a.assignedTo.name} size={24} /> : <UnassignedBadge />}</td>
                      <td className="td whitespace-nowrap text-ink-2">{ago(a.updatedAt)}</td>
                      <RowLink href={`/applications/${a.id}`} />
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} size={PAGE} total={count[tab] ?? 0} href={(n) => href({ page: n })} />
      </div>
    </>
  );
}
