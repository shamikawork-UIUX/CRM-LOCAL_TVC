import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { peekCustomerLink } from "@/lib/customer-link";
import { db } from "@/lib/db";
import { Submit } from "@/components/client";

export const metadata = { title: "Sign in · TVC Visa Management", robots: { index: false } };

/**
 * Landing page for a one-time sign-in link. Opening it changes nothing (so WhatsApp/SMS link previews
 * can't use it up); the button signs the customer in and takes them to choose a password.
 */
export default async function LinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const cu = await peekCustomerLink(token);
  const org = cu ? await db.organization.findUnique({ where: { id: cu.organizationId } }) : null;

  async function go() {
    "use server";
    try {
      await signIn("customer-link", { token, redirectTo: "/portal/password" });
    } catch (e) {
      if (e instanceof AuthError) redirect(`/portal/link/${token}`);
      throw e;
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="pcard w-full max-w-[420px] space-y-5 p-8 text-center">
        {cu ? (
          <>
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#edf6ff] text-brand">
              <span aria-hidden className="inline-block size-6 bg-current" style={{ maskImage: "url(/icons/lock.svg)", WebkitMaskImage: "url(/icons/lock.svg)", maskSize: "contain" }} />
            </div>
            <div className="space-y-1">
              <p className="text-small font-medium text-ink-3">{org?.name ?? "TVC Visa Management"}</p>
              <h1 className="text-title font-semibold text-ink">Hi {cu.fullName.split(" ")[0]}</h1>
              <p className="text-body text-ink-2">Continue to see your visa application and upload your documents. You&apos;ll choose a password first, so you can sign in yourself next time.</p>
            </div>
            <form action={go}>
              <Submit className="btn-primary h-11 w-full" pending="Signing you in…">Continue</Submit>
            </form>
            {cu.username && <p className="text-small text-ink-3">Your username is <span className="font-medium text-ink-2">{cu.username}</span></p>}
          </>
        ) : (
          <>
            <h1 className="text-title font-semibold text-ink">This link no longer works</h1>
            <p className="text-body text-ink-2">Sign-in links work once and expire after 24 hours. Ask your visa consultant to send you a new one, or sign in with your username and password.</p>
            <Link href="/portal/login" className="btn-secondary h-11 w-full">Go to sign in</Link>
          </>
        )}
      </div>
    </main>
  );
}
