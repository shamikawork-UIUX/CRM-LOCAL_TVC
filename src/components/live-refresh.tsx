"use client";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useEffect, useState } from "react";
import { Icon } from "./ui";

/**
 * Keeps the page current: refreshes quietly every 20 seconds while the tab is visible (never while
 * someone is typing or has a dialog open), when they come back to the tab, and on demand.
 */
export function LiveRefresh({ every = 20000, button = true }: { every?: number; button?: boolean }) {
  const router = useRouter();
  const [at, setAt] = useState(() => Date.now());
  const [spin, setSpin] = useState(false);
  const [, tick] = useState(0);
  const busy = () => {
    const a = document.activeElement;
    return !!document.querySelector("dialog[open]") || (!!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !!a.closest("form"));
  };
  const refresh = useCallback((manual = false) => {
    if (!manual && (document.visibilityState !== "visible" || busy())) return;
    if (manual) { setSpin(true); setTimeout(() => setSpin(false), 700); }
    startTransition(() => router.refresh());
    setAt(Date.now());
  }, [router]);
  useEffect(() => {
    const t = setInterval(() => refresh(), every);
    const clock = setInterval(() => tick((n) => n + 1), 10000);
    const back = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(t); clearInterval(clock); document.removeEventListener("visibilitychange", back); };
  }, [refresh, every]);
  if (!button) return null;
  const ago = Math.round((Date.now() - at) / 1000);
  const label = ago < 10 ? "Updated just now" : ago < 60 ? `Updated ${ago}s ago` : `Updated ${Math.round(ago / 60)} min ago`;
  return (
    <button type="button" data-tour="refresh" onClick={() => refresh(true)} title={`${label}. Click to refresh now.`} aria-label={`Refresh. ${label}`}
      className="flex h-9 items-center gap-2 rounded-md px-2 text-small text-ink-3 hover:bg-slate-100">
      <Icon name="refresh" size={18} className={spin ? "animate-spin" : ""} />
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
}

