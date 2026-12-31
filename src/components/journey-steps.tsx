"use client";
import { useEffect, useState } from "react";

const STEPS = [
  { name: "Book", text: "A customer asks for a consultation." },
  { name: "Consult", text: "A consultant meets them and records the outcome." },
  { name: "Documents", text: "The customer uploads documents for review." },
  { name: "Submit", text: "The application is sent for a decision." },
  { name: "Decision", text: "The result is shared and the passport handed over." },
];

/** The visa journey. It moves on by itself until the reader picks a step. */
export function JourneySteps() {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (picked || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 3000);
    return () => clearInterval(t);
  }, [picked]);
  return (
    <div>
      <div className="flex gap-2">
        {STEPS.map((s, i) => (
          <button key={s.name} type="button" aria-pressed={i === step} onClick={() => { setStep(i); setPicked(true); }}
            className="flex-1 cursor-pointer text-left focus-visible:!outline-white">
            <span className={`block h-1 rounded-full transition-colors ${i <= step ? "bg-[#ffb000]" : "bg-white/25"}`} />
            <span className={`mt-2 block text-small ${i === step ? "font-semibold text-white" : "text-white/70"}`}>{s.name}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-body text-white/85">{STEPS[step].text}</p>
    </div>
  );
}
