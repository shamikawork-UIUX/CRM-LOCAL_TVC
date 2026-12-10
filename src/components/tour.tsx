"use client";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";

/** One stop of the guided tour. `target` is a [data-tour] value; leave it out for a centred card. */
export type TourStep = { target?: string; title: string; body: React.ReactNode };

/** Anything (a menu item, a help button) can restart the tour with this. */
export const startTour = () => window.dispatchEvent(new Event("tour:start"));

const PAD = 6;
const CARD_W = 340;

function visibleTarget(name?: string): HTMLElement | null {
  if (!name) return null;
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

/**
 * Guided tour: dims the page, highlights one part at a time and explains it.
 * Opens by itself the first time (`firstTime`), and again whenever startTour() is called.
 * Steps whose part isn't on screen for this person (e.g. a menu they can't access) are skipped.
 */
export function Tour({ steps, firstTime, onFinish, label = "Guided tour" }: { steps: TourStep[]; firstTime: boolean; onFinish: () => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<TourStep[]>([]);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vw, setVw] = useState(1024);
  const [vh, setVh] = useState(768);

  const begin = useCallback(() => {
    const usable = steps.filter((s) => !s.target || visibleTarget(s.target));
    if (!usable.length) return;
    setList(usable); setI(0); setOpen(true);
  }, [steps]);

  useEffect(() => {
    const t = firstTime ? setTimeout(begin, 600) : undefined; // after the page settles
    window.addEventListener("tour:start", begin);
    return () => { if (t) clearTimeout(t); window.removeEventListener("tour:start", begin); };
  }, [begin, firstTime]);

  const step = list[i];
  // Where the highlighted part is; follows scrolling and resizing.
  useLayoutEffect(() => {
    if (!open || !step) return;
    const el = visibleTarget(step.target);
    if (el) {
      // centre it unless it's already comfortably on screen (fixed bars at the top/bottom can hide the edges)
      const r = el.getBoundingClientRect();
      if (r.top < 80 || r.bottom > innerHeight - 100) el.scrollIntoView({ block: "center", inline: "nearest" });
    }
    const measure = () => { setVw(innerWidth); setVh(innerHeight); setRect(el ? el.getBoundingClientRect() : null); };
    measure();
    addEventListener("resize", measure); addEventListener("scroll", measure, true);
    return () => { removeEventListener("resize", measure); removeEventListener("scroll", measure, true); };
  }, [open, step]);

  const close = useCallback(() => { setOpen(false); onFinish(); }, [onFinish]);
  const next = useCallback(() => (i < list.length - 1 ? setI(i + 1) : close()), [i, list.length, close]);
  const back = useCallback(() => setI(Math.max(0, i - 1)), [i]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight" || e.key === "Enter") next();
      else if (e.key === "ArrowLeft") back();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, next, back, close]);

  if (!open || !step) return null;

  const w = Math.min(CARD_W, vw - 24);
  let style: React.CSSProperties;
  if (rect) {
    const below = rect.bottom + 12 + 220 < vh || rect.top < 240;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - w / 2), vw - w - 12);
    // beside a tall sidebar item on wide screens, otherwise above/below
    style = rect.width < 260 && rect.right + w + 24 < vw && rect.left < 260
      ? { left: rect.right + 16, top: Math.min(Math.max(12, rect.top - 8), vh - 240), width: w }
      : below ? { left, top: rect.bottom + 12, width: w } : { left, bottom: vh - rect.top + 12, width: w };
  } else style = { left: (vw - w) / 2, top: Math.max(24, vh / 2 - 150), width: w };

  const hole = rect && { x: rect.left - PAD, y: rect.top - PAD, w: rect.width + PAD * 2, h: rect.height + PAD * 2 };
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={label}>
      <svg className="absolute inset-0 h-full w-full" onClick={close} aria-hidden>
        <defs>
          <mask id="tour-hole">
            <rect width="100%" height="100%" fill="white" />
            {hole && <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx="10" fill="black" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgb(16 24 40 / 0.55)" mask="url(#tour-hole)" />
        {hole && <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx="10" fill="none" stroke="#0b6fd6" strokeWidth="2" />}
      </svg>
      <div style={style} className="absolute rounded-[14px] border border-line bg-white p-5">
        <p className="text-overline font-semibold tracking-wide text-brand uppercase">Step {i + 1} of {list.length}</p>
        <h2 className="mt-1 text-heading font-semibold text-ink">{step.title}</h2>
        <div className="mt-1.5 text-body text-ink-2">{step.body}</div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button type="button" onClick={close} className="text-body text-ink-3 hover:text-ink">Skip tour</button>
          <div className="flex gap-2">
            {i > 0 && <button type="button" onClick={back} className="btn-secondary h-9 px-4">Back</button>}
            <button type="button" onClick={next} autoFocus className="btn-primary h-9 px-4">{i === list.length - 1 ? "Finish" : "Next"}</button>
          </div>
        </div>
        <div className="mt-3 flex justify-center gap-1" aria-hidden>
          {list.map((_, k) => <span key={k} className={`h-1.5 rounded-full ${k === i ? "w-4 bg-brand" : "w-1.5 bg-[#d0d5dd]"}`} />)}
        </div>
      </div>
    </div>
  );
}
