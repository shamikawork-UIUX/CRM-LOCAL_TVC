import Link from "next/link";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { auth, signOut } from "@/auth";
import { db } from "@/lib/db";
import { passwordProblem } from "@/lib/passwords";
import { Submit } from "@/components/client";

export const metadata = { title: "Change password · TVC Visa Management" };

async function signedInStaff() {
  const s = await auth();
  if (!s?.user || s.user.role === "CUSTOMER") redirect("/login");
  const u = await db.user.findUnique({ where: { id: s.user.id } });
  if (!u || !u.active) redirect("/login");
  return u;
}

async function change(fd: FormData) {
  "use server";
  const u = await signedInStaff();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (!(await bcrypt.compare(current, u.passwordHash))) redirect("/account/password?error=current");
  if (passwordProblem(next) || next !== fd.get("confirm")) redirect("/account/password?error=match");
  if (next === current) redirect("/account/password?error=same");
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(next, 10), mustChangePassword: false } });
  redirect("/dashboard");
}

const ERRORS: Record<string, string> = {
  current: "The current password isn't right.",
  match: "Use at least 8 characters and type the same new password twice.",
  same: "Choose a password different from the one you were given.",
};

export default async function ChangePassword({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const u = await signedInStaff();
  const { error } = await searchParams;
  const first = u.mustChangePassword;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f2f4f7] p-4">
      <form action={change} className="card w-full max-w-[420px] space-y-4 p-6 sm:p-8">
        <div>
          <h1 className="text-title font-semibold text-ink">{first ? `Welcome, ${u.name.split(" ")[0]}` : "Change password"}</h1>
          <p className="text-body text-ink-3">{first ? "Choose your own password before you start. Only you will know it." : "Choose a new password for your account."}</p>
        </div>
        {error && <p role="alert" className="rounded-lg bg-[#fef3f2] px-3 py-2 text-body text-[#b42318]">{ERRORS[error] ?? "Something went wrong."}</p>}
        <input type="hidden" name="username" value={u.email} autoComplete="username" />
        <label className="block"><span className="label-sm">{first ? "Password you were given" : "Current password"}</span><input name="current" type="password" required autoComplete="current-password" className="input" /></label>
        <label className="block"><span className="label-sm">New password</span><input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" /><span className="mt-1 block text-small text-ink-3">At least 8 characters.</span></label>
        <label className="block"><span className="label-sm">Repeat new password</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
        <Submit className="btn-primary h-11 w-full" pending="Saving…">Save password</Submit>
        {first ? (
          <button formAction={async () => { "use server"; await signOut({ redirectTo: "/login" }); }} formNoValidate className="w-full text-center text-body text-ink-3 hover:text-ink">Sign out</button>
        ) : <Link href="/dashboard" className="block text-center text-body text-ink-3 hover:text-ink">Cancel</Link>}
      </form>
    </main>
  );
}
