"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui";
import { ActionForm, Check, CopyButton, Dialog, DialogBody, DialogClose, DialogFooter, Submit, Toggle } from "@/components/client";
import { initialFormState } from "@/lib/form-state";
import { addStaffForm, resetPasswordForm, updateStaffForm, type Creds, type StaffFormState } from "./actions";
import { PhoneInput } from "@/components/phone-input";
import { CheckedInput } from "@/components/checked-input";

const mask = (name: string, size = 16) => (
  <span aria-hidden className="inline-block shrink-0 bg-current" style={{ width: size, height: size, maskImage: `url(/icons/${name}.svg)`, WebkitMaskImage: `url(/icons/${name}.svg)`, maskSize: "contain", maskRepeat: "no-repeat", maskPosition: "center" }} />
);

// ---------- pieces ----------

/** Same alphabet as the server: no 0/O/1/l/I. */
function newPassword() {
  const L = "abcdefghjkmnpqrstuvwxyz", U = "ABCDEFGHJKMNPQRSTUVWXYZ", D = "23456789", all = L + U + D;
  for (;;) {
    const r = crypto.getRandomValues(new Uint32Array(12));
    const s = Array.from(r, (n) => all[n % all.length]).join("");
    if (/[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s)) return s.match(/.{4}/g)!.join("-");
  }
}

/** Round photo picker. Crops and shrinks to a 256px JPEG in the browser, so uploads are tiny and fast. */
export function PhotoPicker({ name, current }: { name: string; current?: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const [value, setValue] = useState("");
  const [err, setErr] = useState<string | null>(null);
  async function pick(file?: File) {
    if (!file) return;
    setErr(null);
    if (!file.type.startsWith("image/")) return setErr("Choose a photo (JPG or PNG).");
    try {
      const img = await createImageBitmap(file);
      const side = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      c.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
      const url = c.toDataURL("image/jpeg", 0.85);
      setPreview(url); setValue(url);
    } catch { setErr("That photo couldn't be opened. Try another one."); }
    if (input.current) input.current.value = "";
  }
  return (
    <div className="flex items-center gap-4">
      <input type="hidden" name="photo" value={value} />
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" onClick={() => input.current?.click()} aria-label="Choose profile photo" className="group relative shrink-0 cursor-pointer rounded-full">
        <Avatar name={name || "?"} src={preview} size={64} tint />
        <span className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border-2 border-white bg-brand text-white">{mask("plus", 12)}</span>
      </button>
      <div className="min-w-0">
        <p className="text-body font-medium text-ink">Profile photo <span className="font-normal text-ink-3">(optional)</span></p>
        <div className="mt-1 flex gap-3 text-body">
          <button type="button" onClick={() => input.current?.click()} className="link">{preview ? "Change" : "Upload photo"}</button>
          {preview && <button type="button" onClick={() => { setPreview(null); setValue(current ? "remove" : ""); }} className="font-medium text-ink-3 hover:text-danger">Remove</button>}
        </div>
        {err && <p className="text-small text-danger">{err}</p>}
      </div>
    </div>
  );
}

/** Password with a pre-filled random value, a Generate button and a show/hide toggle. */
export function PasswordField({ label = "Password" }: { label?: string }) {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(true);
  useEffect(() => setPw(newPassword()), []);
  return (
    <label className="block">
      <span className="label-sm">{label}</span>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <input name="password" type={show ? "text" : "password"} required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" spellCheck={false} className="input pr-16 font-mono" />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded px-2 py-1 text-small font-medium text-ink-3 hover:text-ink">{show ? "Hide" : "Show"}</button>
        </div>
        <button type="button" onClick={() => { setPw(newPassword()); setShow(true); }} className="btn-secondary shrink-0">Generate</button>
      </div>
      <span className="mt-1 block text-small text-ink-3">At least 8 characters. We made one for you, or type your own.</span>
    </label>
  );
}

/** Shown once after creating an account or resetting a password: copy or send the login details. */
function CredentialsView({ c, title }: { c: Creds; title: string }) {
  const first = c.name.split(" ")[0];
  const msg = `Hi ${first}, your TVC Visa Management account is ready.\n\nSign in: ${c.url}\nUsername (email): ${c.email}\nPassword: ${c.password}\n\nYou'll be asked to choose your own password when you sign in.`;
  const wa = (c.phone ?? "").replace(/\D/g, "");
  const rows: [string, string][] = [["Sign-in page", c.url], ["Username", c.email], ["Password", c.password]];
  return (
    <>
      <DialogBody>
        <div className="flex items-center gap-3 rounded-lg bg-[#e7ffe4] px-4 py-3 text-success">
          {mask("check", 18)}
          <p className="text-body font-medium">{title}</p>
        </div>
        <div className="divide-y divide-line rounded-lg border border-line">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-24 shrink-0 text-small text-ink-3">{k}</span>
              <span className={`min-w-0 flex-1 truncate text-body text-ink ${k === "Password" ? "font-mono font-semibold" : ""}`}>{v}</span>
              <CopyButton text={v} className="shrink-0 rounded-md px-2 py-1 text-small font-medium text-brand hover:bg-brand-soft" />
            </div>
          ))}
        </div>
        <div>
          <p className="label-sm">Send these to {first}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <CopyButton text={msg} label="Copy all" className="btn-primary" />
            {wa ? <a href={`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="btn-secondary">{mask("whatsapp")}WhatsApp</a>
              : <span className="btn-secondary cursor-not-allowed opacity-50" title="No phone number">{mask("whatsapp")}WhatsApp</span>}
            <a href={`mailto:${c.email}?subject=${encodeURIComponent("Your TVC Visa Management account")}&body=${encodeURIComponent(msg)}`} className="btn-secondary">{mask("mail")}Email</a>
          </div>
        </div>
        <p className="text-small text-ink-3">
          {c.emailed ? `We also emailed these to ${c.email}. ` : !c.emailOn ? "Automatic email isn't set up yet, so send them yourself. " : ""}
          This password is shown only once.
        </p>
      </DialogBody>
      <DialogFooter><DialogClose>Done</DialogClose></DialogFooter>
    </>
  );
}

function FormError({ state }: { state: StaffFormState }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (state.error) ref.current?.focus(); }, [state.n, state.error]);
  if (!state.error) return null;
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="mx-6 mb-4 flex items-start gap-2.5 rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3 py-2.5 text-body text-[#b42318] outline-none motion-safe:animate-[shake_300ms_ease-in-out]">
      <span className="mt-0.5">{mask("alert")}</span><span>{state.error}</span>
    </div>
  );
}

function SendOptions() {
  return (
    <div className="space-y-3 rounded-lg bg-[#f2f4f7] p-4">
      <Toggle name="mustChange" defaultChecked label={<span className="text-body text-ink">Ask them to choose a new password when they first sign in</span>} />
      <label className="flex items-center gap-2.5 text-body text-ink"><Check name="sendEmail" defaultChecked /> Email the login details to them</label>
    </div>
  );
}

// ---------- add ----------

const HOURS_OPTIONS: [string, string][] = [["weekdays-9-5", "Mon–Fri · 09:00–17:00"], ["weekdays-8-4", "Mon–Fri · 08:00–16:00"], ["mon-sat-9-5", "Mon–Sat · 09:00–17:00"]];

function AddStaffForm({ roles, hours, onDone }: { roles: { id: string; name: string }[]; hours: [string, string][]; onDone: (name: string | null) => void }) {
  const [state, action] = useActionState(addStaffForm, initialFormState as StaffFormState);
  const [name, setName] = useState("");
  useEffect(() => { if (state.creds) onDone(state.creds.name); }, [state.creds]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state.creds) return <CredentialsView c={state.creds} title={`${state.creds.name}'s account is ready. Send them these details to sign in.`} />;
  return (
    <form action={action} data-keep-open>
      <FormError state={state} />
      <DialogBody>
        <PhotoPicker name={name} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className="label-sm">Full name</span><CheckedInput kind="name" label="Full name" name="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sara Abeywickrama" autoComplete="off" /></label>
          <label><span className="label-sm">Email (used to sign in)</span><CheckedInput kind="email" name="email" required placeholder="name@travelco.lk" autoComplete="off" /></label>
          <label><span className="label-sm">Contact number</span><PhoneInput /><span className="mt-1 block text-small text-ink-3">Customers use it to WhatsApp or call them.</span></label>
          <label><span className="label-sm">Role</span>
            <select name="role" defaultValue="SALES_PERSON" className="input">
              <option value="SALES_PERSON">Visa consultant</option>
              <option value="READ_ONLY">Read only</option>
              {roles.length > 0 && <optgroup label="Your saved roles">{roles.map((r) => <option key={r.id} value={`role:${r.id}`}>{r.name}</option>)}</optgroup>}
              <option value="ADMIN">Super Admin (full access)</option>
            </select>
          </label>
        </div>
        <label className="block"><span className="label-sm">Working hours</span>
          <select name="hours" defaultValue="weekdays-9-5" className="input">{hours.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <PasswordField />
        <SendOptions />
      </DialogBody>
      <DialogFooter left={<span className="text-small text-ink-3">Fine-tune access later on Permissions.</span>}>
        <DialogClose /><Submit className="btn-dialog-primary" pending="Creating…">Create account</Submit>
      </DialogFooter>
    </form>
  );
}

export function AddStaffDialog({ roles, hours = HOURS_OPTIONS }: { roles: { id: string; name: string }[]; hours?: [string, string][] }) {
  const [k, setK] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  return (
    <Dialog trigger={<>{mask("user-plus")}Add staff member</>} triggerClass="btn-primary btn-lg" width={640}
      title={done ? "Account created" : "Add staff member"} sub={done ? undefined : "Create their login now and send it to them. It takes under a minute."}
      onClose={() => { setK((x) => x + 1); setDone(null); }}>
      <AddStaffForm key={k} roles={roles} hours={hours} onDone={setDone} />
    </Dialog>
  );
}

// ---------- edit / reset / suspend ----------

export type StaffRow = {
  id: string; name: string; email: string; phone: string | null; photo: string | null; active: boolean; admin: boolean; self: boolean;
  workDays: number[]; workStart: string; workEnd: string;
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function EditStaffDialog({ user, open, onClose }: { user: StaffRow; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} width={600} title={user.self ? "Edit my profile" : `Edit ${user.name}`}>
      <ActionForm action={updateStaffForm} className="text-left">
        <input type="hidden" name="id" value={user.id} />
        <DialogBody>
          <PhotoPicker name={user.name} current={user.photo} />
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label-sm">Full name</span><CheckedInput kind="name" label="Full name" name="name" required defaultValue={user.name} /></label>
            <label><span className="label-sm">Email (used to sign in)</span><CheckedInput kind="email" name="email" required defaultValue={user.email} /></label>
            <label className="sm:col-span-2"><span className="label-sm">Contact number</span><PhoneInput defaultValue={user.phone} /><span className="mt-1 block text-small text-ink-3">Customers use it to WhatsApp or call.</span></label>
          </div>
          <div>
            <span className="label-sm">Working days</span>
            <div className="flex flex-wrap gap-3">
              {DAYS.map((d, i) => <label key={d} className="flex items-center gap-1.5 text-body"><Check name="workDays" value={String(i + 1)} defaultChecked={user.workDays.includes(i + 1)} />{d}</label>)}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label-sm">Starts</span><input name="workStart" type="time" defaultValue={user.workStart} className="input" /></label>
            <label><span className="label-sm">Ends</span><input name="workEnd" type="time" defaultValue={user.workEnd} className="input" /></label>
          </div>
        </DialogBody>
        <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">Save changes</Submit></DialogFooter>
      </ActionForm>
    </Dialog>
  );
}

function ResetForm({ user }: { user: StaffRow }) {
  const [state, action] = useActionState(resetPasswordForm, initialFormState as StaffFormState);
  if (state.creds) return <CredentialsView c={state.creds} title={`New password set. ${user.name.split(" ")[0]}'s old password no longer works.`} />;
  return (
    <form action={action} data-keep-open>
      <input type="hidden" name="id" value={user.id} />
      <FormError state={state} />
      <DialogBody>
        <PasswordField label="New password" />
        <SendOptions />
      </DialogBody>
      <DialogFooter><DialogClose /><Submit className="btn-dialog-primary" pending="Saving…">Set password</Submit></DialogFooter>
    </form>
  );
}

export function ResetPasswordDialog({ user, open, onClose }: { user: StaffRow; open: boolean; onClose: () => void }) {
  const [k, setK] = useState(0);
  return (
    <Dialog open={open} onClose={() => { onClose(); setK((x) => x + 1); }} width={600} title={`Reset ${user.name.split(" ")[0]}'s password`} sub="Give them a new password and send it to them.">
      <ResetForm key={k} user={user} />
    </Dialog>
  );
}

