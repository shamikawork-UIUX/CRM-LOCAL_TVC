import { db } from "@/lib/db";
import { signOut } from "@/auth";
import { appRef } from "@/lib/refs";
import { PortalShell } from "@/components/portal/shell";
import { loadApp } from "./data";

export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { c, a, p } = await loadApp(id);
  const [org, apps, cu] = await Promise.all([
    db.organization.findUnique({ where: { id: c.organizationId }, select: { name: true } }),
    db.application.findMany({ where: { customerId: c.id }, orderBy: { createdAt: "desc" }, select: { id: true, ref: true, visaType: { select: { name: true, country: { select: { name: true } } } } } }),
    db.customer.findUnique({ where: { id: c.id }, select: { username: true, tourSeenAt: true } }),
  ]);
  async function logout() {
    "use server";
    await signOut({ redirectTo: "/portal/login" });
  }
  return (
    <PortalShell
      org={org?.name ?? "TVC Visa Management"}
      appId={a.id}
      apps={apps.map((x) => ({ id: x.id, title: `${x.visaType.country.name} visa`, sub: `${appRef(x.ref)} · ${x.visaType.name}` }))}
      user={{ name: c.name ?? "You", username: cu?.username ?? null }}
      todo={p.todo}
      logout={logout}
      tour={{ firstTime: !cu?.tourSeenAt, consultant: !!a.assignedTo }}
    >
      {children}
    </PortalShell>
  );
}
