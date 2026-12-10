import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/permissions";

/** Opens the customer's current application; with none yet, a short note. */
export default async function PortalHome() {
  const c = await requireCustomer();
  const apps = await db.application.findMany({ where: { customerId: c.id }, orderBy: { createdAt: "desc" }, select: { id: true, stage: true } });
  const pick = apps.find((a) => a.stage !== "CLOSED" && a.stage !== "HANDED_OVER") ?? apps[0];
  if (pick) redirect(`/portal/applications/${pick.id}`);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f2f4f7] p-4">
      <div className="pcard w-full max-w-sm p-8 text-center">
        <p className="text-heading font-semibold text-ink">No applications yet</p>
        <p className="mt-1 text-body text-ink-3">When your visa consultant starts your application, it will appear here.</p>
        <form action={async () => { "use server"; await signOut({ redirectTo: "/portal/login" }); }} className="mt-5">
          <button className="btn-secondary w-full">Sign out</button>
        </form>
      </div>
    </main>
  );
}
