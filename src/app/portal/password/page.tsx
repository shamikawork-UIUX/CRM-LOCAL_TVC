import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/permissions";
import { Submit } from "@/components/client";

async function change(fd: FormData) {
  "use server";
  const c = await requireCustomer();
  const cu = await db.customer.findUniqueOrThrow({ where: { id: c.id } });
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  // after a sign-in link there's no current password to check (the link was the proof)
  if (cu.passwordHash && !(await bcrypt.compare(current, cu.passwordHash))) redirect("/portal/password?error=current");
  if (next.length < 8 || next !== fd.get("confirm")) redirect("/portal/password?error=match");
  if (cu.passwordHash && next === current) redirect("/portal/password?error=same");
  await db.customer.update({ where: { id: cu.id }, data: { passwordHash: await bcrypt.hash(next, 10), mustChangePassword: false } });
  redirect("/portal");
}

const ERRORS: Record<string, string> = {
  current: "Your current password isn't right.",
  match: "Use at least 8 characters and type the same new password twice.",
  same: "Choose a password different from the temporary one.",
};

export default async function ChangePassword({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const c = await requireCustomer();
  const cu = await db.customer.findUnique({ where: { id: c.id } });
  const { error } = await searchParams;
  const viaLink = !cu?.passwordHash;
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <form action={change} className="pcard w-full max-w-[420px] space-y-4 p-8">
        <div>
          <h1 className="text-title font-semibold text-ink">{cu?.mustChangePassword ? `Welcome, ${c.name.split(" ")[0]}` : "Change password"}</h1>
          <p className="text-body text-ink-3">{viaLink ? `Choose a password so you can sign in next time${cu?.username ? ` with your username “${cu.username}”` : ""}.` : cu?.mustChangePassword ? "Before you continue, replace the temporary password with one only you know." : "Choose a new password."}</p>
        </div>
        {error && <p className="rounded-lg bg-[#fef3f2] px-3 py-2 text-body text-[#b42318]">{ERRORS[error] ?? "Something went wrong."}</p>}
        {!viaLink && <label className="block"><span className="label-sm">{cu?.mustChangePassword ? "Temporary password" : "Current password"}</span><input name="current" type="password" required autoComplete="current-password" className="input" /></label>}
        <label className="block"><span className="label-sm">New password</span><input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
        <label className="block"><span className="label-sm">Repeat new password</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
        <Submit className="btn-primary h-11 w-full" pending="Saving…">Save password</Submit>
      </form>
    </main>
  );
}
