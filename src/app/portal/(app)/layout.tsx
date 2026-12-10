import { redirect } from "next/navigation";
import { requireCustomer } from "@/lib/permissions";
import { db } from "@/lib/db";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const c = await requireCustomer();
  const cu = await db.customer.findUnique({ where: { id: c.id }, select: { mustChangePassword: true } });
  if (!cu) redirect("/portal/login");
  if (cu.mustChangePassword) redirect("/portal/password");
  return children;
}
