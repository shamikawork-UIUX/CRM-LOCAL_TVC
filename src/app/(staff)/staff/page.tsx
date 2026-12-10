import Link from "next/link";
import { format } from "date-fns";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/permissions";
import { HOURS, accessLabel, readAccess } from "@/lib/access";
import { photoUrl } from "@/lib/photo-url";
import { Avatar, Badge, Icon, PageHeader, UnderlineTabs } from "@/components/ui";
import { StaffMenu } from "./staff-menu";
import { AddStaffDialog, type StaffRow } from "./staff-client";

const OPEN_BOOKING = ["NEW", "ASSIGNED", "CONSULTED"] as const;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const u = await requireAdmin();
  const { status = "all", q = "" } = await searchParams;
  const org = { organizationId: u.organizationId };
  const search: Prisma.UserWhereInput = q.trim()
    ? { OR: [{ name: { contains: q.trim(), mode: "insensitive" } }, { email: { contains: q.trim(), mode: "insensitive" } }, { phone: { contains: q.trim() } }] }
    : {};
  const [users, counts, roles] = await Promise.all([
    db.user.findMany({
      where: { ...org, ...search, ...(status === "active" ? { active: true } : status === "suspended" ? { active: false } : {}) },
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
      include: {
        _count: {
          select: {
            bookings: { where: { status: { in: [...OPEN_BOOKING] }, consultationStatus: { not: "CANCELLED" } } },
            applications: { where: { stage: { notIn: ["DECISION", "HANDED_OVER", "CLOSED"] } } },
          },
        },
      },
    }),
    db.user.groupBy({ by: ["active"], where: org, _count: true }),
    db.staffRole.findMany({ where: org, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const n = (active?: boolean) => counts.filter((c) => active === undefined || c.active === active).reduce((s, c) => s + c._count, 0);
  const qs = (s: string) => `/staff?status=${s}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  const rows = users.map((x) => {
    const access = readAccess(x.access);
    const row: StaffRow = {
      id: x.id, name: x.name, email: x.email, phone: x.phone, photo: photoUrl(x), active: x.active, admin: x.role === "ADMIN", self: x.id === u.id,
      workDays: x.workDays, workStart: x.workStart, workEnd: x.workEnd,
    };
    const state = !x.active ? <Badge t="gray">Suspended</Badge>
      : x.inviteTokenHash ? <Badge t="amber">Invited</Badge>
      : x.mustChangePassword ? <Badge t="amber">New · hasn&apos;t signed in</Badge>
      : <Badge t="green">Active</Badge>;
    const role = x.role === "ADMIN" ? "Super Admin" : accessLabel(access);
    const scope = x.role === "ADMIN" ? "Everything" : access.scope === "ALL" ? "All records" : "Own records";
    return { x, row, state, role, scope };
  });

  return (
    <>
      <PageHeader title="Staff accounts" sub="Add people, send them their login, and suspend access when someone leaves.">
        <AddStaffDialog roles={roles} hours={Object.entries(HOURS).map(([k, h]) => [k, h.label] as [string, string])} />
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <UnderlineTabs active={status} items={[
          { key: "all", label: `All (${n()})`, href: qs("all") },
          { key: "active", label: `Active (${n(true)})`, href: qs("active") },
          { key: "suspended", label: `Suspended (${n(false)})`, href: qs("suspended") },
        ]} />
        <form className="relative w-full sm:w-72">
          <input type="hidden" name="status" value={status} />
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3"><Icon name="search" size={16} /></span>
          <input name="q" defaultValue={q} placeholder="Search name, email or phone" className="input pl-9" />
        </form>
      </div>

      {rows.length === 0 ? (
        <div className="card px-6 py-12 text-center">
          <p className="text-body font-medium text-ink">{q ? `No one matches “${q}”` : status === "suspended" ? "No suspended accounts" : "No staff yet"}</p>
          {q && <Link href={qs(status).replace(/&q=.*/, "")} className="link text-body">Clear search</Link>}
        </div>
      ) : (
        <>
          {/* Phones: cards */}
          <ul className="space-y-3 md:hidden">
            {rows.map(({ x, row, state, role }) => (
              <li key={x.id} className={`card p-4 ${x.active ? "" : "opacity-70"}`}>
                <div className="flex items-start gap-3">
                  <Avatar name={x.name} src={row.photo} tint size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-semibold text-ink">{x.name}{row.self && <span className="font-normal text-ink-3"> (you)</span>}</p>
                    <p className="truncate text-small text-ink-3">{x.email}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">{state}<Badge t={x.role === "ADMIN" ? "blue" : "gray"}>{role}</Badge></div>
                  </div>
                  <StaffMenu user={row} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 text-small">
                  <div><p className="text-ink-3">Contact</p>{x.phone ? <a href={`tel:${x.phone}`} className="text-ink">{x.phone}</a> : <p className="text-ink-3">Not added</p>}</div>
                  <div><p className="text-ink-3">Open work</p><p className="text-ink">{plural(x._count.bookings, "booking")} · {plural(x._count.applications, "app")}</p></div>
                </div>
              </li>
            ))}
          </ul>

          {/* Larger screens: table */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full">
              <thead><tr><th className="th">Staff member</th><th className="th">Contact</th><th className="th">Role</th><th className="th">Status</th><th className="th">Open work</th><th className="th">Last active</th><th className="th w-12"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ x, row, state, role, scope }) => (
                  <tr key={x.id} className={x.active ? "" : "bg-slate-50/60"}>
                    <td className="td">
                      <div className={`flex items-center gap-3 ${x.active ? "" : "opacity-60"}`}>
                        <Avatar name={x.name} src={row.photo} tint size={36} />
                        <div className="min-w-0"><p className="text-body font-semibold text-ink">{x.name}{row.self && <span className="font-normal text-ink-3"> (you)</span>}</p><p className="text-small text-ink-3">{x.email}</p></div>
                      </div>
                    </td>
                    <td className="td text-body text-ink-2">{x.phone ?? <span className="text-ink-3">—</span>}</td>
                    <td className="td">
                      {x.role === "ADMIN" ? <p className="text-body text-ink">Super Admin</p> : <Link href={`/permissions?user=${x.id}`} className="text-body text-ink hover:text-brand">{role}</Link>}
                      <p className="text-small text-ink-3">{scope}</p>
                    </td>
                    <td className="td">{state}</td>
                    <td className="td text-body text-ink-2">{plural(x._count.bookings, "booking")} · {plural(x._count.applications, "application")}</td>
                    <td className="td text-body whitespace-nowrap text-ink-2">{x.lastActiveAt ? format(x.lastActiveAt, "d MMM · HH:mm") : "Never"}</td>
                    <td className="td text-right"><StaffMenu user={row} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
