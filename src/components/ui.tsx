// Design-system primitives from the TEMP-TVC Figma file (server-safe).
import Link from "next/link";
import { format, formatDistanceToNowStrict, isToday, isYesterday } from "date-fns";
import { appStatus, CONSULT_STATUS, DOC_STATUS, type AppLike, type Tone } from "@/lib/labels";
import type { ConsultationStatus, DocStatus } from "@prisma/client";

export type { Tone };
export const fmtDate = (d?: Date | null) => (d ? format(d, "d MMM yyyy") : "—");
export const fmtDateTime = (d?: Date | null) => (d ? format(d, "d MMM yyyy, h:mm a") : "—");
export const fmtShort = (d?: Date | null) => (d ? format(d, "EEE d MMM, HH:mm") : "—");
export const ago = (d: Date) => (Date.now() - d.getTime() < 60e3 ? "Just now" : formatDistanceToNowStrict(d, { addSuffix: true }));
export const dayLabel = (d: Date) => (isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, "EEE d MMM"));
export const toInputDate = (d?: Date | null) => (d ? format(d, "yyyy-MM-dd") : "");
export const toInputDateTime = (d?: Date | null) => (d ? format(d, "yyyy-MM-dd'T'HH:mm") : "");
export const money = (amount: number, currency = "LKR") => `${currency} ${amount.toLocaleString("en-US")}`;

// ---------- chips ----------

const tone: Record<Tone, string> = {
  gray: "border-[#d0d5dd] bg-[#f2f4f7] text-ink-2",
  blue: "border-[#84caff] bg-[#ebf6ff] text-brand-dark",
  amber: "border-[#ffe062] bg-[#fef3c7] text-[#b45309]",
  green: "border-[#75e0a7] bg-[#e7ffe4] text-success",
  red: "border-[#fecdca] bg-[#fef3f2] text-[#b42318]",
  violet: "border-[#d6bbfb] bg-[#f4eeff] text-[#6941c6]",
};
const soft: Record<Tone, string> = {
  gray: "bg-[#f2f4f7] text-ink-2",
  blue: "bg-[#ebf6ff] text-brand-dark",
  amber: "bg-[#fef3c7] text-[#b45309]",
  green: "bg-[#dcfce7] text-success",
  red: "bg-[#ffe4e4] text-[#b42318]",
  violet: "bg-[#f4eeff] text-[#6941c6]",
};

/** Outlined pill (lists, headers). `dot` gives the soft "● Scheduled" style used on the dashboard. */
export function Badge({ children, t = "gray", dot, icon, className = "" }: { children: React.ReactNode; t?: Tone; dot?: boolean; icon?: string; className?: string }) {
  if (dot) return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-small font-medium whitespace-nowrap ${soft[t]} ${className}`}>● {children}</span>;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-small font-medium whitespace-nowrap ${tone[t]} ${className}`}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}
/** Soft status chip without border (assignment dialog: Eligible / Conflict / Selected). */
export const Chip = ({ children, t = "gray" }: { children: React.ReactNode; t?: Tone }) => (
  <span className={`inline-flex rounded-[20px] px-2 py-[3px] text-small leading-4 font-semibold whitespace-nowrap ${soft[t]}`}>{children}</span>
);
/** Small "Required" / "Optional" tag. */
export const ReqTag = ({ required }: { required: boolean }) => (
  <span className={`inline-flex h-5 w-[65px] shrink-0 items-center justify-center rounded-xl text-small font-semibold ${required ? "bg-[#e4f2ff] text-brand" : "bg-[#e5e5e5] text-ink-3"}`}>
    {required ? "Required" : "Optional"}
  </span>
);

export const DocBadge = ({ s }: { s: DocStatus }) => <Badge t={DOC_STATUS[s][1]}>{DOC_STATUS[s][0]}</Badge>;
export const AppBadge = ({ a }: { a: AppLike }) => { const [l, t] = appStatus(a); return <Badge t={t}>{l}</Badge>; };
export const ConsultBadge = ({ s }: { s: ConsultationStatus }) => <Badge t={CONSULT_STATUS[s][1]}>{CONSULT_STATUS[s][0]}</Badge>;
export const UnassignedBadge = () => <Badge t="red" icon="user-reassign">Unassigned</Badge>;

// ---------- people ----------

const AVATAR = ["bg-[#fff6e6] text-[#b54708]", "bg-[#e7ffe4] text-success", "bg-[#ebf6ff] text-brand-dark", "bg-[#f4eeff] text-[#6941c6]"];
export const initials = (name: string) => name.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Initials circle; `tint` colours it by name as in the staff lists. */
export function Avatar({ name, size = 34, tint = false, className, src }: { name: string; size?: number; tint?: boolean; className?: string; src?: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element -- tiny pre-sized photo from our own route
  if (src) return <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" className="shrink-0 rounded-full bg-[#e8ecf4] object-cover" style={{ width: size, height: size }} />;
  const cls = className ?? (tint ? AVATAR[hash(name) % AVATAR.length] : "bg-[#e8ecf4] text-ink-2");
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-full text-small font-semibold ${cls}`} style={{ width: size, height: size }}>{initials(name)}</span>;
}
export function Person({ name, sub, size = 28, strong = false }: { name: string; sub?: React.ReactNode; size?: number; strong?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} size={size} tint />
      <span className="min-w-0">
        <span className={`block truncate text-body text-ink ${strong ? "font-semibold" : ""}`}>{name}</span>
        {sub && <span className="block truncate text-small text-ink-3">{sub}</span>}
      </span>
    </span>
  );
}

// ---------- layout ----------

export function PageHeader({ title, sub, crumb, back, children }: { title: React.ReactNode; sub?: React.ReactNode; crumb?: string; back?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {crumb && <div className="text-small text-ink-3">{crumb}</div>}
        <h1 className="flex flex-wrap items-center gap-3 text-display font-semibold text-ink">
          {back && <Link href={back} aria-label="Back" className="-ml-1 rounded p-1 hover:bg-slate-100"><Icon name="chevron-left" size={20} /></Link>}
          {title}
        </h1>
        {sub && <div className="mt-1 text-body-lg text-ink-3">{sub}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

export function Card({ title, action, children, className = "", pad = true }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`card ${pad ? "p-5" : ""} ${className}`}>
      {title && (
        <div className={`flex items-center justify-between gap-3 ${pad ? "mb-4" : "border-b border-slate-200 px-5 py-4"}`}>
          <h2 className="text-ink text-heading font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Label-over-value pairs in a responsive grid (booking & application detail cards). */
export function Fields({ items, cols = 3 }: { items: [string, React.ReactNode][]; cols?: 2 | 3 }) {
  return (
    <dl className={`grid gap-x-6 gap-y-4 ${cols === 3 ? "sm:grid-cols-[1fr_1.1fr_0.9fr]" : "sm:grid-cols-2"}`}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-small font-semibold text-ink-3">{k}</dt>
          <dd className="mt-0.5 text-body break-words text-ink">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Progress({ value, total, color = "bg-brand", className = "h-2" }: { value: number; total: number; color?: string; className?: string }) {
  const pct = total ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return <div className={`overflow-hidden rounded-full bg-[#f1f2f9] ${className}`}><div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} /></div>;
}

/** Link-based segmented control (list filters, Day/Week/Month). */
export function Segmented({ items, active, size = "md" }: { items: { key: string; label: React.ReactNode; href: string }[]; active: string | null; size?: "sm" | "md" }) {
  return (
    <div className="inline-flex h-10 max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-lg bg-[#eaecf0] p-1">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={i.key === active ? "page" : undefined}
          className={`flex h-8 items-center rounded-md whitespace-nowrap ${size === "sm" ? "px-3 text-small font-medium" : "px-4 text-body font-medium"} ${
            i.key === active ? "bg-white text-ink shadow-[0_1px_3px_rgba(16,24,40,0.1),0_1px_2px_rgba(16,24,40,0.06)]" : "text-ink-2 hover:text-ink"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}

export const Tabs = ({ items, active }: { items: { key: string; label: string; href: string; count?: number }[]; active: string }) => (
  <Segmented active={active} items={items.map((i) => ({ ...i, label: <>{i.label}{i.count !== undefined && <span className="ml-1.5 text-small text-ink-3">{i.count}</span>}</> }))} />
);

/** Underlined tabs (application detail, settings). */
export function UnderlineTabs({ items, active }: { items: { key: string; href: string; label: string }[]; active: string }) {
  return (
    // Scrolls sideways on narrow screens instead of widening the page; the grey rail is a shadow so it scrolls with the tabs.
    <nav aria-label="Sections" className="mb-5 flex gap-2 overflow-x-auto shadow-[inset_0_-4px_0_#e4e7ec] [scrollbar-width:none]">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined} className={`shrink-0 border-b-4 px-4 py-2.5 whitespace-nowrap text-body-lg font-medium ${t.key === active ? "border-brand text-ink" : "border-transparent text-ink/80 hover:text-ink"}`}>{t.label}</Link>
      ))}
    </nav>
  );
}

/** Monochrome icon from /public/icons, tinted with the current text colour. */
export function Icon({ name, size = 16, className = "" }: { name: string; size?: number; className?: string }) {
  const url = `url(/icons/${name}.svg)`;
  return <span aria-hidden className={`inline-block shrink-0 bg-current ${className}`} style={{ width: size, height: size, maskImage: url, WebkitMaskImage: url, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", maskPosition: "center" }} />;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-body text-ink-3">{children}</div>;
}

export function Field({ label, children, hint }: { label: React.ReactNode; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-small text-ink-3">{hint}</span>}
    </label>
  );
}

/** Blue info note used inside dialogs ("Customers cannot sign themselves up…"). */
export const Note = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <div className="rounded-lg bg-[#e4f2ff] p-3 text-small">
    {title && <p className="font-semibold text-brand">{title}</p>}
    <div className={title ? "text-ink-3" : "font-medium text-brand"}>{children}</div>
  </div>
);

/** Table shell: grey uppercase header, hairline rows, chevron link per row. */
export function Table({ head, children, empty }: { head: React.ReactNode[]; children: React.ReactNode; empty?: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead><tr>{head.map((h, i) => <th key={i} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}
export const RowLink = ({ href }: { href: string }) => (
  <td className="td w-10 text-right"><Link href={href} aria-label="Open" className="inline-flex rounded p-1 text-ink-3 hover:bg-slate-100 hover:text-ink"><Icon name="chevron-right" /></Link></td>
);

/** Table footer: "21–40 of 128" with previous/next links. */
export function Pager({ page, size, total, href }: { page: number; size: number; total: number; href: (page: number) => string }) {
  if (total === 0) return null;
  const from = (page - 1) * size + 1, to = Math.min(total, page * size), last = Math.max(1, Math.ceil(total / size));
  const btn = "inline-flex h-8 items-center rounded-md border border-slate-200 px-3 text-body font-medium";
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-body text-ink-3">
      <span>{from}–{to} of {total}</span>
      {last > 1 && (
        <span className="flex gap-2">
          {page > 1 ? <Link href={href(page - 1)} className={`${btn} text-ink hover:bg-slate-50`}>Previous</Link> : <span aria-disabled className={`${btn} text-ink-3 opacity-50`}>Previous</span>}
          {page < last ? <Link href={href(page + 1)} className={`${btn} text-ink hover:bg-slate-50`}>Next</Link> : <span aria-disabled className={`${btn} text-ink-3 opacity-50`}>Next</span>}
        </span>
      )}
    </nav>
  );
}
