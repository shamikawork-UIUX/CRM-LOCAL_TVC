import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/permissions";
import { PageHeader } from "@/components/ui";
import { SettingsTabs } from "./tabs";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  if (!can(u, "settings.documents") && !can(u, "settings.manage")) redirect("/dashboard");
  return (
    <>
      <PageHeader title="Settings" sub="Decide which documents customers upload for each visa." />
      <SettingsTabs docs={can(u, "settings.documents")} setup={can(u, "settings.manage")} />
      {children}
    </>
  );
}
