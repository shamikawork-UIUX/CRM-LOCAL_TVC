"use client";
import { useEffect, useRef, useState } from "react";
import { monthsUntil, type PassportMrz } from "@/lib/mrz";
import type { ScanStage } from "@/lib/passport-scan";
import { dobProblem, nameProblem, passportExpiryProblem, passportNoProblem } from "@/lib/validate";

export type PassportFields = { fullName: string; passportNo: string; nationality: string; dob: string; passportExpiry: string };
type Existing = { id: string; fullName: string } | null;

const fmt = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z")) : "—");
const mask = (name: string, size = 20, cls = "") => <span aria-hidden className={`inline-block shrink-0 bg-current ${cls}`} style={{ width: size, height: size, maskImage: `url(/icons/${name}.svg)`, WebkitMaskImage: `url(/icons/${name}.svg)`, maskSize: "contain", maskRepeat: "no-repeat", maskPosition: "center" }} />;

const STAGES: { key: ScanStage[]; label: string }[] = [
  { key: ["loading", "locating"], label: "Finding the passport lines" },
  { key: ["reading"], label: "Reading the characters" },
  { key: ["checking"], label: "Checking the details" },
];

type State =
  | { kind: "idle" }
  | { kind: "scanning"; preview: string; stage: ScanStage; progress: number }
  | { kind: "review"; preview: string; result: PassportMrz; existing: Existing }
  | { kind: "applied"; preview: string; result: PassportMrz; count: number }
  | { kind: "failed"; preview: string; reason: string };

export function PassportScan({ onApply, onUndo, lookup }: {
  onApply: (f: PassportFields) => number;
  onUndo: () => void;
  lookup: (passportNo: string) => Promise<Existing>;
}) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [drag, setDrag] = useState(false);
  const run = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const preview = "preview" in state ? state.preview : null;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const start = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setState({ kind: "failed", preview: "", reason: "Please choose a photo or scan of the passport page (JPG or PNG). PDFs can't be read yet." }); return; }
    const id = ++run.current;
    const url = URL.createObjectURL(file);
    setState({ kind: "scanning", preview: url, stage: "loading", progress: 0.02 });
    const started = Date.now();
    try {
      const { scanPassport } = await import("@/lib/passport-scan");
      const result = await scanPassport(file, (p) => { if (run.current === id) setState((s) => (s.kind === "scanning" ? { ...s, ...p } : s)); });
      // Keep the scan on screen long enough to read what happened.
      await new Promise((r) => setTimeout(r, Math.max(0, 1200 - (Date.now() - started))));
      if (run.current !== id) return;
      if (!result) { setState({ kind: "failed", preview: url, reason: "We couldn't find the two lines of letters and <<< at the bottom of the page." }); return; }
      const existing = result.passportNo.valid ? await lookup(result.passportNo.value).catch(() => null) : null;
      if (run.current === id) setState({ kind: "review", preview: url, result, existing });
    } catch (e) {
      if (run.current === id) setState({ kind: "failed", preview: url, reason: e instanceof Error ? e.message : "Something went wrong while reading the image." });
    }
  };

  const reset = () => { run.current++; setState({ kind: "idle" }); if (input.current) input.current.value = ""; };
  const apply = (r: PassportMrz, p: string) => {
    const count = onApply({ fullName: r.fullName, passportNo: r.passportNo.value, nationality: r.nationality, dob: r.dob.value ?? "", passportExpiry: r.expiry.value ?? "" });
    setState({ kind: "applied", preview: p, result: r, count });
  };

  const picker = <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/heic" className="sr-only" onChange={(e) => start(e.target.files?.[0])} />;

  return (
    <div>
      <p className="sr-only" aria-live="polite">
        {state.kind === "scanning" ? `Scanning passport. ${STAGES.find((s) => s.key.includes(state.stage))?.label}.` : state.kind === "review" ? "Passport read. Check the details before using them." : state.kind === "applied" ? `${state.count} fields filled from the passport.` : state.kind === "failed" ? "The passport couldn't be read." : ""}
      </p>

      {state.kind === "idle" && (
        <label
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); start(e.dataTransfer.files?.[0]); }}
          className={`group flex cursor-pointer items-center gap-4 rounded-xl border-[1.5px] border-dashed p-4 transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand sm:p-5 ${drag ? "scale-[1.01] border-brand bg-brand-soft" : "border-line-strong/60 bg-white hover:border-brand hover:bg-brand-soft"}`}
        >
          {picker}
          <span className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand transition ${drag ? "motion-safe:animate-bounce" : "group-hover:scale-105"}`}>{mask("passport", 24)}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold text-ink">{drag ? "Drop to scan" : "Scan passport to fill in the details"}</span>
            <span className="mt-0.5 block text-small text-ink-2">Upload the photo page. We read the two lines at the bottom and fill in the name, passport number, nationality and dates.</span>
            <span className="mt-1.5 flex items-center gap-1.5 text-small text-ink-3">{mask("lock", 12)}Read on this device. The image isn&apos;t uploaded.</span>
          </span>
          <span className="btn-secondary btn-sm hidden shrink-0 sm:inline-flex">Choose image</span>
        </label>
      )}

      {state.kind === "scanning" && (
        <div className="overflow-hidden rounded-xl border border-line bg-white motion-safe:animate-[rise-in_200ms_ease-out]">
          <Viewer src={state.preview} scanning stage={state.stage} />
          <div className="space-y-3 p-4">
            <ol className="space-y-2">
              {STAGES.map((s, i) => {
                const cur = STAGES.findIndex((x) => x.key.includes(state.stage));
                const st = i < cur ? "done" : i === cur ? "active" : "todo";
                return (
                  <li key={s.label} className={`flex items-center gap-2.5 text-body ${st === "todo" ? "text-ink-3" : "text-ink"}`}>
                    <span className="flex size-5 items-center justify-center">
                      {st === "done" ? <span className="flex size-5 items-center justify-center rounded-full bg-success text-white motion-safe:animate-[pop_250ms_ease-out]">{mask("check", 12)}</span>
                        : st === "active" ? <span className="size-4 rounded-full border-2 border-brand/25 border-t-brand motion-safe:animate-spin" />
                        : <span className="size-2 rounded-full bg-[#d0d5dd]" />}
                    </span>
                    <span className={st === "active" ? "font-medium" : ""}>{s.label}</span>
                  </li>
                );
              })}
            </ol>
            <div className="flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#eaecf0]" role="progressbar" aria-label="Scan progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.progress * 100)}>
                <div className="h-full rounded-full bg-brand transition-[width] duration-300 ease-out" style={{ width: `${Math.round(state.progress * 100)}%` }} />
              </div>
              <span className="w-9 text-right text-small text-ink-3 tabular-nums">{Math.round(state.progress * 100)}%</span>
              <button type="button" onClick={reset} className="btn-ghost btn-sm">Cancel</button>
            </div>
            {state.stage === "loading" && <p className="text-small text-ink-3">The first scan loads the reader. This takes a few seconds once.</p>}
          </div>
        </div>
      )}

      {state.kind === "review" && <Review state={state} onUse={() => apply(state.result, state.preview)} onRetry={() => input.current?.click()} picker={picker} />}

      {state.kind === "applied" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#75e0a7] bg-[#e7ffe4] px-4 py-3 motion-safe:animate-[rise-in_250ms_ease-out]">
          {picker}
          <Thumb src={state.preview} />
          <span className="flex min-w-0 flex-1 items-start gap-2">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success text-white">{mask("check", 12)}</span>
            <span>
              <span className="block text-body font-semibold text-ink">Filled from passport</span>
              <span className="block text-small text-ink-2">{state.count} fields updated below. Edit anything that doesn&apos;t match the passport.</span>
            </span>
          </span>
          <span className="flex gap-2">
            <button type="button" onClick={() => { onUndo(); reset(); }} className="btn-ghost btn-sm">Undo</button>
            <button type="button" onClick={() => input.current?.click()} className="btn-secondary btn-sm">Scan another</button>
          </span>
        </div>
      )}

      {state.kind === "failed" && (
        <div role="alert" className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-4 motion-safe:animate-[shake_350ms_ease-in-out]">
          {picker}
          <div className="flex items-start gap-3">
            {state.preview ? <Thumb src={state.preview} /> : null}
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold text-[#b42318]">We couldn&apos;t read this passport</p>
              <p className="mt-0.5 text-small text-ink-2">{state.reason}</p>
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-small text-ink-2">
                <li>Photograph the whole photo page, including the two lines at the bottom</li>
                <li>Lay it flat in good light, without glare or fingers over the text</li>
                <li>Hold the camera straight so the lines aren&apos;t slanted</li>
              </ul>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto text-small text-ink-3">You can also type the details below.</span>
            <button type="button" onClick={reset} className="btn-ghost btn-sm">Dismiss</button>
            <button type="button" onClick={() => input.current?.click()} className="btn-secondary btn-sm">Try another image</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Thumb({ src }: { src: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="Passport image" className="h-11 w-16 shrink-0 rounded-md border border-line object-cover" />;
}

/** The passport image with the scanning overlay: sweep line, target corners and the MRZ zone. */
function Viewer({ src, scanning, stage }: { src: string; scanning?: boolean; stage?: ScanStage }) {
  const reading = stage === "reading" || stage === "checking";
  return (
    <div className="relative flex h-48 items-center justify-center overflow-hidden bg-[#101828] sm:h-56">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Passport being scanned" className={`max-h-full max-w-full object-contain transition duration-500 ${scanning ? "opacity-75" : ""}`} />
      {scanning && (
        <>
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(16,24,40,0.55))]" />
          {/* target corners */}
          {["top-3 left-3 border-t-2 border-l-2 rounded-tl-md", "top-3 right-3 border-t-2 border-r-2 rounded-tr-md", "bottom-3 left-3 border-b-2 border-l-2 rounded-bl-md", "bottom-3 right-3 border-b-2 border-r-2 rounded-br-md"].map((c) => (
            <span key={c} aria-hidden className={`absolute size-6 border-white/90 ${c}`} />
          ))}
          {/* machine-readable zone */}
          <span aria-hidden className={`absolute inset-x-6 bottom-5 h-[22%] rounded-md border-2 border-dashed transition-colors duration-500 ${reading ? "border-[#84caff] bg-[#84caff]/15 motion-safe:animate-pulse" : "border-white/40"}`} />
          {/* sweep */}
          <span aria-hidden className="absolute inset-x-0 top-0 h-full motion-safe:animate-[scan-sweep_1.8s_ease-in-out_infinite_alternate] motion-reduce:hidden">
            <span className="absolute inset-x-0 h-16 -translate-y-full bg-gradient-to-b from-transparent to-[#84caff]/25" />
            <span className="absolute inset-x-0 h-0.5 bg-[#84caff] shadow-[0_0_12px_2px_rgba(132,202,255,0.8)]" />
          </span>
          <span className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#101828]/80 px-3 py-1 text-small font-medium text-white">Scanning…</span>
        </>
      )}
    </div>
  );
}

function Review({ state, onUse, onRetry, picker }: { state: Extract<State, { kind: "review" }>; onUse: () => void; onRetry: () => void; picker: React.ReactNode }) {
  const r = state.result;
  const months = r.expiry.value ? monthsUntil(r.expiry.value) : null;
  // beyond the passport's own check digits: do the values make sense?
  const sense = {
    name: r.fullName ? nameProblem(r.fullName, "The name") : "No name was read.",
    passportNo: r.passportNo.value ? passportNoProblem(r.passportNo.value) : null,
    dob: r.dob.value ? dobProblem(r.dob.value) : null,
    expiry: r.expiry.value ? passportExpiryProblem(r.expiry.value, r.dob.value) : null,
  };
  const checks = [r.passportNo.valid, r.dob.valid, r.expiry.valid];
  const passed = checks.filter(Boolean).length;
  const rows: { label: string; value: string; ok: boolean | null }[] = [
    { label: "Full name", value: r.fullName, ok: sense.name ? false : null },
    { label: "Passport number", value: r.passportNo.value || "—", ok: r.passportNo.valid && !sense.passportNo },
    { label: "Nationality", value: r.nationality, ok: null },
    { label: "Date of birth", value: fmt(r.dob.value), ok: r.dob.valid && !!r.dob.value && !sense.dob },
    { label: "Sex", value: r.sex === "M" ? "Male" : r.sex === "F" ? "Female" : "Not specified", ok: null },
    { label: "Passport expiry", value: fmt(r.expiry.value), ok: r.expiry.valid && !!r.expiry.value && !sense.expiry },
  ];
  const useRef_ = useRef<HTMLButtonElement>(null);
  useEffect(() => { useRef_.current?.focus(); }, []);

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_4px_12px_-2px_rgba(16,24,40,0.08)] motion-safe:animate-[rise-in_250ms_ease-out]">
      {picker}
      <div className="flex items-start gap-3 border-b border-line bg-[#f2f4f7] p-4">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${r.allValid ? "bg-success" : "bg-[#dc8a0b]"} text-white`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            {r.allValid
              ? <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="24" className="motion-safe:animate-[draw_450ms_ease-out_150ms_both]" />
              : <path d="M12 7v6m0 4h.01" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />}
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-ink">{r.allValid ? "Passport read. Please confirm the details" : "Passport read, but some details need a check"}</p>
          <p className="text-small text-ink-2">{r.allValid ? `All ${checks.length} security checks passed. Compare with the passport, then use them.` : `${passed} of ${checks.length} checks passed. Compare the highlighted fields with the passport before using them.`}</p>
        </div>
        <Thumb src={state.preview} />
      </div>

      <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
        {rows.map((row, i) => (
          <div key={row.label} className={`rounded-lg px-2 py-1.5 motion-safe:animate-[rise-in_300ms_ease-out_both] ${row.ok === false ? "bg-[#fef3c7] ring-1 ring-[#ffe062]" : ""}`} style={{ animationDelay: `${120 + i * 70}ms` }}>
            <dt className="text-small text-ink-3">{row.label}</dt>
            <dd className="flex items-center justify-between gap-2 text-body font-medium text-ink">
              <span className="truncate">{row.value}</span>
              {row.ok === true && <span className="inline-flex shrink-0 items-center gap-1 text-small font-medium text-success">{mask("check", 12)}Verified</span>}
              {row.ok === false && <span className="shrink-0 text-small font-medium text-[#b45309]">Check this</span>}
            </dd>
          </div>
        ))}
      </dl>

      <div className="space-y-2 px-4">
        {Object.values(sense).filter(Boolean).map((m) => <Note key={m} tone="warn">{m} Correct it in the form after using these details.</Note>)}
        {months !== null && months < 0 && <Note tone="danger">This passport expired on {fmt(r.expiry.value)}. The customer needs a new passport before most visas can be lodged.</Note>}
        {months !== null && months >= 0 && months < 6 && <Note tone="warn">Expires in {months === 0 ? "under a month" : `${months} month${months === 1 ? "" : "s"}`}. Most countries need at least 6 months&apos; validity after travel.</Note>}
        {state.existing && <Note tone="info"><b className="font-semibold">{state.existing.fullName}</b> already has a profile with this passport. The application will be added to it.</Note>}
      </div>

      <p className="px-4 pt-3 text-small text-ink-3">Sex isn&apos;t stored. It&apos;s shown to help you match the passport.</p>
      <div className="flex flex-wrap items-center justify-end gap-3 p-4 pt-3">
        <button type="button" onClick={onRetry} className="btn-secondary">Scan again</button>
        <button ref={useRef_} type="button" onClick={onUse} className="btn-primary">Use these details</button>
      </div>
    </div>
  );
}

function Note({ tone, children }: { tone: "danger" | "warn" | "info"; children: React.ReactNode }) {
  const c = { danger: "border-[#fecdca] bg-[#fef3f2] text-[#b42318]", warn: "border-[#ffe062] bg-[#fef3c7] text-[#b45309]", info: "border-[#84caff] bg-[#ebf6ff] text-brand-dark" }[tone];
  return <p className={`rounded-lg border px-3 py-2 text-small ${c}`}>{children}</p>;
}
