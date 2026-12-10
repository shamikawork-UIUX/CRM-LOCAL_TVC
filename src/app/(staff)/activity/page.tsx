import Link from "next/link";
import { format } from "date-fns";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/permissions";
import { category, detail, verb } from "@/lib/activity-text";
import { Avatar, Empty, Icon, PageHeader, Segmented, dayLabel } from "@/components/ui";

const PER_PAGE = 50;
const TABS = { all: "All", bookings: "Bookings", applications: "Applications", documents: "Documents", people: "Staff & settings" } as const;
const CHIP: Record<string, string> = {
  Documents: "bg-[#e7ffe4] text-success",
  Bookings: "bg-[#ebf6ff] text-brand",
  Applications: "bg-[#f4eeff] text-[#6941c6]",
  Customers: "bg-[#fff6e6] text-[#b54708]",
  Staff: "bg-[#f2f4f7] text-ink-2",
  Settings: "bg-[#f2f4f7] text-ink-2",
};
const link = (type: string, id: string) =>
  type === "BOOKING" ? `/bookings/${id}` : type === "APPLICATION" ? `/applications/${id}` : type === "CUSTOMER" ? `/customers/${id}` : type === "STAFF" ? "/staff" : "/settings/templates";

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const u = await requireAdmin();
  const sp = await searchParams;
  const tab = (sp.tab && sp.tab in TABS ? sp.tab : "all") as keyof typeof TABS;
  const page = Math.max(1, Number(sp.page) || 1);
  const doc = { OR: [{ action: { startsWith: "doc_" } }, { action: "reminder_sent" }] };
  const filter: Prisma.ActivityWhereInput =
    tab === "bookings" ? { entityType: "BOOKING" }
      : tab === "applications" ? { entityType: "APPLICATION", NOT: doc }
      : tab === "documents" ? doc
      : tab === "people" ? { entityType: { in: ["STAFF", "SETTINGS", "CUSTOMER"] } }
      : {};
  // "converted" duplicates the application's own "created" entry; it still shows in the booking's History.
  const where: Prisma.ActivityWhereInput = { organizationId: u.organizationId, action: { notIn: ["doc_viewed", "converted"] }, ...filter };
  const [rows, count] = await Promise.all([
    db.activity.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE }),
    db.activity.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(count / PER_PAGE));
  const href = (p: { tab?: string; page?: number }) => {
    const s = new URLSearchParams();
    const t = p.tab ?? tab;
    if (t !== "all") s.set("tab", t);
    if (p.page && p.page > 1) s.set("page", String(p.page));
    return `/activity${s.size ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Activity logs" sub="A permanent record of who did what, when. Entries can't be edited or deleted.">
        <a href="/api/activity/export" className="btn-primary btn-lg">Export</a>
      </PageHeader>
      <div className="mb-4"><Segmented active={tab} items={Object.entries(TABS).map(([k, l]) => ({ key: k, label: l, href: href({ tab: k, page: 1 }) }))} /></div>
      <div className="card">
        {rows.length === 0 ? <Empty>Nothing recorded yet.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {rows.map((a) => {
              const cat = category(a);
              const d = detail(a);
              return (
                <li key={a.id}>
                  <Link href={link(a.entityType, a.entityId)} className="grid grid-cols-[120px_1fr_auto_20px] items-center gap-4 px-4 py-3 hover:bg-slate-50 md:grid-cols-[200px_1fr_160px_20px]">
                    <span><span className="block text-body font-medium text-ink">{dayLabel(a.createdAt)}</span><span className="text-small text-ink-3">{format(a.createdAt, "d MMM, HH:mm")}</span></span>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={a.actorName ?? "System"} tint size={30} />
                      <span className="min-w-0">
                        <span className="block truncate text-body text-ink-2"><b className="font-medium text-ink">{a.actorName ?? "System"}</b> {verb(a)}</span>
                        {d && <span className="block truncate text-small text-ink-3">{d}</span>}
                      </span>
                    </span>
                    <span><span className={`rounded-full px-3 py-1.5 text-small font-medium ${CHIP[cat] ?? CHIP.Staff}`}>{cat}</span></span>
                    <Icon name="chevron-right" className="text-ink-3" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-body text-ink-3">
          <span>Page {page} of {pages} · {count} entries</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={href({ page: page - 1 })} className="btn-secondary btn-sm">Newer</Link>}
            {page < pages && <Link href={href({ page: page + 1 })} className="btn-secondary btn-sm">Older</Link>}
          </div>
        </div>
      )}
    </>
  );
}
