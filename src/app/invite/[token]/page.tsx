import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/tokens";
import { Submit } from "@/components/client";

export const metadata = { title: "Set your password" };

async function findUser(token: string) {
  const u = await db.user.findUnique({ where: { inviteTokenHash: hashToken(token) } });
  return u && u.active && u.inviteExpiresAt && u.inviteExpiresAt > new Date() ? u : null;
}

async function setPassword(fd: FormData) {
  "use server";
  const token = String(fd.get("token") ?? "");
  const password = String(fd.get("password") ?? "");
  const u = await findUser(token);
  if (!u) redirect(`/invite/${token}`);
  if (password.length < 8 || password !== fd.get("confirm")) redirect(`/invite/${token}?error=1`);
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(password, 10), inviteTokenHash: null, inviteExpiresAt: null } });
  redirect("/login?ready=1");
}

export default async function InvitePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const { error } = await searchParams;
  const u = await findUser(token);
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="card w-full max-w-[420px] p-8">
        <div className="mb-6 flex items-center gap-3"><span className="h-8 w-1 rounded-full bg-brand" /><span className="text-body font-semibold text-ink">TVC Visa Management</span></div>
        {!u ? (
          <>
            <h1 className="mb-2 text-title font-semibold text-ink">This link has expired</h1>
            <p className="text-body text-ink-3">Ask your Super Admin to send a new invitation.</p>
          </>
        ) : (
          <form action={setPassword} className="space-y-4">
            <input type="hidden" name="token" value={token} />
            <div>
              <h1 className="text-title font-semibold text-ink">Welcome, {u.name.split(" ")[0]}</h1>
              <p className="text-body text-ink-3">Choose a password for {u.email}.</p>
            </div>
            {error && <p className="rounded-lg bg-[#fef3f2] px-3 py-2 text-body text-[#b42318]">Use at least 8 characters and type the same password twice.</p>}
            <label className="block"><span className="label-sm">New password</span><input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
            <label className="block"><span className="label-sm">Repeat password</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
            <Submit className="btn-primary h-11 w-full" pending="Saving…">Set password &amp; continue</Submit>
          </form>
        )}
      </div>
    </main>
  );
}
