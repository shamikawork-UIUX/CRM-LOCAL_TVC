"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar, Icon } from "@/components/ui";
import { startTour } from "@/components/tour";
import { LiveRefresh } from "@/components/live-refresh";
import { PortalTour } from "./portal-tour";

type App = { id: string; title: string; sub: string };

/** Close a popover when clicking outside it or pressing Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open, close]);
  return ref;
}

function AppSwitcher({ apps, current }: { apps: App[]; current: App }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const multi = apps.length > 1;
  return (
    <div ref={ref} className="relative">
      <button type="button" disabled={!multi} onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={`flex w-full items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-left ${multi ? "cursor-pointer hover:border-[#d0d5dd]" : "cursor-default"}`}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand"><Icon name="passport" size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold text-ink">{current.title}</span>
          <span className="block truncate text-small text-ink-3">{current.sub}</span>
        </span>
        {multi && <Icon name="chevrons" size={16} className="shrink-0 text-ink-3" />}
      </button>
      {open && (
        <div className="absolute inset-x-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-line bg-white py-1">
          {apps.map((x) => (
            <Link key={x.id} href={`/portal/applications/${x.id}`} onClick={() => setOpen(false)}
              className={`flex items-center gap-2 px-3 py-2 hover:bg-[#f2f4f7] ${x.id === current.id ? "bg-brand-soft/60" : ""}`}>
              <span className="min-w-0 flex-1"><span className="block truncate text-body font-medium text-ink">{x.title}</span><span className="block truncate text-small text-ink-3">{x.sub}</span></span>
              {x.id === current.id && <Icon name="check" size={14} className="text-brand" />}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function UserMenu({ user, logout, up = false }: { user: { name: string; username: string | null }; logout: () => Promise<void>; up?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative" data-tour="p-account">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Account"
        className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left hover:bg-[#f2f4f7]">
        <Avatar name={user.name} size={36} className="bg-brand-soft text-brand" />
        <span className="hidden min-w-0 flex-1 lg:block">
          <span className="block truncate text-body font-semibold text-ink">{user.name}</span>
          <span className="block truncate text-small text-ink-3">{user.username ?? "Customer"}</span>
        </span>
        <span className="hidden shrink-0 text-ink-3 lg:block"><Icon name="dots" size={16} /></span>
      </button>
      {open && (
        <div className={`absolute right-0 z-40 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 ${up ? "bottom-full mb-2 lg:left-0" : "mt-2"}`}>
          <Link href="/portal/password" className="flex items-center gap-2.5 px-4 py-2.5 text-body text-ink hover:bg-[#f2f4f7]"><Icon name="lock" size={16} className="text-ink-3" /> Change password</Link>
          <button type="button" onClick={() => { setOpen(false); startTour(); }} className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-body text-ink hover:bg-[#f2f4f7]"><Icon name="sparkle" size={16} className="text-ink-3" /> Take the tour</button>
          <form action={logout}><button className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-body text-ink hover:bg-[#f2f4f7]"><Icon name="logout" size={16} className="text-ink-3" /> Sign out</button></form>
        </div>
      )}
    </div>
  );
}

/** Customer portal frame: sidebar on desktop, top bar + bottom tab bar on phones. */
export function PortalShell({ org, appId, apps, user, todo, logout, tour, children }: {
  org: string; appId: string; apps: App[]; user: { name: string; username: string | null }; todo: number; logout: () => Promise<void>;
  tour: { firstTime: boolean; consultant: boolean }; children: React.ReactNode;
}) {
  const path = usePathname();
  const base = `/portal/applications/${appId}`;
  const nav = [
    { href: base, label: "Dashboard", icon: "home", badge: 0 },
    { href: `${base}/documents`, label: "Documents", icon: "folder", badge: todo },
    { href: `${base}/progress`, label: "Progress", icon: "route", badge: 0 },
    { href: `${base}/help`, label: "Help", icon: "help", badge: 0 },
  ];
  const active = (h: string) => (h === base ? path === base : path.startsWith(h));
  const current = apps.find((x) => x.id === appId) ?? apps[0];

  return (
    <div className="min-h-dvh bg-[#f2f4f7]">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-line bg-white p-4 lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-1">
          <span className="flex size-9 items-center justify-center rounded-xl bg-brand text-white"><Icon name="passport" size={18} /></span>
          <span className="truncate text-body-lg font-semibold text-ink">{org}</span>
        </div>
        <p className="mb-2 px-1 text-small text-ink-3">Application</p>
        <div data-tour={apps.length > 1 ? "p-switch" : undefined}><AppSwitcher apps={apps} current={current} /></div>
        <p className="mt-6 mb-2 px-1 text-small text-ink-3">Menu</p>
        <nav className="space-y-1">
          {nav.map((n) => {
            const on = active(n.href);
            return (
              <Link key={n.href} href={n.href} data-tour={`p-${n.icon === "home" ? "home" : n.label.toLowerCase()}`} aria-current={on ? "page" : undefined}
                className={`flex h-11 items-center gap-3 rounded-xl px-3 text-body font-medium transition ${on ? "bg-brand text-white" : "text-ink-2 hover:bg-[#f2f4f7] hover:text-ink"}`}>
                <Icon name={n.icon} size={18} />
                <span className="flex-1">{n.label}</span>
                {n.badge > 0 && <span className={`min-w-5 rounded-full px-1.5 text-center text-small font-semibold ${on ? "bg-white text-brand" : "bg-[#fef3c7] text-[#b45309]"}`}>{n.badge}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-2xl border border-line p-1.5"><UserMenu user={user} logout={logout} up /></div>
      </aside>

      {/* Phone top bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-white lg:hidden">
        <div className="flex h-14 items-center gap-3 px-4">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white"><Icon name="passport" size={16} /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold text-ink">{apps.length > 1 ? org : current.title}</p>
            <p className="truncate text-small text-ink-3">{apps.length > 1 ? "Your visa applications" : org}</p>
          </div>
          <UserMenu user={user} logout={logout} />
        </div>
        {apps.length > 1 && <div data-tour="p-switch" className="px-4 pb-3"><AppSwitcher apps={apps} current={current} /></div>}
      </header>

      <main className="px-4 pt-5 pb-28 lg:ml-[264px] lg:px-8 lg:pt-7 lg:pb-10">
        <div className="mx-auto max-w-[1180px]">{children}</div>
      </main>

      {/* Phone tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="grid grid-cols-4">
          {nav.map((n) => {
            const on = active(n.href);
            return (
              <Link key={n.href} href={n.href} data-tour={`p-${n.icon === "home" ? "home" : n.label.toLowerCase()}`} aria-current={on ? "page" : undefined} className={`relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-small font-medium ${on ? "text-brand" : "text-ink-3"}`}>
                <span className="relative">
                  <Icon name={n.icon} size={22} />
                  {n.badge > 0 && <span className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-danger px-1 text-center text-small leading-4 font-semibold text-white">{n.badge}</span>}
                </span>
                {n.label}
              </Link>
            );
          })}
        </div>
      </nav>
      <LiveRefresh every={30000} button={false} />
      {/* first visit: start on the dashboard, where every stop is on screen */}
      <PortalTour firstTime={tour.firstTime && path === base} name={user.name} consultant={tour.consultant} />
    </div>
  );
}
