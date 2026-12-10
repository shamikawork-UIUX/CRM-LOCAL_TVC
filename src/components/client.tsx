"use client";
import { useFormStatus } from "react-dom";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { initialFormState, type FormState } from "@/lib/form-state";

/** A select that submits its form as soon as the value changes. */
export function AutoSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

/** Pending state of an <ActionForm> (it submits through a transition, which useFormStatus doesn't see). */
const FormPending = createContext(false);

export function Submit({ children, className = "btn-primary", pending = "Saving…", disabled, name, value }: { children: React.ReactNode; className?: string; pending?: string; disabled?: boolean; name?: string; value?: string }) {
  const { pending: status } = useFormStatus();
  const inAction = useContext(FormPending);
  const p = status || inAction;
  return (
    <button type="submit" disabled={p || disabled} className={className} name={name} value={value}>
      {p ? pending : children}
    </button>
  );
}

export function ConfirmButton({ children, message, className = "btn-danger btn-sm" }: { children: React.ReactNode; message: string; className?: string }) {
  return (
    <button type="submit" className={className} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}

// ---------- dialog ----------

const DialogCtx = createContext<{ close: () => void }>({ close: () => {} });
export const useDialog = () => useContext(DialogCtx);

type DialogProps = {
  title: React.ReactNode;
  sub?: React.ReactNode;
  children: React.ReactNode;
  width?: number;
  /** Uncontrolled: a button that opens the dialog. */
  trigger?: React.ReactNode;
  triggerClass?: string;
  /** Controlled: open state owned by the parent (menus). */
  open?: boolean;
  onClose?: () => void;
  /** Uncontrolled: open once on first render (e.g. right after creating something). */
  autoOpen?: boolean;
};

/** Native <dialog> in the Figma style: 16px radius, 22px navy title, round close button. */
export function Dialog({ title, sub, children, width = 620, trigger, triggerClass = "btn-primary", open, onClose, autoOpen }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  const controlled = open !== undefined;
  useEffect(() => {
    const d = ref.current;
    if (!d || !controlled) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open, controlled]);
  useEffect(() => {
    if (!autoOpen || controlled) return;
    setMounted(true);
    requestAnimationFrame(() => { if (ref.current && !ref.current.open) ref.current.showModal(); });
  }, [autoOpen, controlled]);
  const close = () => { ref.current?.close(); };
  return (
    <>
      {trigger && <button type="button" className={triggerClass} onClick={() => { setMounted(true); requestAnimationFrame(() => ref.current?.showModal()); }}>{trigger}</button>}
      <dialog
        ref={ref}
        onClose={() => onClose?.()}
        onClick={(e) => { if (e.target === ref.current) close(); }}
        className="m-auto max-h-[92vh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-white p-0 text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_28px_rgba(0,0,0,0.13)] backdrop:bg-slate-900/30"
        style={{ maxWidth: width }}
      >
        {(mounted || controlled || !trigger) && (
          <DialogCtx.Provider value={{ close }}>
            <div className="space-y-1 p-6 pb-5">
              <div className="flex items-center gap-3">
                <h2 className="flex-1 text-title font-semibold text-ink">{title}</h2>
                <button type="button" aria-label="Close" onClick={close} className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#f2f4f7] text-ink-3 hover:bg-slate-200">
                  <span className="inline-block size-4 bg-current" style={{ maskImage: "url(/icons/close.svg)", WebkitMaskImage: "url(/icons/close.svg)", maskSize: "contain" }} />
                </button>
              </div>
              {sub && <div className="text-body text-ink-2">{sub}</div>}
            </div>
            {/* Plain forms close on submit; <ActionForm> closes itself only when the action succeeds. */}
            <div onSubmit={(e) => { if (!e.defaultPrevented && !(e.target as HTMLElement).hasAttribute("data-keep-open")) setTimeout(close, 0); }}>{children}</div>
          </DialogCtx.Provider>
        )}
      </dialog>
    </>
  );
}
export const DialogBody = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <div className={`space-y-5 px-6 pb-6 ${className}`}>{children}</div>;
export const DialogFooter = ({ children, left }: { children: React.ReactNode; left?: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-6 py-4">
    {left && <div className="mr-auto">{left}</div>}
    {children}
  </div>
);
export function DialogClose({ children = "Cancel" }: { children?: React.ReactNode }) {
  const { close } = useDialog();
  return <button type="button" className="btn-dialog" onClick={close}>{children}</button>;
}

// ---------- form controls ----------

/** 42×24 switch bound to a form field (value "on" when checked). */
export function Toggle({ name, defaultChecked, checked, onChange, label, disabled }: { name?: string; defaultChecked?: boolean; checked?: boolean; onChange?: (v: boolean) => void; label?: React.ReactNode; disabled?: boolean }) {
  return (
    <label className={`inline-flex items-center gap-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} role="switch" className="peer sr-only" />
      <span aria-hidden className="relative h-6 w-[42px] shrink-0 rounded-full bg-[#98a2b3] transition peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/30 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-[18px]" />
      {label && <span className="text-body text-ink-2">{label}</span>}
    </label>
  );
}

/** 17px blue checkbox from the document checklists. */
export function Check({ name, value, defaultChecked, checked, onChange }: { name?: string; value?: string; defaultChecked?: boolean; checked?: boolean; onChange?: (v: boolean) => void }) {
  return (
    <span className="relative inline-flex size-[17px] shrink-0">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} checked={checked} onChange={(e) => onChange?.(e.target.checked)}
        className="peer size-[17px] cursor-pointer appearance-none rounded-[3px] border border-[#d0d5dd] bg-white checked:border-brand checked:bg-brand" />
      <span className="pointer-events-none absolute inset-0 hidden bg-white peer-checked:block" style={{ maskImage: "url(/icons/check.svg)", WebkitMaskImage: "url(/icons/check.svg)", maskSize: "contain" }} />
    </span>
  );
}

/** Radio-based segmented control inside forms (Type: Leave / Personal / Other, Role, Can see). */
export function SegmentedInput({ name, options, value, defaultValue, onChange, size = "md" }: {
  name: string; options: { value: string; label: string }[]; value?: string; defaultValue?: string; onChange?: (v: string) => void; size?: "sm" | "md";
}) {
  const [v, setV] = useState(value ?? defaultValue ?? options[0]?.value);
  const cur = value ?? v;
  return (
    <div className={`flex rounded-lg bg-[#f2f4f7] p-[3px] ${size === "sm" ? "inline-flex" : "w-full"}`}>
      {options.map((o) => (
        <label key={o.value} className={`flex-1 cursor-pointer rounded-md text-center whitespace-nowrap ${size === "sm" ? "px-2.5 py-1 text-small" : "py-2 text-body"} ${cur === o.value ? "bg-white font-medium text-ink shadow-card" : "text-ink-2"}`}>
          <input type="radio" name={name} value={o.value} checked={cur === o.value} onChange={() => { setV(o.value); onChange?.(o.value); }} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

// ---------- copy ----------

/**
 * Copies text. The clipboard API only works on https or localhost, so on a plain http address
 * (e.g. the office network) it falls back to a hidden text box, placed inside any open dialog
 * because the rest of the page is inert while a dialog is open.
 */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back */ }
  }
  const host = (document.activeElement?.closest("dialog") ?? document.querySelector("dialog[open]") ?? document.body) as HTMLElement;
  const t = document.createElement("textarea");
  t.value = text; t.setAttribute("readonly", "");
  t.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
  host.appendChild(t);
  const before = document.activeElement as HTMLElement | null;
  t.focus(); t.select(); t.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  t.remove(); before?.focus?.();
  return ok;
}

/** Copy button: "Copy" → "Copied ✓" → "Copy again". Says so if the browser refused. */
export function CopyButton({ text, label = "Copy", className = "btn-secondary", onCopied }: { text: string; label?: string; className?: string; onCopied?: () => void }) {
  const [state, setState] = useState<"idle" | "done" | "again" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = async () => {
    const ok = await copyText(text);
    setState(ok ? "done" : "failed");
    if (ok) onCopied?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(ok ? "again" : "idle"), ok ? 2000 : 4000);
  };
  const shown = state === "done" ? "Copied ✓" : state === "again" ? "Copy again" : state === "failed" ? "Couldn't copy" : label;
  return (
    <button type="button" onClick={go} className={className} aria-live="polite"
      title={state === "failed" ? "Your browser blocked copying. Select the text and press Ctrl+C (⌘C on Mac)." : undefined}>
      {shown}
    </button>
  );
}

// ---------- menu ----------

/**
 * "•••" button with a small action menu. Items are rendered by the caller.
 * The menu floats above the page (fixed position), so tables and cards never crop it,
 * and it opens upwards when there isn't room below.
 */
export function Menu({ children, label = "More actions" }: { children: (close: () => void) => React.ReactNode; label?: string }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const open = !!pos;
  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const right = Math.max(8, innerWidth - r.right);
    const roomBelow = innerHeight - r.bottom;
    setPos(roomBelow < 260 && r.top > roomBelow ? { bottom: innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
  };
  useEffect(() => {
    if (!open) return;
    const close = () => setPos(null);
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); btn.current?.focus(); } };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    addEventListener("scroll", close, true);
    addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey);
      removeEventListener("scroll", close, true); removeEventListener("resize", close);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative inline-block">
      <button ref={btn} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? setPos(null) : place())} className="flex size-10 items-center justify-center rounded-lg border border-[#eaecf0] bg-white text-ink hover:bg-slate-50">
        <span className="inline-block size-4 bg-current" style={{ maskImage: "url(/icons/dots.svg)", WebkitMaskImage: "url(/icons/dots.svg)", maskSize: "contain" }} />
      </button>
      {pos && (
        <div role="menu" style={{ position: "fixed", ...pos }} className="z-50 w-[200px] overflow-hidden rounded-lg border border-[#eaecf0] bg-white py-1 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_28px_rgba(0,0,0,0.13)]">
          {children(() => setPos(null))}
        </div>
      )}
    </div>
  );
}
export function MenuItem({ children, onClick, danger, href, type = "button" }: { children: React.ReactNode; onClick?: () => void; danger?: boolean; href?: string; type?: "button" | "submit" }) {
  const cls = `block w-full px-3 py-2 text-left text-body hover:bg-slate-50 ${danger ? "text-danger" : "text-ink"}`;
  if (href) return <a role="menuitem" href={href} {...(href.startsWith("/api/") ? { target: "_blank", rel: "noreferrer" } : {})} className={cls} onClick={onClick}>{children}</a>;
  return <button role="menuitem" type={type} className={cls} onClick={onClick}>{children}</button>;
}

/** Popover anchored to its trigger (notifications, user menu, filters). */
export function Popover({ trigger, children, align = "right", width = 300, triggerClass = "" }: { trigger: React.ReactNode; children: React.ReactNode; align?: "left" | "right"; width?: number; triggerClass?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(!open)} className={triggerClass}>{trigger}</button>
      {open && (
        <div className={`absolute z-30 mt-2 rounded-[10px] border border-[#eaecf0] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_28px_rgba(0,0,0,0.13)] ${align === "right" ? "right-0" : "left-0"}`} style={{ width }}>
          {children}
        </div>
      )}
    </div>
  );
}

// ---------- forms with inline errors ----------

/**
 * A form whose server action returns FormState. Shows the error inline (the dialog stays open and
 * nothing typed is lost), and on success closes its dialog and optionally navigates.
 */
export function ActionForm({ action, children, className = "", inline = false, resetOnSuccess = false }: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
  /** Error sits in the flow of a page form instead of a dialog's padded body. */
  inline?: boolean;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const { close } = useDialog();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  // The clicked button's name/value (e.g. intent=new-role, delete=1) isn't passed on to the action by itself,
  // so it's copied into a hidden field on click. Enter-to-submit clicks the default button, so it's covered too.
  const submitter = useRef<HTMLInputElement>(null);
  const rememberSubmitter = (e: React.MouseEvent<HTMLFormElement>) => {
    const b = (e.target as HTMLElement).closest("button");
    if (!b || b.form !== form.current || (b.type !== "submit") || !submitter.current) return;
    submitter.current.name = b.name;
    submitter.current.value = b.value;
  };
  // The error stays until the person changes something, then gets out of the way.
  const [editedAfter, setEditedAfter] = useState(0);
  useEffect(() => {
    if (!state.n) return;
    if (state.ok) {
      close();
      // Cleared after a successful save (what React did by itself); never after an error, so nothing typed is lost.
      if (resetOnSuccess || form.current?.closest("dialog")) form.current?.reset();
      if (state.go) router.push(state.go);
    } else errorRef.current?.focus();
  }, [state.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    // Submitted through a transition instead of <form action>, because React 19 empties the fields after every
    // form action, errors included.
    <form ref={form} data-keep-open className={className} onClickCapture={rememberSubmitter} onInput={() => { if (state.error) setEditedAfter(state.n); }}
      onSubmit={(e) => { e.preventDefault(); if (pending) return; const fd = new FormData(e.currentTarget); startTransition(() => formAction(fd)); }}>
      <input ref={submitter} type="hidden" />
      {state.error && editedAfter !== state.n && (
        <div ref={errorRef} tabIndex={-1} role="alert" className={`col-span-full flex basis-full items-start gap-2.5 rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3 py-2.5 text-body text-[#b42318] outline-none motion-safe:animate-[shake_300ms_ease-in-out] ${inline ? "mb-3" : "mx-6 mb-4"}`}>
          <span aria-hidden className="mt-0.5 inline-block size-4 shrink-0 bg-current" style={{ maskImage: "url(/icons/alert.svg)", WebkitMaskImage: "url(/icons/alert.svg)", maskSize: "contain" }} />
          <span>{state.error}</span>
        </div>
      )}
      <FormPending.Provider value={pending}>{children}</FormPending.Provider>
    </form>
  );
}
