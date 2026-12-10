"use client";
import { usePathname } from "next/navigation";
import { UnderlineTabs } from "@/components/ui";

const TABS = [
  { key: "/settings/templates", label: "Checklists", needs: "docs" },
  { key: "/settings/library", label: "Document library", needs: "docs" },
  { key: "/settings/countries", label: "Countries", needs: "setup" },
  { key: "/settings/reminders", label: "Reminders", needs: "setup" },
] as const;
/** Only the tabs this person may open (documents and setup are separate permissions). */
export function SettingsTabs({ docs, setup }: { docs: boolean; setup: boolean }) {
  const p = usePathname();
  const tabs = TABS.filter((t) => (t.needs === "docs" ? docs : setup));
  return <UnderlineTabs items={tabs.map((t) => ({ ...t, href: t.key }))} active={tabs.find((t) => p.startsWith(t.key))?.key ?? ""} />;
}
