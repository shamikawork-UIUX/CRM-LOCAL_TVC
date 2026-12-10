"use client";
import { useEffect, useId, useRef, useState } from "react";
import { emailSuggestion, normalizeFor, passportExpiryWarning, problemFor, type FieldKind } from "@/lib/validate";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  kind: FieldKind;
  /** Used in messages, e.g. "Travel date is in the past." */
  label?: string;
  type?: string;
};

const TYPE: Partial<Record<FieldKind, string>> = { email: "email", dob: "date", expiry: "date", future: "date", url: "url" };
const MODE: Partial<Record<FieldKind, React.HTMLAttributes<HTMLInputElement>["inputMode"]>> = { email: "email", amount: "decimal", url: "url" };

/**
 * An input that checks itself with the shared rules (lib/validate.ts): a message appears under it
 * once you leave the field, and the form won't submit until it's fixed. Warnings (e.g. a passport
 * close to expiry) show in amber but don't block. Works controlled or uncontrolled.
 */
export function CheckedInput({ kind, label, className = "input", type, onBlur, onInvalid, onChange, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  const [touched, setTouched] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [suggest, setSuggest] = useState<string | null>(null);

  const check = () => {
    const el = ref.current;
    if (!el) return;
    const v = el.value;
    const dob = (el.form?.elements.namedItem("dob") as HTMLInputElement | null)?.value;
    // an earlier date that was already saved may stay (editing an old record)
    const unchanged = kind === "future" && rest.defaultValue !== undefined && v === String(rest.defaultValue);
    const p = v && !unchanged ? problemFor(kind, v, { dob, label }) : null;
    el.setCustomValidity(p ?? "");
    setProblem(p);
    setWarning(kind === "expiry" && !p ? passportExpiryWarning(v) : null);
    setSuggest(kind === "email" ? emailSuggestion(v) : null);
  };

  // controlled inputs (e.g. filled by the passport scan) re-check when their value changes
  useEffect(() => { check(); if (rest.value) setTouched(true); }, [rest.value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    // a later field (expiry) depends on an earlier one (date of birth)
    const recheck = () => setTimeout(check, 0);
    const reset = () => setTimeout(() => { setTouched(false); check(); }, 0);
    form.addEventListener("change", recheck);
    form.addEventListener("reset", reset);
    return () => { form.removeEventListener("change", recheck); form.removeEventListener("reset", reset); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const show = touched && problem;
  return (
    <>
      <input
        ref={ref}
        type={type ?? TYPE[kind] ?? "text"}
        inputMode={MODE[kind]}
        autoCapitalize={kind === "passport" ? "characters" : kind === "email" || kind === "url" || kind === "username" ? "none" : undefined}
        spellCheck={kind === "email" || kind === "passport" || kind === "url" || kind === "username" ? false : undefined}
        aria-invalid={show ? true : undefined}
        aria-describedby={show || warning || suggest ? `${id}-m` : undefined}
        className={`${className} ${kind === "passport" ? "uppercase" : ""} ${show ? "border-danger focus:ring-danger/20" : ""}`}
        onChange={(e) => { onChange?.(e); check(); }}
        onBlur={(e) => {
          // tidy what was typed (lower-case email, upper-case passport, single spaces in names)
          if (rest.value === undefined) { const n = normalizeFor(kind, e.target.value); if (n !== e.target.value) e.target.value = n; }
          check(); setTouched(true); onBlur?.(e);
        }}
        onInvalid={(e) => { check(); setTouched(true); onInvalid?.(e); }}
        {...rest}
      />
      {(show || warning || (touched && suggest)) && (
        <span id={`${id}-m`} role={show ? "alert" : undefined} className={`mt-1 block text-small ${show ? "text-danger" : "text-[#b54708]"}`}>
          {show ? problem : warning}
          {touched && suggest && rest.value === undefined && (
            <button type="button" className="ml-1.5 font-medium text-brand underline"
              onClick={() => { if (ref.current) { ref.current.value = suggest; check(); ref.current.focus(); } }}>
              Use {suggest}
            </button>
          )}
        </span>
      )}
    </>
  );
}
