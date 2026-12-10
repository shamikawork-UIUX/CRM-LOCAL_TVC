"use client";
import { useEffect, useRef, useState } from "react";
import { formatPhone, normalizePhone, phoneProblem } from "@/lib/phone";

/**
 * Phone field: type digits only (e.g. 0775676565). It shows "+94 77 567 6565" as you type
 * and submits the clean form "+94775676565" under `name`. Anything that isn't a digit is ignored
 * (a leading + is allowed for numbers from other countries).
 */
export function PhoneInput({ name = "phone", defaultValue, required, className = "input", id, autoComplete = "tel", placeholder = "077 123 4567" }: {
  name?: string; defaultValue?: string | null; required?: boolean; className?: string; id?: string; autoComplete?: string; placeholder?: string;
}) {
  const [shown, setShown] = useState(() => formatPhone(defaultValue));
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const [touched, setTouched] = useState(false);
  const problem = shown.replace(/\D/g, "") ? phoneProblem(shown) : null;

  // put the cursor back after the same number of digits it was after before formatting
  useEffect(() => {
    const el = ref.current;
    if (!el || caret.current === null || document.activeElement !== el) return;
    let digits = caret.current, i = 0;
    while (i < shown.length && digits > 0) { if (/\d/.test(shown[i])) digits--; i++; }
    el.setSelectionRange(i, i);
    caret.current = null;
  }, [shown]);

  // the form was reset (e.g. after saving a dialog): go back to the starting value
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onReset = () => { setShown(formatPhone(defaultValue)); setTouched(false); };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultValue]);

  useEffect(() => { ref.current?.setCustomValidity(phoneProblem(shown) ?? ""); }, [shown]);

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    const pos = e.target.selectionStart ?? raw.length;
    let typedDigits = raw.slice(0, pos).replace(/\D/g, "").length;
    const plus = raw.trimStart().startsWith("+");
    let digits = raw.replace(/\D/g, "");
    // Backspace on a space: delete the digit before it instead of getting stuck
    if (raw.length < shown.length && digits === shown.replace(/\D/g, "") && typedDigits > 0) {
      digits = digits.slice(0, typedDigits - 1) + digits.slice(typedDigits);
      typedDigits -= 1;
    }
    if (!digits) { setShown(plus ? "+" : ""); return; }
    const next = formatPhone((plus ? "+" : "") + digits);
    // +94 added in front of a local number moves the cursor along too
    const added = Math.max(0, next.replace(/\D/g, "").length - digits.length);
    caret.current = typedDigits + added;
    setShown(next);
  }

  return (
    <>
      <input
        ref={ref} id={id} type="tel" inputMode="tel" autoComplete={autoComplete} required={required} placeholder={placeholder}
        value={shown} onChange={onChange} onBlur={() => { setShown(formatPhone(shown)); setTouched(true); }}
        onInvalid={(e) => { setTouched(true); (e.target as HTMLInputElement).setCustomValidity(phoneProblem(shown) ?? (required && !shown ? "Enter a phone number." : "")); }}
        aria-invalid={touched && problem ? true : undefined}
        maxLength={20} className={`${className} ${touched && problem ? "border-danger" : ""}`}
      />
      {touched && problem && <span role="alert" className="mt-1 block text-small text-danger">{problem}</span>}
      <input type="hidden" name={name} value={normalizePhone(shown)} />
    </>
  );
}
