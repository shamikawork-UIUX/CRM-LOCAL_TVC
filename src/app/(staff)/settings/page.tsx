import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/permissions";

export default async function Settings() {
  const u = await requireStaff();
  redirect(can(u, "settings.documents") ? "/settings/templates" : can(u, "settings.manage") ? "/settings/countries" : "/dashboard");
}
