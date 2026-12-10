import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { PROCESS_LABEL } from "@/lib/rules";
import { AddCountryDialog } from "./countries-client";

export default async function CountriesPage() {
  const u = await requirePermission("settings.manage");
  const countries = await db.country.findMany({
    where: { organizationId: u.organizationId },
    include: { visaTypes: { include: { _count: { select: { templates: true } } } } },
    orderBy: { name: "asc" },
  });
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-body text-ink-3">Each visa type has a document list. It is copied into every new application automatically.</p>
        <AddCountryDialog taken={countries.map((c) => c.code)} processes={Object.entries(PROCESS_LABEL)} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className="th">Country</th><th className="th">Process</th><th className="th text-right">Days</th><th className="th">Visa types</th></tr></thead>
          <tbody>
            {countries.length === 0 && <tr><td colSpan={4} className="td py-10 text-center text-ink-3">No countries yet. Add one to start building document lists.</td></tr>}
            {countries.map((c) => (
              <tr key={c.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                <td className="td"><Link href={`/settings/countries/${c.id}`} className="font-semibold hover:text-brand">{c.name}</Link></td>
                <td className="td">{PROCESS_LABEL[c.processType]}</td>
                <td className="td text-right tabular-nums">{c.typicalProcessingDays}</td>
                <td className="td text-ink-2">{c.visaTypes.length ? c.visaTypes.map((v) => `${v.name} (${v._count.templates} doc${v._count.templates === 1 ? "" : "s"})`).join(", ") : <span className="text-[#b45309]">No visa types yet</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
