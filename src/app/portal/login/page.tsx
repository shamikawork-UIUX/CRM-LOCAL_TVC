import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { Submit } from "@/components/client";
import { lockedFor } from "@/lib/login-guard";

async function login(fd: FormData) {
  "use server";
  const username = String(fd.get("username") ?? "").toLowerCase().trim();
  if (await lockedFor("customer", username)) redirect("/portal/login?error=locked");
  try {
    await signIn("customer", { username, password: fd.get("password"), redirectTo: "/portal" });
  } catch (e) {
    if (e instanceof AuthError) redirect((await lockedFor("customer", username)) ? "/portal/login?error=locked" : "/portal/login?error=1");
    throw e;
  }
}

export const metadata = { title: "Sign in · Visa portal" };

export default async function PortalLogin({ searchParams }: { searchParams: Promise<{ error?: string; changed?: string }> }) {
  const { error, changed } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <form action={login} className="pcard w-full max-w-[420px] space-y-4 p-8">
        <div className="flex items-center gap-3"><span className="h-8 w-1 rounded-full bg-brand" /><span className="text-body font-semibold text-ink">TVC Visa Management</span></div>
        <div>
          <h1 className="text-title font-semibold text-ink">Track your visa application</h1>
          <p className="text-body text-ink-3">Sign in with the username and password your consultant gave you.</p>
        </div>
        {error === "locked" && <p role="alert" className="rounded-lg bg-[#fef3f2] px-3 py-2 text-body text-[#b42318]">Too many wrong attempts. For your safety, please wait 15 minutes or ask your consultant for a sign-in link.</p>}
        {error === "1" && <p className="rounded-lg bg-[#fef3f2] px-3 py-2 text-body text-[#b42318]">That username and password don&apos;t match. Ask your consultant to reset it if you&apos;re stuck.</p>}
        {changed && <p className="rounded-lg bg-[#e7ffe4] px-3 py-2 text-body text-[#067647]">Password changed. Sign in with your new password.</p>}
        <label className="block"><span className="label-sm">Username</span><input name="username" required autoComplete="username" autoCapitalize="none" className="input" autoFocus /></label>
        <label className="block"><span className="label-sm">Password</span><input name="password" type="password" required autoComplete="current-password" className="input" /></label>
        <Submit className="btn-primary h-11 w-full" pending="Signing in…">Sign in</Submit>
        <p className="text-center text-small text-ink-3">Customers can&apos;t sign up here — your consultant creates your account.</p>
      </form>
    </main>
  );
}
