import { Icon } from "@/components/ui";
import { DocumentsPanel } from "@/components/portal/documents-panel";
import { PageHead, StripeBar } from "@/components/portal/parts";
import { loadApp, panelDocs } from "../data";

export default async function Documents({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { a, p } = await loadApp(id);
  const docs = panelDocs(a);
  const tips = [
    ["Flat and well lit", "Lay the page on a dark surface near a window."],
    ["All four corners", "Hold your phone straight above it so nothing is cut off."],
    ["Sharp text", "Tap to focus and check every word is readable."],
    ["One document each", "Upload each document to its own row."],
  ];
  return (
    <>
      <PageHead title="Documents" sub="Upload what we ask for. We check each one and let you know." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {p.total > 0 && (
            <div className="pcard p-4">
              <div className="mb-2 flex items-center justify-between text-body"><span className="font-medium text-ink">{p.done} of {p.total} uploaded</span><span className="text-small text-ink-3">{p.accepted} accepted · {p.checking} being checked</span></div>
              <StripeBar pct={p.pct} tone={p.pct === 100 ? "green" : "brand"} />
            </div>
          )}
          <DocumentsPanel appId={a.id} title="Checklist" {...docs} />
        </div>
        <section className="pcard self-start p-5">
          <h2 className="text-heading font-semibold text-ink">Photo tips</h2>
          <p className="mb-3 text-small text-ink-3">A clear phone photo works as well as a scan.</p>
          <ul className="space-y-3">
            {tips.map(([t, d]) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#e7ffe4] text-success"><Icon name="check" size={12} /></span>
                <span><span className="block text-body font-medium text-ink">{t}</span><span className="block text-small text-ink-3">{d}</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-lg bg-[#f2f4f7] px-3 py-2 text-small text-ink-3">PDF, JPG or PNG, up to 15 MB each.</p>
        </section>
      </div>
    </>
  );
}
