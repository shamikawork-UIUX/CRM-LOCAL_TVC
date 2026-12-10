import Link from "next/link";
import { appRef } from "@/lib/refs";
import { fmtDate, Icon } from "@/components/ui";
import { UploadButton } from "@/components/portal/upload-button";
import { ActivityFeed, CardHead, ContactCard, Journey, PageHead, StatCard } from "@/components/portal/parts";
import { customerStage } from "../../stage";
import { loadApp, loadFeed, panelDocs } from "./data";

export default async function Dashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { c, a, p, steps, now } = await loadApp(id);
  const feed = await loadFeed(a.id, 5);
  const base = `/portal/applications/${a.id}`;
  const country = a.visaType.country.name;
  const first = (c.name ?? "").split(" ")[0];
  const { todo } = panelDocs(a);

  const cur = steps.findIndex((s) => s.state === "current" || s.state === "problem");
  const stepNo = cur === -1 ? steps.length : cur + 1;
  const daysLeft = a.travelDate ? Math.max(0, Math.round((a.travelDate.getTime() - Date.now()) / 864e5)) : null;
  const span = a.travelDate ? a.travelDate.getTime() - a.createdAt.getTime() : 0;
  const timePct = span > 0 ? Math.min(100, Math.round(((Date.now() - a.createdAt.getTime()) / span) * 100)) : 0;
  const good = a.outcome === "APPROVED" || a.stage === "HANDED_OVER";
  const bad = a.outcome === "REJECTED" || a.stage === "CLOSED";
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <>
      <PageHead title="Dashboard" sub={`Welcome back, ${first}`}
        right={<span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-small font-medium ${good ? "bg-[#e7ffe4] text-success" : bad ? "bg-[#fef3f2] text-[#b42318]" : "bg-white text-brand"}`}>
          <span className="size-1.5 rounded-full bg-current" />{customerStage(a.stage, a.outcome, a.onHold)}</span>} />

      {/* Key numbers */}
      <div className="-mx-4 mb-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
        <StatCard icon="folder" label="Documents to upload" value={pad(p.todo)} left={`${p.done} of ${p.total} in`} right={`${p.pct}%`} pct={p.pct} tone={p.todo ? "brand" : "green"} href={`${base}/documents`} />
        <StatCard icon="route" label="Visa progress" value={pad(stepNo)} unit={`/ ${pad(steps.length)}`} left={cur === -1 ? "All steps complete" : steps[cur].title} pct={Math.round((stepNo / steps.length) * 100)} tone="green" href={`${base}/progress`} />
        <StatCard icon="calendar" label="Days until travel" value={daysLeft === null ? "—" : pad(daysLeft)}
          left={a.travelDate ? `Travel ${fmtDate(a.travelDate)}` : "No travel date yet"} right={a.travelDate && daysLeft === 0 ? "Today" : undefined} pct={timePct} tone="amber" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Next step */}
        <section data-tour="p-next" className="pcard overflow-hidden">
          <div className="flex flex-wrap items-center gap-4 bg-brand-soft/70 px-5 py-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand"><Icon name={p.todo ? "upload" : good ? "check" : "clock"} size={20} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-overline text-brand">Next step</p>
              <h2 className="text-heading font-semibold text-ink">{now.title}</h2>
              <p className="text-body text-ink-2">{now.text}</p>
            </div>
            <Link href={p.todo ? `${base}/documents` : `${base}/progress`} className="btn-primary w-full sm:w-auto">{p.todo ? "Upload documents" : "See progress"}<Icon name="arrow-right" size={16} /></Link>
          </div>
          {todo.length > 0 ? (
            <ul>
              {todo.slice(0, 3).map((d) => (
                <li key={d.id} className="flex items-center gap-3 border-t border-line px-5 py-3">
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${d.status === "REJECTED" ? "bg-[#fef3f2] text-danger" : "bg-[#f2f4f7] text-ink-2"}`}><Icon name={d.status === "REJECTED" ? "alert" : "file-check"} size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-medium text-ink">{d.name}</p>
                    <p className={`truncate text-small ${d.status === "REJECTED" ? "text-danger" : "text-ink-3"}`}>{d.status === "REJECTED" ? d.rejectionNote ?? "Needs a fix" : d.required ? "Required" : "Optional"}</p>
                  </div>
                  <UploadButton documentId={d.id} label={d.status === "REJECTED" ? "Re-upload" : "Upload"} />
                </li>
              ))}
              {todo.length > 3 && <li className="border-t border-line px-5 py-3"><Link href={`${base}/documents`} className="link text-body">See all {todo.length} documents</Link></li>}
            </ul>
          ) : (
            <div className="flex items-center gap-3 border-t border-line px-5 py-4">
              <span className="flex size-9 items-center justify-center rounded-full bg-[#e7ffe4] text-success"><Icon name="check" size={16} /></span>
              <p className="text-body text-ink-2">You&apos;re all caught up. {p.checking > 0 ? `We're checking ${p.checking} document${p.checking > 1 ? "s" : ""}.` : ""}</p>
            </div>
          )}
        </section>

        <div data-tour="p-contact"><ContactCard consultant={a.assignedTo} customer={c.name ?? "a customer"} about={`${country} visa (${appRef(a.ref)})`} message={a.customerMessage} /></div>

        <section className="pcard">
          <CardHead title="Recent activity" href={`${base}/progress`} />
          <ActivityFeed items={feed} />
        </section>

        <section className="pcard">
          <CardHead title="Visa journey" href={`${base}/progress`} />
          <Journey steps={steps} />
        </section>
      </div>
    </>
  );
}
