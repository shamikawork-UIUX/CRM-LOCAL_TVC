import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { Submit } from "@/components/client";
import { lockedFor } from "@/lib/login-guard";

async function login(fd: FormData) {
  "use server";
  const email = String(fd.get("email") ?? "").toLowerCase().trim();
  const password = String(fd.get("password") ?? "");
  const locked = await lockedFor("staff", email);
  if (locked) redirect(`/login?error=locked&m=${locked}`);
  try {
    // Super Admins and Visa Consultants sign in here; what they see afterwards follows their role and permissions.
    await signIn("staff", { email, password, redirectTo: "/dashboard" });
  } catch (e) {
    if (e instanceof AuthError) { const m = await lockedFor("staff", email); redirect(m ? `/login?error=locked&m=${m}` : "/login?error=1"); }
    throw e;
  }
}

/** The one sign-in page for staff. Customers use the portal (/portal/login) and never see this. */
export function StaffLogin({ error, ready, minutes }: { error?: string; ready?: string; minutes?: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <form action={login} className="card w-full max-w-[420px] space-y-4 p-8">
        <div className="flex items-center gap-3"><span className="h-8 w-1 rounded-full bg-brand" /><span className="text-body font-semibold text-ink">TVC Visa Management</span></div>
        <div>
          <h1 className="text-title font-semibold text-ink">Staff sign in</h1>
          <p className="text-body text-ink-3">For Super Admins and Visa Consultants.</p>
        </div>
        {error === "1" && <p role="alert" className="rounded-lg bg-[#fef3f2] px-3 py-2 text-body text-[#b42318]">Wrong email or password.</p>}
        {error === "locked" && <p role="alert" className="rounded-lg bg-[#fef3f2] px-3 py-2 text-body text-[#b42318]">Too many wrong attempts. For safety this account is paused for {minutes ?? "15"} minutes. Ask a Super Admin to reset your password if you&apos;ve forgotten it.</p>}
        {ready && <p className="rounded-lg bg-[#e7ffe4] px-3 py-2 text-body text-[#067647]">Password set. Sign in to get started.</p>}
        <label className="block"><span className="label-sm">Email</span><input name="email" type="email" required autoComplete="username" className="input" autoFocus /></label>
        <label className="block"><span className="label-sm">Password</span><input name="password" type="password" required autoComplete="current-password" className="input" /></label>
        <Submit className="btn-primary h-11 w-full" pending="Signing in…">Sign in</Submit>
        <p className="text-center text-small text-ink-3">Forgot your password? Ask a Super Admin to reset it.</p>
      </form>
    </main>
  );
}
