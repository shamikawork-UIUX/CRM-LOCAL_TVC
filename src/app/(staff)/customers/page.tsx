import Link from "next/link";
import { db } from "@/lib/db";
import { customerScope, requirePermission } from "@/lib/permissions";
import { Empty, fmtDate, PageHeader } from "@/components/ui";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const u = await requirePermission("customers.view");
  const q = (await searchParams).q?.trim();
  const c = q ? { contains: q, mode: "insensitive" as const } : undefined;
  const customers = await db.customer.findMany({
    where: {
      AND: [customerScope(u), ...(c ? [{ OR: [{ fullName: c }, { phone: c }, { email: c }, { passportNo: c }] }] : [])],
    },
    include: { _count: { select: { applications: true } } },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return (
    <>
      <PageHeader title="Customers" sub="Created automatically when a booking is converted">
        <form><input name="q" defaultValue={q} placeholder="Search…" className="input" /></form>
      </PageHeader>
      <div className="card overflow-x-auto">
        {customers.length === 0 ? <Empty>No customers yet.</Empty> : (
          <table className="w-full">
            <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">Name</th><th className="th">Contact</th><th className="th">Passport</th><th className="th">Applications</th></tr></thead>
            <tbody>
              {customers.map((x) => (
                <tr key={x.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <td className="td"><Link href={`/customers/${x.id}`} className="font-semibold hover:text-brand">{x.fullName}</Link></td>
                  <td className="td">{x.phone}<div className="text-small text-ink-3">{x.email}</div></td>
                  <td className="td">{x.passportNo ?? "—"}<div className="text-small text-ink-3">{x.passportExpiry && `exp ${fmtDate(x.passportExpiry)}`}</div></td>
                  <td className="td">{x._count.applications}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
