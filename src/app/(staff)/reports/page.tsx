import { can, requirePermission } from "@/lib/permissions";
import { REPORT_PERIODS, reportData, type ReportPeriod } from "@/lib/reports";
import { Avatar, PageHeader, Segmented } from "@/components/ui";

const days = (n: number | null) => (n == null ? "—" : n < 1 / 24 ? "Under 1 hour" : n < 1 ? `${Math.round(n * 24)} hours` : `${n.toFixed(1)} days`);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const u = await requirePermission("reports.view");
  const sp = await searchParams;
  const period = (sp.period && sp.period in REPORT_PERIODS ? sp.period : "30d") as ReportPeriod;
  const r = await reportData(u.organizationId, period);
  const label = REPORT_PERIODS[period][0];
  const change = r.prevCount ? Math.round(((r.total - r.prevCount) / r.prevCount) * 100) : null;
  const max = Math.max(1, ...r.months.map((m) => m.n));
  const outTotal = r.outcomes.reduce((s, o) => s + o.n, 0);

  const tiles = [
    { label: "Bookings", value: r.total, sub: change == null ? `${r.prevCount} in the previous ${label.toLowerCase()}` : `${change >= 0 ? "+" : ""}${change}% vs previous ${label.toLowerCase()}`, up: change != null && change > 0 },
    { label: "Attendance rate", value: r.attendanceRate == null ? "—" : `${r.attendanceRate}%`, sub: `${r.attended} attended, ${r.noShows} no-show${r.noShows === 1 ? "" : "s"}` },
    { label: "Consultation to application", value: r.conversionRate == null ? "—" : `${r.conversionRate}%`, sub: `${r.converted} of ${r.attended} attended` },
    { label: "Avg. time to assign", value: days(r.assignDays), sub: "Target: under 1 day", warn: r.assignDays != null && r.assignDays > 1 },
  ];

  return (
    <>
      <PageHeader title="Reports" sub="How consultations turn into applications, and how the team is performing.">
        <Segmented size="sm" active={period} items={Object.entries(REPORT_PERIODS).map(([k, [l]]) => ({ key: k, label: l, href: `/reports?period=${k}` }))} />
        {can(u, "reports.export") && <a href={`/api/reports/export?period=${period}`} className="btn-primary btn-lg">Export</a>}
      </PageHeader>

      <div className="mb-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="card rounded-2xl p-6">
            <p className="text-body text-ink-2">{t.label}</p>
            <p className="my-2 text-number text-ink">{t.value}</p>
            <p className={`text-small ${t.warn ? "text-danger" : "up" in t && t.up ? "font-medium text-success" : "text-ink-3"}`}>{t.sub}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-[1fr_320px] 2xl:grid-cols-[1fr_400px]">
        <section className="card rounded-2xl p-6">
          <div className="mb-6 flex items-baseline justify-between">
            <h2 className="text-ink text-heading font-semibold">Bookings per month</h2>
            <span className="text-body text-ink-3">{r.months.reduce((s, m) => s + m.n, 0)} in total</span>
          </div>
          <div className="flex h-[270px] items-end gap-1.5 border-b border-slate-200" role="img" aria-label="Bookings per month for the last 12 months">
            {r.months.map((m, i) => (
              <div key={m.label + i} className="flex flex-1 flex-col items-center justify-end gap-2" title={`${m.label}: ${m.n}`}>
                <span className="text-body text-ink">{m.n}</span>
                <div className={`w-full rounded-t-lg ${i === r.months.length - 1 ? "bg-brand" : "bg-[#e4f2ff]"}`} style={{ height: `${Math.max(2, (m.n / max) * 210)}px` }} />
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-1.5">{r.months.map((m, i) => <span key={m.label + i} className="flex-1 text-center text-body text-ink-3">{m.label}</span>)}</div>
        </section>

        <section className="card rounded-2xl p-6">
          <h2 className="text-ink text-heading font-semibold">Where bookings ended up</h2>
          <p className="mt-1 mb-6 text-body text-ink-3">Consultation result for the selected period</p>
          {outTotal > 0 && <div className="mb-8 flex h-3 gap-1">{r.outcomes.filter((o) => o.n).map((o) => <span key={o.key} className="rounded-full" style={{ background: o.color, flexGrow: o.n }} />)}</div>}
          <ul className="space-y-5">
            {r.outcomes.map((o) => (
              <li key={o.key} className="flex items-center justify-between text-body text-ink">
                <span className="flex items-center gap-3"><span className="size-2.5 rounded-full" style={{ background: o.color }} />{o.label}</span>
                <span className="font-medium">{o.n}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card overflow-hidden rounded-2xl">
        <div className="px-6 pt-6 pb-4">
          <h2 className="text-heading font-semibold text-ink">Team performance</h2>
          <p className="mt-1 text-body text-ink-3">Per Visa Consultant, for the selected period</p>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className="th">Visa consultant</th><th className="th text-right">Attended</th><th className="th text-right">No-shows</th><th className="th text-right">Applications</th><th className="th text-right">Avg. review time</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {r.perStaff.map((s) => (
              <tr key={s.id}>
                <td className="td"><div className="flex items-center gap-3"><Avatar name={s.name} tint size={34} /><div><p className="text-body font-semibold text-ink">{s.name}</p><p className="text-small text-ink-3">{s.email}</p></div></div></td>
                <td className="td text-right text-body text-ink tabular-nums">{s.attended}</td>
                <td className="td text-right text-body text-ink tabular-nums">{s.noShows}</td>
                <td className="td text-right text-body text-ink tabular-nums">{s.applications}</td>
                <td className="td text-right text-body text-ink tabular-nums">{days(s.reviewDays)}</td>
              </tr>
            ))}
            {r.perStaff.length === 0 && <tr><td colSpan={5} className="td text-center text-ink-3">No Visa Consultants yet.</td></tr>}
          </tbody>
        </table>
        </div>
      </section>
    </>
  );
}
