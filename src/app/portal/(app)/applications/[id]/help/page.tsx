import { appRef } from "@/lib/refs";
import { Icon } from "@/components/ui";
import { ContactCard, PageHead } from "@/components/portal/parts";
import { loadApp } from "../data";

const FAQ = [
  ["How do I upload a document?", "Open Documents, find the item in To do and press Upload. On a phone you can take a photo straight away."],
  ["Which files can I upload?", "PDF, JPG or PNG, up to 15 MB each."],
  ["I uploaded the wrong file", "Open Documents, then Submitted, and press Replace while we're still checking it."],
  ["A document says “Needs a fix”", "We've explained what to change under its name. Upload a new version with Re-upload."],
  ["How long will my visa take?", "It depends on the embassy. Progress shows each step and the usual processing time."],
  ["Is my information safe?", "Only you and our visa team can open your documents, and every time someone views one it is recorded."],
];

export default async function Help({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { c, a } = await loadApp(id);
  return (
    <>
      <PageHead title="Help" sub="Answers to common questions, or talk to your consultant." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="pcard px-5 py-2">
          {FAQ.map(([q, ans]) => (
            <details key={q} className="group border-b border-line last:border-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 text-body font-medium text-ink [&::-webkit-details-marker]:hidden">
                {q}<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#f2f4f7] text-ink-3 transition group-open:rotate-180"><Icon name="chevron-down" size={14} /></span>
              </summary>
              <p className="-mt-1 pb-4 text-body text-ink-2">{ans}</p>
            </details>
          ))}
        </section>
        <div className="self-start"><ContactCard consultant={a.assignedTo} customer={c.name ?? "a customer"} about={`${a.visaType.country.name} visa (${appRef(a.ref)})`} /></div>
      </div>
    </>
  );
}
