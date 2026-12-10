"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Popover } from "@/components/client";
import { dismissFlash, logout, markAllRead, markRead, undoLast } from "./shell-actions";
import type { Flash } from "@/lib/flash";
import { startTour } from "@/components/tour";
export { LiveRefresh } from "@/components/live-refresh";

const mask = (name: string, size = 16, className = "") => (
  <span aria-hidden className={`inline-block shrink-0 bg-current ${className}`} style={{ width: size, height: size, maskImage: `url(/icons/${name}.svg)`, WebkitMaskImage: `url(/icons/${name}.svg)`, maskSize: "contain", maskRepeat: "no-repeat" }} />
);

export type NavGroup = { title: string; items: { href: string; label: string; icon: string }[] };

export function Sidebar({ groups, role }: { groups: NavGroup[]; role: string }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem("sidebar") === "collapsed"), []);
  const toggle = () => { localStorage.setItem("sidebar", collapsed ? "open" : "collapsed"); setCollapsed(!collapsed); };
  const isActive = (href: string) => path === href || path.startsWith(href + "/") || (href.startsWith("/settings") && path.startsWith("/settings"));

  return (
    <aside className={`flex flex-col border-b border-slate-200 bg-white md:sticky md:top-0 md:h-screen md:shrink-0 md:border-r md:border-b-0 ${collapsed ? "md:w-[68px]" : "md:w-[230px]"}`}>
      <Link href="/dashboard" className="flex h-[67px] shrink-0 items-center gap-6 border-b border-slate-200 px-3">
        <span className="h-[33px] w-1 shrink-0 rounded-full bg-brand" />
        {!collapsed && (
          <span className="leading-tight">
            <span className="block text-body leading-5 font-semibold text-ink">TVC Visa Management</span>
            <span className="block text-small text-ink-3">{role}</span>
          </span>
        )}
      </Link>
      <nav className="flex gap-1 overflow-x-auto px-[11px] py-3 md:flex-1 md:flex-col md:gap-3 md:overflow-y-auto md:pt-[42px]">
        {groups.map((g) => (
          <div key={g.title} className="flex gap-1 md:flex-col">
            {!collapsed && <div className="hidden pb-2 text-small font-semibold text-ink-3 md:block">{g.title}</div>}
            {g.items.map((n) => {
              const active = isActive(n.href);
              return (
                <Link key={n.href} href={n.href} data-tour={`nav${n.href.replace(/\//g, "-")}`} title={collapsed ? n.label : undefined} aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 rounded-md px-3 py-2.5 text-body whitespace-nowrap ${active ? "bg-[#edf6ff] font-semibold text-brand" : "font-medium text-ink hover:bg-slate-50"}`}>
                  {mask(n.icon, 16, active ? "text-brand" : "text-ink-2")}
                  <span className={collapsed ? "md:hidden" : ""}>{n.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="hidden border-t border-slate-200 p-3 md:block">
        <button type="button" onClick={toggle} className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-body text-ink-3 hover:bg-slate-50">
          {mask("collapse", 18, collapsed ? "rotate-180" : "")}
          {!collapsed && "Collapse sidebar"}
        </button>
      </div>
    </aside>
  );
}

/** Top-bar search; ⌘K / Ctrl+K focuses it. */
export function SearchBox() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ref.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form action="/search" data-tour="search" className="flex h-11 w-full max-w-[565px] min-w-0 items-center gap-3 rounded-md bg-[#f1f5f9] px-3 focus-within:ring-2 focus-within:ring-brand/20">
      {mask("search", 16, "text-ink-3")}
      <input ref={ref} name="q" aria-label="Search" placeholder="Search bookings, customers, applications" className="min-w-0 flex-1 bg-transparent text-body-lg text-ink outline-none placeholder:text-ink-3" />
      <kbd className="hidden h-8 items-center rounded-[3px] bg-white px-2 font-sans text-body text-ink-3 sm:inline-flex">⌘K</kbd>
    </form>
  );
}

export type Notice = { id: string; title: string; href: string | null; createdAt: string; read: boolean; important: boolean };

export function Bell({ items, unread, importantUnread }: { items: Notice[]; unread: number; importantUnread: number }) {
  const [tab, setTab] = useState<"important" | "all">("all");
  const shown = tab === "important" ? items.filter((n) => n.important) : items;
  return (
    <Popover width={380} triggerClass="relative flex size-9 items-center justify-center rounded-md text-ink-3 hover:bg-slate-100" trigger={
      <>
        {mask("bell", 20)}
        {unread > 0 && <span aria-label={`${unread} unread`} className={`absolute top-0.5 right-0.5 flex size-4 items-center justify-center rounded-full text-small font-semibold text-white ${importantUnread ? "bg-alert" : "bg-brand"}`}>{unread > 9 ? "9+" : unread}</span>}
      </>
    }>
      <div data-tour="alerts-panel" className="flex items-center justify-between border-b border-[#eaecf0] px-4 py-3">
        <span className="text-body font-semibold text-ink">Notifications</span>
        {unread > 0 && <form action={markAllRead}><button className="text-small font-medium text-brand hover:underline">Mark all read</button></form>}
      </div>
      <div role="tablist" aria-label="Show" className="flex gap-1 border-b border-[#eaecf0] px-3 py-2">
        {([["all", "All", unread], ["important", "Important", importantUnread]] as const).map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`h-7 rounded-full px-3 text-small font-medium ${tab === k ? "bg-ink text-white" : "text-ink-2 hover:bg-slate-100"}`}>
            {l}{n > 0 && <span className={tab === k ? "text-white/70" : "text-ink-3"}> {n}</span>}
          </button>
        ))}
      </div>
      <ul className="max-h-[420px] overflow-y-auto">
        {shown.length === 0 && <li className="px-4 py-6 text-center text-body text-ink-3">{tab === "important" ? "Nothing important right now." : "You're all caught up."}</li>}
        {shown.map((n) => (
          <li key={n.id} className="border-b border-slate-100 last:border-0">
            <Link href={n.href ?? "#"} onClick={() => { if (!n.read) markRead(n.id); }} className="flex gap-3 px-4 py-3 hover:bg-slate-50">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : n.important ? "bg-alert" : "bg-brand"}`} />
              <span className="min-w-0">
                <span className={`block text-body ${n.read ? "text-ink-2" : "text-ink"}`}>{n.title}</span>
                <span className="text-small text-ink-3">
                  {n.important && <span className="mr-1.5 font-semibold text-[#b42318]">Important</span>}
                  {formatDistanceToNowStrict(new Date(n.createdAt), { addSuffix: true })}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Popover>
  );
}

export function UserMenu({ name, role, initials, photo }: { name: string; role: string; initials: string; photo?: string | null }) {
  return (
    <Popover width={200} triggerClass="flex items-center gap-3 rounded-md py-1 pr-1 pl-1 text-left hover:bg-slate-50" trigger={
      <>
        {/* eslint-disable-next-line @next/next/no-img-element -- small cached photo */}
        {photo ? <img src={photo} alt="" width={32} height={32} className="size-8 rounded-full object-cover" /> : <span className="flex size-8 items-center justify-center rounded-full bg-[#e8ecf4] text-small font-semibold text-ink">{initials}</span>}
        <span className="hidden leading-tight sm:block">
          <span className="block text-body font-semibold text-ink">{name}</span>
          <span className="block text-small text-ink-3">{role}</span>
        </span>
        {mask("chevron-down", 16, "text-ink-3")}
      </>
    }>
      <Link href="/account/password" className="m-1 mb-0 flex items-center gap-2 rounded-md px-3 py-2 text-body text-ink hover:bg-slate-50">{mask("lock", 16)} Change password</Link>
      <button type="button" onClick={startTour} className="mx-1 flex w-[calc(100%-8px)] items-center gap-2 rounded-md px-3 py-2 text-left text-body text-ink hover:bg-slate-50">{mask("sparkle", 16)} Take the tour</button>
      <form action={logout} className="p-1">
        <button className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-body text-ink hover:bg-slate-50">{mask("logout", 16)} Sign out</button>
      </form>
    </Popover>
  );
}

/** Dark toast with optional Undo, shown once per server-action flash. */
export function Toaster({ flash }: { flash: Flash | null }) {
  const [shown, setShown] = useState<Flash | null>(flash);
  useEffect(() => {
    setShown(flash);
    if (!flash || flash.sticky) return;
    const t = setTimeout(() => { setShown(null); dismissFlash(); }, 7000);
    return () => clearTimeout(t);
  }, [flash]);
  if (!shown) return null;
  return (
    <div role="status" aria-live="polite" className="fixed bottom-6 left-1/2 z-50 flex w-max max-w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 items-center gap-4 rounded-xl bg-[#101828] py-3 pr-3 pl-4 text-body text-white shadow-[0_12px_24px_-4px_rgba(16,24,40,0.18),0_4px_8px_-2px_rgba(16,24,40,0.08)] motion-safe:animate-[toast-in_200ms_ease-out] md:left-[calc(50%+115px)]">
      <span className="min-w-0 flex-1">{shown.message}</span>
      {shown.undo && <form action={undoLast}><button className="font-medium text-[#84caff] underline">Undo</button></form>}
      <button type="button" aria-label="Dismiss" onClick={() => { setShown(null); dismissFlash(); }} className="flex size-8 shrink-0 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white">✕</button>
    </div>
  );
}
