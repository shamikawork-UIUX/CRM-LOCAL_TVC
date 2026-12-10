import { Suspense } from "react";
import { db } from "@/lib/db";
import { can, seesAll, requireStaff } from "@/lib/permissions";
import { readFlash } from "@/lib/flash";
import { initials } from "@/components/ui";
import { photoUrl } from "@/lib/photo-url";
import { Bell, LiveRefresh, SearchBox, Sidebar, Toaster, UserMenu, type NavGroup } from "./shell";
import { StaffTour } from "./staff-tour";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  const admin = u.role === "ADMIN";
  const role = admin ? "Super Admin" : "Visa Consultant";
  const own = !seesAll(u); // scoped Visa Consultants see only their own work, so say so in the nav
  const groups: NavGroup[] = [
    {
      title: "Operations",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
        { href: "/bookings", label: own ? "My bookings" : "Bookings", icon: "bookings" },
        { href: "/calendar", label: "Calendar & availability", icon: "calendar" },
        { href: "/applications", label: own ? "My applications" : "Visa applications", icon: "applications" },
      ],
    },
    { title: "People", items: [
      ...(can(u, "customers.view") ? [{ href: "/customers", label: "Customers", icon: "user-circle" }] : []),
      ...(admin ? [
        { href: "/staff", label: "Staff accounts", icon: "staff" },
        { href: "/permissions", label: "Permissions", icon: "permissions" },
      ] : []),
    ] },
    {
      title: "Insights & admin",
      items: [
        ...(can(u, "reports.view") ? [{ href: "/reports", label: "Reports", icon: "reports" }] : []),
        ...(admin ? [{ href: "/activity", label: "Activity logs", icon: "activity" }] : []),
        ...(can(u, "settings.documents") || can(u, "settings.manage") ? [{ href: "/settings", label: "Settings", icon: "settings" }] : []),
      ],
    },
  ].filter((g) => g.items.length);

  const flash = await readFlash();

  return (
    <div className="min-h-screen md:flex">
      <a href="#main" className="sr-only z-50 rounded-md bg-white px-4 py-2 text-body font-medium text-brand shadow-card focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <Sidebar groups={groups} role={role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[67px] items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 md:px-6">
          <SearchBox />
          <div className="flex shrink-0 items-center gap-2">
            <LiveRefresh />
            <span data-tour="alerts"><Suspense fallback={<span aria-label="Loading notifications" className="flex size-9 items-center justify-center"><span className="size-5 animate-pulse rounded-full bg-slate-200" /></span>}><Notifications userId={u.id} /></Suspense></span>
            <span className="mx-1 h-8 w-px bg-slate-200" />
            <span data-tour="account"><UserMenu name={u.name} role={role} initials={initials(u.name)} photo={photoUrl({ id: u.id, photoKey: u.photoKey ?? null })} /></span>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none md:px-6">{children}</main>
      </div>
      <Toaster flash={flash} />
      <StaffTour firstTime={!u.tourSeenAt} admin={admin} name={u.name} />
    </div>
  );
}

/** The bell loads on its own, so the page around it never waits for notifications. */
async function Notifications({ userId }: { userId: string }) {
  const [notes, unread, importantUnread] = await Promise.all([
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 40, select: { id: true, title: true, href: true, createdAt: true, readAt: true, priority: true } }),
    db.notification.count({ where: { userId, readAt: null } }),
    db.notification.count({ where: { userId, readAt: null, priority: "IMPORTANT" } }),
  ]);
  return <Bell unread={unread} importantUnread={importantUnread} items={notes.map((n) => ({ id: n.id, title: n.title, href: n.href, createdAt: n.createdAt.toISOString(), read: !!n.readAt, important: n.priority === "IMPORTANT" }))} />;
}
