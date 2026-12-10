"use client";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { Check, Dialog, Toggle, useDialog } from "./client";
import { PassportScan, type PassportFields } from "./passport-scan";
import { findCustomerByPassport } from "@/app/(staff)/applications/wizard-actions";
import { PhoneInput } from "@/components/phone-input";
import { CheckedInput } from "./checked-input";

export type WizardData = {
  bookingId?: string;
  prefill: { fullName: string; email: string; phone: string; countryId: string | null; assignedToId: string | null };
  hasLogin: boolean;
  usernameSuggestion: string;
  countries: { id: string; name: string }[];
  visaTypes: { id: string; countryId: string; label: string; docs: { id: string; name: string; instructions: string | null; required: boolean }[] }[];
  library: { id: string; name: string; instructions: string | null }[];
  staff: { id: string; name: string }[];
};

const STEPS = ["1. Details", "2. Login", "3. Visa application"];
const genPassword = () => {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => a[n % a.length]).join("");
};

type WizardAction = (prev: FormState, fd: FormData) => Promise<FormState>;

function Body({ data, action }: { data: WizardData; action: WizardAction }) {
  const { close } = useDialog();
  const form = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [state, formAction, pending] = useActionState(action, initialFormState);
  // An error sends you back to the step that needs fixing.
  useEffect(() => {
    if (!state.error) return;
    if (/username|password/i.test(state.error)) setStep(1);
    else if (/date|passport|photo|picture|name|phone|email|nationality|birth|expir/i.test(state.error)) setStep(0);
  }, [state.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const [photo, setPhoto] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [method, setMethod] = useState<"link" | "password">("link");
  const [createApp, setCreateApp] = useState(true);
  const [countryId, setCountryId] = useState(data.prefill.countryId ?? "");
  const options = useMemo(() => (countryId ? data.visaTypes.filter((v) => v.countryId === countryId) : data.visaTypes), [countryId, data.visaTypes]);
  const [visaTypeId, setVisaTypeId] = useState(options[0]?.id ?? "");
  const visa = data.visaTypes.find((v) => v.id === visaTypeId);
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [extra, setExtra] = useState<string[]>([]);
  const [picker, setPicker] = useState(false);
  const selected = (visa?.docs.filter((d) => !unchecked.has(d.id)).length ?? 0) + extra.length;
  const [person, setPerson] = useState<PassportFields>({ fullName: data.prefill.fullName, passportNo: "", nationality: "", dob: "", passportExpiry: "" });
  const [beforeScan, setBeforeScan] = useState<PassportFields | null>(null);
  const [flashed, setFlashed] = useState<Set<keyof PassportFields>>(new Set());
  const set = (k: keyof PassportFields) => (e: React.ChangeEvent<HTMLInputElement>) => setPerson({ ...person, [k]: e.target.value });
  const glow = (k: keyof PassportFields) => (flashed.has(k) ? " motion-safe:animate-[field-fill_1.6s_ease-out]" : "");
  /** Fills only what the passport gave us, remembers the old values for Undo, and highlights what changed. */
  const applyPassport = (f: PassportFields) => {
    const changed = (Object.keys(f) as (keyof PassportFields)[]).filter((k) => f[k] && f[k] !== person[k]);
    setBeforeScan(person);
    setPerson({ ...person, ...Object.fromEntries(changed.map((k) => [k, f[k]])) });
    setFlashed(new Set(changed));
    setTimeout(() => setFlashed(new Set()), 1700);
    return changed.length;
  };

  /** Only moves on when the current step's fields are valid. */
  const next = () => {
    const fields = form.current?.querySelectorAll<HTMLInputElement>(`[data-step="${step}"] input, [data-step="${step}"] select`) ?? [];
    for (const f of fields) if (!f.reportValidity()) return;
    setStep(step + 1);
  };

  return (
    <form ref={form} className="flex flex-col gap-6 px-6 pb-6"
      onSubmit={(e) => { e.preventDefault(); if (pending) return; if (step < 2) { next(); return; } const fd = new FormData(e.currentTarget); startTransition(() => formAction(fd)); }}>
      {data.bookingId && <input type="hidden" name="bookingId" value={data.bookingId} />}
      <div className="flex gap-1.5">
        {STEPS.map((s, i) => (
          <div key={s} className="flex flex-1 flex-col gap-3">
            <div className={`h-2 rounded-[2px] ${i <= step ? "bg-brand" : "bg-[#f2f4f7]"}`} />
            <p className={`text-body ${i === step ? "font-semibold text-ink" : i < step ? "font-semibold text-ink" : "text-ink-3"}`}>{s}</p>
          </div>
        ))}
      </div>

      {/* 1. Details */}
      <div data-step="0" className={step === 0 ? "space-y-5" : "hidden"}>
        <PassportScan onApply={applyPassport} onUndo={() => { if (beforeScan) setPerson(beforeScan); setBeforeScan(null); }} lookup={findCustomerByPassport} />
        <div className="flex items-center gap-4 rounded-[10px] border border-[#eaecf0] p-4">
          <span className="flex size-[46px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#ebf6ff] text-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt="" className="size-full object-cover" /> : <span className="inline-block size-6 bg-current" style={{ maskImage: "url(/icons/user-circle.svg)", WebkitMaskImage: "url(/icons/user-circle.svg)", maskSize: "contain" }} />}
          </span>
          <span className="flex-1">
            <span className="block text-body font-semibold text-ink">Profile picture (optional)</span>
            <span className="block text-small text-ink-3">JPG or PNG, up to 5 MB</span>
          </span>
          <label className="cursor-pointer rounded-md bg-[#ebf6ff] px-2.5 py-1.5 text-small font-semibold text-brand hover:bg-[#dbeeff]">
            Upload photo
            <input type="file" name="photo" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; setPhoto(f ? URL.createObjectURL(f) : null); }} />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className="label-sm">Full name</span><CheckedInput kind="name" label="Full name" name="fullName" required value={person.fullName} onChange={set("fullName")} placeholder="e.g. Nimal Perera" autoComplete="off" className={"input" + glow("fullName")} /></label>
          <label><span className="label-sm">Email address</span><CheckedInput kind="email" name="email" defaultValue={data.prefill.email} placeholder="name@gmail.com" /></label>
          <label><span className="label-sm">Contact number</span><PhoneInput required defaultValue={data.prefill.phone} /></label>
          <label><span className="label-sm">Preferred destination</span>
            <select value={countryId} onChange={(e) => { setCountryId(e.target.value); const first = data.visaTypes.find((v) => !e.target.value || v.countryId === e.target.value); setVisaTypeId(first?.id ?? ""); setUnchecked(new Set()); }} className="input">
              <option value="">Not decided</option>
              {data.countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <fieldset className="space-y-3">
          <legend className="mb-3 flex w-full items-center justify-between text-body font-semibold text-ink">Passport details <span className="text-small font-normal text-ink-3">Optional · fill by scanning or typing</span></legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label-sm">Passport number</span><CheckedInput kind="passport" name="passportNo" value={person.passportNo} onChange={set("passportNo")} placeholder="e.g. N1234567" autoComplete="off" maxLength={12} className={"input placeholder:normal-case" + glow("passportNo")} /></label>
            <label><span className="label-sm">Nationality</span><CheckedInput kind="nationality" name="nationality" value={person.nationality} onChange={set("nationality")} placeholder="e.g. Sri Lankan" autoComplete="off" maxLength={60} className={"input" + glow("nationality")} /></label>
            <label><span className="label-sm">Date of birth</span><CheckedInput kind="dob" name="dob" max={new Date().toISOString().slice(0, 10)} value={person.dob} onChange={set("dob")} className={"input" + glow("dob")} /></label>
            <label><span className="label-sm">Passport expiry</span><CheckedInput kind="expiry" name="passportExpiry" value={person.passportExpiry} onChange={set("passportExpiry")} className={"input" + glow("passportExpiry")} /></label>
          </div>
        </fieldset>
        <div className="rounded-lg bg-[#e4f2ff] p-3 text-small font-medium text-brand">Customers cannot sign themselves up. You create the profile here and give them their login on the next step.</div>
      </div>

      {/* 2. Login */}
      <div data-step="1" className={step === 1 ? "space-y-4" : "hidden"}>
        {data.hasLogin && <div className="rounded-lg bg-[#e4f2ff] p-3 text-small font-medium text-brand">This customer already has a login. Choose a link to send them a fresh sign-in, or leave the password empty to keep their current one.</div>}
        <fieldset>
          <legend className="label-sm">How will the customer sign in?</legend>
          <input type="hidden" name="loginMethod" value={method} />
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["link", "Secure sign-in link", "Recommended. Send it on WhatsApp or email straight after this. They choose their own password; no password to share."],
              ["password", "Username and password", "You set a temporary password and share it with them."],
            ] as const).map(([k, t, d]) => (
              <label key={k} className={`cursor-pointer rounded-lg border p-3 ${method === k ? "border-brand bg-[#f5faff]" : "border-line hover:bg-slate-50"}`}>
                <span className="flex items-center gap-2 text-body font-medium text-ink">
                  <input type="radio" name="_method" checked={method === k} onChange={() => setMethod(k)} className="accent-[var(--color-brand)]" /> {t}
                </span>
                <span className="mt-1 block text-small text-ink-3">{d}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block"><span className="label-sm">Username</span>
          <CheckedInput kind="username" name="username" required={!data.hasLogin} defaultValue={data.usernameSuggestion} placeholder="e.g. tomasz.nowak" />
          <span className="mt-1 block text-small text-ink-3">They use this with their own password on later visits.</span>
        </label>
        {method === "password" && <>
          <div>
            <span className="label-sm">Temporary password</span>
            <div className="flex gap-2.5">
              <input name="password" required={!data.hasLogin} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" className="input" />
              <button type="button" onClick={() => setPassword(genPassword())} className="btn-secondary shrink-0">Generate</button>
            </div>
            <p className="mt-2 text-small text-ink-3">At least 8 characters. Stored encrypted; shown once more after you create the profile.</p>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#f2f4f7] px-2.5 py-3">
            <span className="text-body font-medium text-ink">Ask for a new password at first sign-in</span>
            <Toggle name="mustChange" defaultChecked />
          </div>
          <label className="flex items-center gap-2.5 text-body text-ink"><Check name="sendEmail" defaultChecked={!!data.prefill.email} /> Also email the login details · {data.prefill.email || "no email yet"}</label>
        </>}
        {method === "link" && <div className="rounded-lg bg-[#e4f2ff] p-3 text-small font-medium text-brand">After you create the application, a window opens with the link and <b className="font-semibold">WhatsApp</b>, <b className="font-semibold">Email</b> and <b className="font-semibold">Copy</b> buttons.</div>}
      </div>

      {/* 3. Visa application */}
      <div data-step="2" className={step === 2 ? "space-y-4" : "hidden"}>
        <div className="flex items-center justify-between rounded-lg bg-[#f9fafb] px-2.5 py-3">
          <span>
            <span className="block text-body font-medium text-ink">Create a visa application now</span>
            <span className="block text-small text-ink-3">You can also do this later from the customer&apos;s profile.</span>
          </span>
          <Toggle name="createApp" checked={createApp} onChange={setCreateApp} />
        </div>
        {createApp && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className="label-sm">Visa type</span>
                <select name="visaTypeId" required value={visaTypeId} onChange={(e) => { setVisaTypeId(e.target.value); setUnchecked(new Set()); }} className="input">
                  {options.length === 0 && <option value="">No templates for this destination</option>}
                  {options.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
              </label>
              <label><span className="label-sm">Assigned staff</span>
                <select name="assignedToId" defaultValue={data.prefill.assignedToId ?? ""} className="input">
                  <option value="">Select visa consultant</option>
                  {data.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            </div>
            <div className="flex justify-between text-small text-ink-3"><b>Documents the customer must upload</b><span>{selected} selected</span></div>
            <div className="grid gap-x-3 gap-y-6 py-2 sm:grid-cols-2">
              {visa?.docs.map((d) => (
                <label key={d.id} className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="flex items-center gap-[11px]">
                    <Check name="templateIds" value={d.id} checked={!unchecked.has(d.id)} onChange={(v) => { const s = new Set(unchecked); if (v) s.delete(d.id); else s.add(d.id); setUnchecked(s); }} />
                    <span>
                      <span className="block text-small font-semibold text-ink">{d.name}</span>
                      {d.instructions && <span className="line-clamp-1 block text-small text-ink-3">{d.instructions}</span>}
                    </span>
                  </span>
                  <span className={`inline-flex h-5 w-[62px] shrink-0 items-center justify-center rounded-xl text-small font-semibold ${d.required ? "bg-[#e4f2ff] text-brand" : "bg-[#e5e5e5] text-ink-3"}`}>{d.required ? "Required" : "Optional"}</span>
                </label>
              ))}
              {extra.map((id) => {
                const l = data.library.find((x) => x.id === id)!;
                return (
                  <label key={id} className="flex items-center gap-[11px]">
                    <Check name="libraryIds" value={id} checked onChange={() => setExtra(extra.filter((x) => x !== id))} />
                    <span><span className="block text-small font-semibold text-ink">{l.name}</span>{l.instructions && <span className="block text-small text-ink-3">{l.instructions}</span>}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-between text-body font-medium">
              <span className="text-ink-3">Add other documents from the library</span>
              <button type="button" onClick={() => setPicker(!picker)} className="text-brand underline">Add Document</button>
            </div>
            {picker && (
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-[#eaecf0] p-3">
                {data.library.filter((l) => !extra.includes(l.id) && !visa?.docs.some((d) => d.name === l.name)).map((l) => (
                  <button type="button" key={l.id} onClick={() => setExtra([...extra, l.id])} className="block w-full rounded px-2 py-1.5 text-left text-body hover:bg-slate-50">
                    <b className="font-semibold">{l.name}</b>{l.instructions && <span className="text-ink-3"> · {l.instructions}</span>}
                  </button>
                ))}
                {data.library.length === 0 && <p className="text-small text-ink-3">The document library is empty. Add documents in Settings → Document library.</p>}
              </div>
            )}
          </>
        )}
      </div>

      {state.error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3 py-2.5 text-body text-[#b42318]">
          <span aria-hidden className="mt-0.5 inline-block size-4 shrink-0 bg-current" style={{ maskImage: "url(/icons/alert.svg)", WebkitMaskImage: "url(/icons/alert.svg)", maskSize: "contain" }} />
          <span>{state.error}</span>
        </div>
      )}
      <div className="flex justify-end gap-3 border-t border-line pt-5">
        <button type="button" onClick={() => (step ? setStep(step - 1) : close())} className="btn-secondary min-w-[84px]">{step ? "Back" : "Cancel"}</button>
        {step < 2
          ? <button type="button" onClick={next} className="btn-primary min-w-[96px]">Continue</button>
          : <button type="submit" disabled={pending} className="btn-primary min-w-[96px]">{pending ? "Creating…" : "Create"}</button>}
      </div>
    </form>
  );
}

export function CreateApplicationWizard({ data, action, trigger, triggerClass }: { data: WizardData; action: WizardAction; trigger: React.ReactNode; triggerClass: string }) {
  return (
    <Dialog trigger={trigger} triggerClass={triggerClass} width={640} title="Create visa application" sub="We set up the profile, the login and the visa application in one go.">
      <Body data={data} action={action} />
    </Dialog>
  );
}
