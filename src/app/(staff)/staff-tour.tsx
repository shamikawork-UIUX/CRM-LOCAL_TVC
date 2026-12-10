"use client";
import { Tour, type TourStep } from "@/components/tour";
import { markTourSeen } from "./shell-actions";

const nav = (href: string) => `nav${href.replace(/\//g, "-")}`;

/** The app explained in one walk-through. Stops for menus this person can't open are skipped. */
const STEPS = (admin: boolean, name: string): TourStep[] => [
  {
    title: `Welcome, ${name.split(" ")[0]}`,
    body: <>A quick tour of how a visa case moves through the system:<span className="mt-2 block font-medium text-ink">Booking → Consultation → Visa application → Documents → Submitted → Decision → Handed over</span><span className="mt-2 block">About a minute. Use the arrow keys, or skip and replay it later from your profile menu.</span></>,
  },
  { target: nav("/dashboard"), title: "Dashboard", body: "Your day at a glance: what needs action now, overdue documents, follow-ups due and new bookings. Start here each morning." },
  { target: nav("/bookings"), title: admin ? "Bookings" : "My bookings", body: <>Every consultation request, from the website or added by staff. Open one and follow the blue <b className="font-semibold text-ink">Next step</b> banner: assign a consultant, hold the consultation, then start the visa application.</> },
  { target: nav("/calendar"), title: "Calendar & availability", body: "Consultations by day and week, plus leave and time off. Bookings can't be assigned to someone who is unavailable." },
  { target: nav("/applications"), title: admin ? "Visa applications" : "My applications", body: <>Each visa case. The <b className="font-semibold text-ink">Documents</b> tab is where you approve or return what customers upload. <b className="font-semibold text-ink">Update status</b> moves the case forward, and the customer sees it on their portal.</> },
  { target: nav("/customers"), title: "Customers", body: "Profiles with passport details and every application. Give a customer portal access here, by login or a one-time sign-in link for WhatsApp." },
  { target: nav("/staff"), title: "Staff accounts", body: "Add people, send them their login, reset passwords and suspend access when someone leaves." },
  { target: nav("/permissions"), title: "Permissions", body: "Decide what each person can do, and whether they see all records or only their own." },
  { target: nav("/reports"), title: "Reports", body: "Bookings, conversions and visa outcomes by period, with CSV export." },
  { target: nav("/activity"), title: "Activity logs", body: "Every change, by whom and when. Useful when something needs explaining." },
  { target: nav("/settings"), title: "Settings", body: <>Set up once: the <b className="font-semibold text-ink">Document library</b>, the <b className="font-semibold text-ink">Checklists</b> for each country and visa, countries, and reminder timing.</> },
  { target: "search", title: "Search anything", body: "Find a booking, customer or application by name, phone, passport or reference. Press ⌘K (Ctrl+K on Windows) from anywhere." },
  { target: "refresh", title: "Always up to date", body: "Pages update by themselves every 20 seconds, and when you come back to the tab. Click here to refresh right now." },
  {
    target: "alerts", title: "Alerts",
    body: admin
      ? <>You&apos;re told about everything that happens. <b className="font-semibold text-[#b42318]">Important</b> alerts need attention, like new bookings, uploads and status changes. The rest are good to know. Use the Important tab to focus.</>
      : <>You&apos;re told when something is assigned to you, when a customer uploads, and when someone else changes your bookings, customers or applications. <b className="font-semibold text-[#b42318]">Important</b> ones need attention.</>,
  },
  { target: "account", title: "Your profile", body: "Change your password, sign out, or take this tour again." },
  { title: "You're all set", body: admin ? "Tip: set up the Document library and Checklists first, then add your staff. Bookings can start straight away." : "Tip: check the Dashboard first each day. Anything that needs you is listed there." },
];

export function StaffTour({ firstTime, admin, name }: { firstTime: boolean; admin: boolean; name: string }) {
  return <Tour steps={STEPS(admin, name)} firstTime={firstTime} onFinish={() => { markTourSeen(); }} />;
}
