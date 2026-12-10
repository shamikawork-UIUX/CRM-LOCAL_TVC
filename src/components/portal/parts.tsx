import Link from "next/link";
import { Avatar, Icon, ago } from "@/components/ui";
import { phoneDigits, type JourneyStep, type Tone } from "@/app/portal/(app)/journey";
import { photoUrl } from "@/lib/photo-url";

/** Customer portal building blocks (server components). */

export function PageHead({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 lg:mb-6">
      <div className="min-w-0">
        <h1 className="text-title font-semibold text-ink lg:text-display">{title}</h1>
        {sub && <p className="mt-0.5 text-body text-ink-3">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

const FILL: Record<Tone, string> = { brand: "bg-brand", green: "bg-success", amber: "bg-[#dc8a0b]", red: "bg-danger", gray: "bg-[#98a2b3]" };
const TINT: Record<Tone, string> = { brand: "bg-brand-soft text-brand", green: "bg-[#e7ffe4] text-success", amber: "bg-[#fef3c7] text-[#b45309]", red: "bg-[#fef3f2] text-[#b42318]", gray: "bg-[#f2f4f7] text-ink-2" };

export function StripeBar({ pct, tone = "brand" }: { pct: number; tone?: Tone }) {
  return (
    <div className="h-3 overflow-hidden rounded-full bg-[#f2f4f7]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`stripes h-full rounded-full ${FILL[tone]}`} style={{ width: `${Math.max(pct, pct > 0 ? 6 : 0)}%` }} />
    </div>
  );
}

export function StatCard({ icon, label, value, unit, left, right, pct, tone, href }: {
  icon: string; label: string; value: string; unit?: string; left: string; right?: string; pct: number; tone: Tone; href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-body font-medium text-ink"><span className={`flex size-7 items-center justify-center rounded-lg ${TINT[tone]}`}><Icon name={icon} size={15} /></span>{label}</p>
        <p className="text-number leading-none font-semibold text-ink tabular-nums">{value}{unit && <span className="ml-1 text-body font-medium text-ink-3">{unit}</span>}</p>
      </div>
      <div className="mt-3 mb-2.5 flex justify-between text-small text-ink-3"><span className="truncate">{left}</span>{right && <span className="font-semibold text-ink">{right}</span>}</div>
      <StripeBar pct={pct} tone={tone} />
    </>
  );
  const cls = "pcard block shrink-0 snap-start p-4 transition w-[82%] sm:w-auto";
  return href ? <Link href={href} className={`${cls}`}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function CardHead({ title, href, right }: { title: string; href?: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
      <h2 className="text-heading font-semibold text-ink">{title}</h2>
      <div className="flex items-center gap-2">
        {right}
        {href && <Link href={href} aria-label={`Open ${title}`} className="flex size-8 items-center justify-center rounded-full border border-line text-ink-2 transition hover:border-brand hover:text-brand"><Icon name="arrow-up-right" size={16} /></Link>}
      </div>
    </div>
  );
}

export function ContactCard({ consultant, customer, about, message }: {
  consultant: { id: string; name: string; email: string; phone: string | null; photoKey: string | null } | null; customer: string; about: string; message?: string | null;
}) {
  if (!consultant) {
    return (
      <section className="pcard p-5">
        <h2 className="text-heading font-semibold text-ink">Your visa consultant</h2>
        <p className="mt-1 text-body text-ink-3">We&apos;re assigning a consultant to you. Their contact details will appear here.</p>
      </section>
    );
  }
  const tel = phoneDigits(consultant.phone);
  const first = consultant.name.split(" ")[0];
  const text = `Hi ${first}, this is ${customer} about my ${about}.`;
  const btn = "flex flex-col items-center justify-center gap-1.5 rounded-xl py-3 text-small font-semibold transition";
  const off = `${btn} cursor-not-allowed bg-[#f2f4f7] text-ink-3/60`;
  return (
    <section className="pcard p-5">
      <div className="flex items-center gap-3">
        <Avatar name={consultant.name} src={photoUrl(consultant)} size={48} className="bg-brand-soft text-brand" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-lg font-semibold text-ink">{consultant.name}</p>
          <p className="flex items-center gap-1.5 text-small text-ink-3"><span className="size-1.5 rounded-full bg-success" />Your visa consultant</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {tel ? <a href={`https://wa.me/${tel.replace("+", "")}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={`${btn} bg-[#e7ffe4] text-success hover:brightness-95`}><Icon name="whatsapp" size={20} />WhatsApp</a>
          : <span className={off} title="No phone number yet"><Icon name="whatsapp" size={20} />WhatsApp</span>}
        {tel ? <a href={`tel:${tel}`} className={`${btn} bg-brand-soft text-brand hover:brightness-95`}><Icon name="phone" size={20} />Call</a>
          : <span className={off} title="No phone number yet"><Icon name="phone" size={20} />Call</span>}
        <a href={`mailto:${consultant.email}?subject=${encodeURIComponent(about)}&body=${encodeURIComponent(text + "\n\n")}`} className={`${btn} bg-[#f2f4f7] text-ink-2 hover:brightness-95`}><Icon name="mail" size={20} />Email</a>
      </div>
      {message && (
        <div className="mt-4 rounded-xl bg-[#f2f4f7] px-4 py-3">
          <p className="mb-0.5 text-small font-medium text-ink-3">Latest note from {first}</p>
          <p className="text-body text-ink">{message}</p>
        </div>
      )}
    </section>
  );
}

export type FeedItem = { id: string; title: string; tone: Tone; tag: string; at: Date };

const FEED_ICON: Record<Tone, string> = { brand: "upload", green: "check", amber: "folder", red: "alert", gray: "bell" };

export function ActivityFeed({ items, empty = "Updates about your application will appear here." }: { items: FeedItem[]; empty?: string }) {
  if (!items.length) return <p className="px-5 pb-5 text-body text-ink-3">{empty}</p>;
  return (
    <ul className="px-5 pb-2">
      {items.map((it) => (
        <li key={it.id} className="flex items-center gap-3 border-t border-line py-3 first:border-0">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${TINT[it.tone]}`}><Icon name={FEED_ICON[it.tone]} size={16} /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-medium text-ink">{it.title}</p>
            <p className="flex items-center gap-1 text-small text-ink-3"><Icon name="clock" size={12} />{ago(it.at)}</p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-small font-medium ${TINT[it.tone]}`}>{it.tag}</span>
        </li>
      ))}
    </ul>
  );
}

const DOT = { done: "bg-success border-success text-white", current: "bg-brand border-brand text-white", upcoming: "bg-white border-[#d0d5dd] text-ink-3", problem: "bg-danger border-danger text-white" } as const;

export function Journey({ steps, detailed = false }: { steps: JourneyStep[]; detailed?: boolean }) {
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return (
    <ol className="px-5 pb-5">
      {steps.map((s, i) => (
        <li key={s.key} className={`relative flex gap-3 ${detailed ? "pb-6" : "pb-4"} last:pb-0`}>
          {i < steps.length - 1 && <span aria-hidden className={`absolute top-8 bottom-1 left-[13px] w-0.5 rounded-full ${s.state === "done" ? "bg-success" : "bg-[#eaecf0]"}`} />}
          <span className={`relative flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${DOT[s.state]}`}>
            {s.state === "done" ? <Icon name="check" size={13} /> : s.state === "problem" ? <Icon name="alert" size={13} /> : <span className="text-small font-semibold">{i + 1}</span>}
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex items-start justify-between gap-2">
              <p className={`text-body ${s.state === "upcoming" ? "text-ink-3" : "font-medium text-ink"}`}>{s.title}</p>
              {s.state === "current" ? <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-small font-medium text-brand">Now</span>
                : s.at ? <span className="shrink-0 text-small text-ink-3 tabular-nums">{fmt(s.at)}</span> : null}
            </div>
            {detailed && <p className="text-small text-ink-3">{s.text}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
