"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { CopyButton, Dialog, DialogBody, DialogClose, DialogFooter } from "./client";
import { createSignInLink } from "@/app/(staff)/customers/link-actions";

/** "Sign-in link": makes a one-time portal link staff can copy or send on WhatsApp. Works without email set up. */
export function SignInLinkDialog({ customerId, name, phone, email, username, autoOpen = false, triggerClass = "btn-secondary" }: {
  customerId: string; name: string; phone?: string | null; email?: string | null; username?: string | null; autoOpen?: boolean; triggerClass?: string;
}) {
  const [res, setRes] = useState<{ url: string } | { error: string } | null>(null);
  const [pending, start] = useTransition();
  const make = () => start(async () => { setRes(await createSignInLink(customerId)); });
  // Opened straight after creating an application: have the link ready.
  const once = useRef(false);
  useEffect(() => {
    if (!autoOpen || once.current) return;
    once.current = true;
    make();
    // drop ?share=1 so a refresh doesn't make another link
    const u = new URL(location.href); u.searchParams.delete("share"); history.replaceState(null, "", u);
  }, [autoOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const url = res && "url" in res ? res.url : null;
  const first = name.split(" ")[0];
  const msg = url
    ? `Hi ${first}, your visa application is ready. Use this secure link to sign in, see your progress and upload your documents:\n${url}\n\nThe link works once, within 24 hours. You'll choose your own password${username ? `, then next time sign in with your username "${username}"` : ""}.`
    : "";
  const wa = phone ? phone.replace(/[^\d]/g, "") : "";


  return (
    <Dialog trigger="Sign-in link" triggerClass={triggerClass} width={560} title="Send a sign-in link" autoOpen={autoOpen}
      sub={<span className="text-body">A link that signs {first} straight into the customer portal, where they choose their own password. It works once, within 24 hours.</span>}>
      <DialogBody>
        {!res && (
          <p className="rounded-lg bg-[#edf6ff] px-4 py-3 text-body text-ink-2">Use this when email isn&apos;t set up, or the customer can&apos;t find their login. Making a new link cancels any earlier one, and their old password stops working once they use it.</p>
        )}
        {res && "error" in res && <p role="alert" className="rounded-lg bg-[#fef3f2] px-4 py-3 text-body text-[#b42318]">{res.error}</p>}
        {url && (
          <div className="space-y-3">
            <label className="block"><span className="label-sm">Link for {name}</span>
              <div className="flex gap-2">
                <input id="signin-url" readOnly value={url} onFocus={(e) => e.target.select()} className="input min-w-0 flex-1 font-mono text-small" />
                <CopyButton text={url} className="btn-primary shrink-0" />
              </div>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {wa
                ? <a href={`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="btn-secondary">WhatsApp · {phone}</a>
                : <span className="btn-secondary pointer-events-none opacity-50" title="Add a phone number to the customer profile">WhatsApp · no number</span>}
              {email
                ? <a href={`mailto:${email}?subject=${encodeURIComponent("Your visa application: secure sign-in link")}&body=${encodeURIComponent(msg)}`} className="btn-secondary">Email · {email}</a>
                : <span className="btn-secondary pointer-events-none opacity-50" title="Add an email address to the customer profile">Email · no address</span>}
            </div>
            <CopyButton text={msg} label="Copy the full message to send yourself" className="text-small font-medium text-brand hover:underline" />
            <p className="text-small text-ink-3">Anyone with this link can open {first}&apos;s account until it&apos;s used, so only send it to them.</p>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose>{url ? "Done" : "Cancel"}</DialogClose>
        <button type="button" onClick={make} disabled={pending} className="btn-dialog-primary">{pending ? "Creating…" : url ? "Make a new link" : "Create link"}</button>
      </DialogFooter>
    </Dialog>
  );
}
