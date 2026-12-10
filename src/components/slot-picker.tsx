"use client";
import { addDays, addMonths, endOfMonth, format, isBefore, isSameDay, isSameMonth, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import { useEffect, useId, useMemo, useRef, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const toHHMM = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** "2026-12-15T10:30" → its parts, read as local time. */
function parse(v?: string | null) {
  const m = v?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return { day: null as Date | null, time: "" };
  return { day: new Date(+m[1], +m[2] - 1, +m[3]), time: `${m[4]}:${m[5]}` };
}

/**
 * Consultation date & time: a month calendar plus time slots, with Done to confirm.
 * Submits "YYYY-MM-DDTHH:mm" under `name` (same as a datetime-local field), so the server needs no change.
 */
export function SlotPicker({ name, label, defaultValue, required, openStart = "09:00", openEnd = "17:00", step = 30, hint, allowPast = false }: {
  name: string; label: React.ReactNode; defaultValue?: string | null; required?: boolean;
  /** First and last start times offered, and minutes between them. */
  openStart?: string; openEnd?: string; step?: number; hint?: React.ReactNode; allowPast?: boolean;
}) {
  const initial = parse(defaultValue);
  const [value, setValue] = useState(initial);          // confirmed
  const [draft, setDraft] = useState(initial);          // being picked
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(initial.day ?? new Date()));
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const guard = useRef<HTMLInputElement>(null);
  const today = startOfDay(new Date());

  const slots = useMemo(() => {
    const out: string[] = [];
    for (let t = toMin(openStart); t <= toMin(openEnd); t += step) out.push(toHHMM(t));
    // keep an existing booking's time even if it's off the grid
    if (initial.time && !out.includes(initial.time)) out.push(initial.time);
    return out.sort();
  }, [openStart, openEnd, step, initial.time]);

  const pastSlot = (d: Date | null, t: string) => {
    if (allowPast || !d || !isSameDay(d, today)) return false;
    const now = new Date();
    return toMin(t) <= now.getHours() * 60 + now.getMinutes();
  };
  const groups: [string, string[]][] = [
    ["Morning", slots.filter((t) => toMin(t) < 12 * 60)],
    ["Afternoon", slots.filter((t) => toMin(t) >= 12 * 60 && toMin(t) < 17 * 60)],
    ["Evening", slots.filter((t) => toMin(t) >= 17 * 60)],
  ].filter(([, l]) => (l as string[]).length) as [string, string[]][];

  const days = useMemo(() => {
    const first = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const last = endOfMonth(month);
    const out = Array.from({ length: 42 }, (_, i) => addDays(first, i));
    // drop a final week that's entirely next month
    return out.filter((_, i) => i < 35 || !isBefore(last, startOfDay(out[35])));
  }, [month]);

  const submitValue = value.day && value.time ? `${format(value.day, "yyyy-MM-dd")}T${value.time}` : "";
  const nice = (v: typeof value) => (v.day ? `${format(v.day, "EEE d MMM yyyy")}${v.time ? ` · ${v.time}` : ""}` : "");

  useEffect(() => { guard.current?.setCustomValidity(required && !submitValue ? "Choose a date and time." : ""); }, [required, submitValue]);

  function openPanel() { setDraft(value); setMonth(startOfMonth(value.day ?? new Date())); setOpen(true); }
  function cancel() { setDraft(value); setOpen(false); }
  function done() { setValue(draft); setOpen(false); }
  function clear() { const empty = { day: null, time: "" }; setDraft(empty); setValue(empty); }
  const pickDay = (d: Date) => setDraft({ day: d, time: draft.time && !pastSlot(d, draft.time) ? draft.time : "" });

  return (
    <div ref={box} className="relative block" onKeyDown={(e) => { if (open && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel(); } }}>
      <span id={`${id}-l`} className="label">{label}</span>
      <input type="hidden" name={name} value={submitValue} />
      {/* holds "required" so the browser stops the form and opens the picker */}
      <input ref={guard} tabIndex={-1} aria-hidden value={submitValue} onChange={() => {}} onInvalid={() => openPanel()} className="pointer-events-none absolute h-0 w-0 opacity-0" />
      <button type="button" aria-labelledby={`${id}-l`} aria-expanded={open} onClick={() => (open ? cancel() : openPanel())}
        className={`input flex items-center gap-2.5 text-left ${open ? "border-brand ring-2 ring-brand/15" : ""}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-ink-3"><rect x="3" y="5" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="1.8" /><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <span className={`flex-1 truncate ${submitValue ? "text-ink" : "text-ink-3"}`}>{submitValue ? nice(value) : "Choose a date and time"}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-ink-3 transition ${open ? "rotate-180" : ""}`}><path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {hint && !open && <span className="mt-1 block text-small text-ink-3">{hint}</span>}

      {open && (
        <div role="group" aria-label="Pick a date and time" className="mt-2 overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05),0_12px_24px_-6px_rgba(16,24,40,0.12)]">
          <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            {/* Calendar */}
            <div className="border-line p-4 sm:border-r">
              <div className="mb-3 flex items-center justify-between">
                <button type="button" aria-label="Previous month" disabled={!allowPast && !isBefore(startOfMonth(today), month)} onClick={() => setMonth(addMonths(month, -1))}
                  className="flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent">‹</button>
                <span className="text-body font-semibold text-ink">{format(month, "MMMM yyyy")}</span>
                <button type="button" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))} className="flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-slate-100">›</button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center">
                {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <span key={d} className="py-1 text-small font-medium text-ink-3">{d}</span>)}
                {days.map((d) => {
                  const off = !isSameMonth(d, month);
                  const past = !allowPast && isBefore(d, today);
                  const sel = draft.day && isSameDay(d, draft.day);
                  const now = isSameDay(d, today);
                  return (
                    <button key={d.toISOString()} type="button" disabled={past} onClick={() => { pickDay(d); if (off) setMonth(startOfMonth(d)); }}
                      aria-pressed={!!sel} aria-label={format(d, "EEEE d MMMM yyyy")}
                      className={`relative flex aspect-square items-center justify-center rounded-lg text-body transition
                        ${sel ? "bg-brand font-semibold text-white" : past ? "cursor-not-allowed text-ink-3/40" : off ? "text-ink-3 hover:bg-slate-100" : "text-ink hover:bg-brand-soft"}
                        ${now && !sel ? "font-semibold text-brand ring-1 ring-brand/40 ring-inset" : ""}`}>
                      {format(d, "d")}
                    </button>
                  );
                })}
              </div>
              <button type="button" onClick={() => { pickDay(today); setMonth(startOfMonth(today)); }} className="mt-3 text-small font-medium text-brand hover:underline">Today</button>
            </div>

            {/* Time slots */}
            <div className="border-t border-line p-4 sm:border-t-0">
              {!draft.day ? (
                <div className="flex h-full min-h-32 items-center justify-center text-center text-body text-ink-3">Pick a day to see the times.</div>
              ) : (
                <div className="space-y-3">
                  <p className="text-body font-semibold text-ink">{format(draft.day, "EEEE d MMMM")}</p>
                  {groups.map(([g, list]) => (
                    <div key={g}>
                      <p className="mb-1.5 text-overline font-semibold tracking-wide text-ink-3 uppercase">{g}</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {list.map((t) => {
                          const past = pastSlot(draft.day, t);
                          const sel = draft.time === t;
                          return (
                            <button key={t} type="button" disabled={past} aria-pressed={sel} onClick={() => setDraft({ ...draft, time: t })}
                              className={`h-9 rounded-lg border text-body transition ${sel ? "border-brand bg-brand font-semibold text-white" : past ? "cursor-not-allowed border-line text-ink-3/40 line-through" : "border-line text-ink hover:border-brand hover:bg-brand-soft hover:text-brand"}`}>
                              {t}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {groups.every(([, l]) => l.every((t) => pastSlot(draft.day, t))) && <p className="text-small text-ink-3">No times left today. Pick another day.</p>}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f9fafb] px-4 py-3">
            <span className="text-body text-ink-2">{draft.day ? (draft.time ? <><span className="text-ink-3">Selected: </span><span className="font-semibold text-ink">{nice(draft)}</span></> : "Now pick a time") : "Pick a day"}</span>
            <div className="flex gap-2">
              {(draft.day || value.day) && <button type="button" onClick={clear} className="btn-secondary h-9 px-3">Clear</button>}
              <button type="button" onClick={done} disabled={!draft.day || !draft.time} className="btn-primary h-9 px-5 disabled:opacity-50">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
