import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/permissions";
import { cleanPerms, PRESETS, readAccess, type BuiltIn } from "@/lib/access";
import { photoUrl } from "@/lib/photo-url";
import { Avatar, Empty, PageHeader } from "@/components/ui";
import { PermissionsForm, type RoleOption } from "./permissions-form";
import { RoleRow, SuperAdminDialog } from "./roles-client";

export default async function PermissionsPage({ searchParams }: { searchParams: Promise<{ user?: string }> }) {
  const u = await requireAdmin();
  const { user } = await searchParams;
  const [staff, saved] = await Promise.all([
    db.user.findMany({ where: { organizationId: u.organizationId, role: "SALES" }, orderBy: [{ active: "desc" }, { name: "asc" }] }),
    db.staffRole.findMany({ where: { organizationId: u.organizationId }, orderBy: { name: "asc" } }),
  ]);
  const sel = staff.find((s) => s.id === user) ?? staff[0];
  const roles: RoleOption[] = saved.map((r) => ({
    id: r.id, name: r.name, description: r.description, perms: cleanPerms(r.perms),
    users: staff.filter((s) => readAccess(s.access).roleId === r.id).length,
  }));
  /** What a staff member's role is called, shown under their name in the list. */
  const roleLabel = (access: unknown) => {
    const a = readAccess(access);
    if (a.preset === "ROLE") return roles.find((r) => r.id === a.roleId)?.name ?? "Saved role";
    if (a.preset === "CUSTOM") return "Custom permissions";
    return PRESETS[a.preset as BuiltIn]?.label ?? "Visa consultant";
  };

  return (
    <>
      <PageHeader title="Permissions" sub="Choose what each Visa Consultant can do. Save a set of switches as a role to reuse it." />
      <div className="card flex flex-col gap-6 p-5 md:flex-row">
        {staff.length === 0 ? <Empty>No Visa Consultants yet. Add one under Staff accounts.</Empty> : (
          <>
            <nav aria-label="Visa Consultants" className="flex shrink-0 flex-col gap-1 md:w-[260px] md:border-r md:border-line md:pr-4 2xl:w-[300px]">
              <p className="mb-1 px-2 text-overline text-ink-3">Visa Consultants · {staff.length}</p>
              {staff.map((s) => {
                const on = s.id === sel.id;
                return (
                  <Link key={s.id} href={`/permissions?user=${s.id}`} aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${on ? "border-brand/30 bg-brand-soft" : "border-transparent hover:bg-slate-50"} ${s.active ? "" : "opacity-60"}`}>
                    <Avatar name={s.name} tint size={36} src={photoUrl(s)} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-body font-medium ${on ? "text-brand-ink" : "text-ink"}`} title={s.name}>{s.name}</span>
                      <span className="block truncate text-small text-ink-3">{s.active ? roleLabel(s.access) : "Inactive"}</span>
                    </span>
                  </Link>
                );
              })}
            </nav>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3 border-b border-line pb-5">
                <Avatar name={sel.name} tint size={40} />
                <div className="mr-auto"><p className="text-heading font-semibold text-ink">{sel.name}</p><p className="text-small text-ink-3">Visa Consultant{sel.active ? "" : " · inactive"}</p></div>
                {sel.active && <SuperAdminDialog id={sel.id} name={sel.name} make trigger="Make Super Admin" triggerClass="btn-secondary btn-sm" />}
              </div>
              <div className="border-b border-slate-200 py-6">
                <PermissionsForm key={`${sel.id}:${JSON.stringify(sel.access)}:${roles.map((r) => r.perms.length + r.name).join()}`} id={sel.id} name={sel.name} access={readAccess(sel.access)} roles={roles} />
              </div>
              <p className="pt-5 text-small text-ink-3">Confirming bookings, changing payment status and editing permissions are always Super Admin only.</p>
            </div>
          </>
        )}
      </div>

      <section className="card mt-6 p-5">
        <h2 className="text-heading font-semibold text-ink">Saved roles</h2>
        <p className="mb-2 text-body text-ink-3">Roles you&apos;ve created. Pick them for anyone above, or when adding staff. Built-in roles (Visa consultant, Read only) can&apos;t be changed.</p>
        {roles.length === 0 ? (
          <p className="py-3 text-body text-ink-3">No saved roles yet. Choose Custom for someone, set the switches, then use “Save as role”.</p>
        ) : (
          <ul className="divide-y divide-line">{roles.map((r) => <RoleRow key={r.id} role={{ ...r, perms: r.perms.length }} />)}</ul>
        )}
      </section>
    </>
  );
}
