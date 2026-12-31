"use client";
import { useState } from "react";

/** Password field with a button that shows or hides what was typed. */
export function PasswordInput() {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  return (
    <div>
      <label htmlFor="password" className="label-sm">Password</label>
      <div className="relative">
        <input id="password" name="password" type={show ? "text" : "password"} required autoComplete="current-password"
          autoCapitalize="none" spellCheck={false} className="input h-11 pr-12"
          onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))} />
        <button type="button" onClick={() => setShow(!show)} aria-label="Show password" aria-pressed={show} title={show ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-lg text-ink-3 hover:text-brand">
          <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {show && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
      {caps && <p role="status" className="mt-1.5 text-small text-danger">Caps Lock is on.</p>}
    </div>
  );
}
