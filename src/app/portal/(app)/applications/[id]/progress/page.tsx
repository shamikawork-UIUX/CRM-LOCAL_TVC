import { CardHead, ActivityFeed, Journey, PageHead } from "@/components/portal/parts";
import { Icon, fmtDateTime } from "@/components/ui";
import { loadApp, loadFeed } from "../data";

export default async function Progress({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { a, steps, now } = await loadApp(id);
  const feed = await loadFeed(a.id, 30);
  const country = a.visaType.country;
  return (
    <>
      <PageHead title="Progress" sub={`${country.name} · ${a.visaType.name}`} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <section className="pcard p-5">
            <p className="text-overline text-ink-3">Right now</p>
            <h2 className="mt-1 text-heading font-semibold text-ink">{now.title}</h2>
            <p className="text-body text-ink-2">{now.text}</p>
            {a.appointmentDate && (
              <div className="mt-3 flex items-center gap-3 rounded-xl bg-[#fef3c7]/50 px-4 py-3">
                <Icon name="calendar" size={18} className="text-[#b45309]" />
                <p className="text-body text-ink-2">Your appointment: <span className="font-semibold text-ink">{fmtDateTime(a.appointmentDate)}</span></p>
              </div>
            )}
          </section>
          <section className="pcard">
            <CardHead title="Visa journey" />
            <Journey steps={steps} detailed />
            {country.typicalProcessingDays > 0 && <p className="mx-5 mb-5 rounded-lg bg-[#f2f4f7] px-3 py-2 text-small text-ink-3">{country.name} usually takes about {country.typicalProcessingDays} days once submitted.</p>}
          </section>
        </div>
        <section className="pcard self-start">
          <CardHead title="All updates" />
          <ActivityFeed items={feed} />
        </section>
      </div>
    </>
  );
}
