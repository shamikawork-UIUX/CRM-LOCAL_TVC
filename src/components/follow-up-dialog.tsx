"use client";
import { useState } from "react";
import { format } from "date-fns";
import { ActionForm, Dialog, DialogBody, DialogClose, DialogFooter, Submit } from "@/components/client";
import { FOLLOW_UP_PRESETS, NOT_GOING_AHEAD_REASONS, followUpDate, type FollowUpPreset } from "@/lib/follow-up";
import type { FormState } from "@/lib/form-state";

type Props = {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  bookingId: string;
  name: string;
  /** "new": first time after the consultation. "update": logging a follow-up call. */
  mode: "new" | "update";
  marketing?: boolean;
  trigger: React.ReactNode;
  triggerClass?: string;
};

/** Pill-style radio: a real radio input, so it works with the keyboard and screen readers. */
function Choice({ name, value, checked, onChange, children }: { name: string; value: string; checked: boolean; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="cursor-pointer">
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} className="peer sr-only" />
      <span className="inline-flex h-10 items-center rounded-lg border border-[#d0d5dd] px-3.5 text-body text-ink-2 transition hover:bg-slate-50 peer-checked:border-brand peer-checked:bg-[#edf6ff] peer-checked:font-medium peer-checked:text-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/30">
        {children}
      </span>
    </label>
  );
}

export function FollowUpDialog({ action, bookingId, name, mode, marketing = false, trigger, triggerClass = "btn-secondary" }: Props) {
  const [reason, setReason] = useState("");
  const [when, setWhen] = useState<FollowUpPreset>("1m");
  const [picked, setPicked] = useState("");
  const today = format(new Date(), "yyyy-MM-dd");
  let preview = "";
  try { const d = followUpDate(when, picked || null); preview = d ? `You'll get a reminder on ${format(d, "EEEE d MMMM yyyy")}.` : ""; } catch { preview = ""; }
  const presets = Object.entries(FOLLOW_UP_PRESETS) as [FollowUpPreset, string][];
  return (
    <Dialog trigger={trigger} triggerClass={triggerClass} width={560}
      title={mode === "new" ? `${name} isn't going ahead` : `Follow-up with ${name}`}
      sub={mode === "new" ? "Keep their details so you can contact them again later." : "Record how the call went and when to try again."}>
      <ActionForm action={action}>
        <input type="hidden" name="id" value={bookingId} />
        <DialogBody>
          {mode === "new" && (
            <fieldset>
              <legend className="label">Reason</legend>
              <div className="flex flex-wrap gap-2">
                {NOT_GOING_AHEAD_REASONS.map((r) => <Choice key={r} name="reason" value={r} checked={reason === r} onChange={setReason}>{r}</Choice>)}
              </div>
            </fieldset>
          )}
          <label className="block">
            <span className="label">{mode === "new" ? "Notes (optional)" : "What happened? (optional)"}</span>
            <textarea maxLength={1000} name="note" rows={3} className="textarea" placeholder={mode === "new" ? "e.g. Wants to travel after their exams in May" : "e.g. Called, still saving. Try again after New Year."} />
          </label>
          <fieldset>
            <legend className="label">{mode === "new" ? "Follow up" : "Next follow-up"}</legend>
            <div className="flex flex-wrap gap-2">
              {presets.map(([k, label]) => (
                <Choice key={k} name="when" value={k} checked={when === k} onChange={(v) => setWhen(v as FollowUpPreset)}>
                  {k === "none" && mode === "update" ? "Close, no more follow-up" : label}
                </Choice>
              ))}
            </div>
            {when === "date" && <input type="date" name="date" min={today} required value={picked} onChange={(e) => setPicked(e.target.value)} aria-label="Follow-up date" className="input mt-3 max-w-[220px]" />}
            <p className="mt-2 min-h-5 text-small text-ink-3" aria-live="polite">
              {when === "none" ? (mode === "new" ? "Their details stay saved. They won't appear in your follow-up list." : "It leaves the follow-up list. The details stay saved.") : preview}
            </p>
          </fieldset>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3.5">
            <input type="checkbox" name="marketing" defaultChecked={marketing} className="mt-0.5 size-4 shrink-0 accent-[#0b6fd6]" />
            <span>
              <span className="block text-body font-medium text-ink">Customer agreed to marketing</span>
              <span className="block text-small text-ink-3">Only tick this if they said yes to hearing about offers and new destinations. They&apos;re added to the marketing list export.</span>
            </span>
          </label>
        </DialogBody>
        <DialogFooter>
          <DialogClose />
          <Submit className="btn-dialog-primary" disabled={mode === "new" && !reason}>{when === "none" ? (mode === "new" ? "Save" : "Close follow-up") : "Save follow-up"}</Submit>
        </DialogFooter>
      </ActionForm>
    </Dialog>
  );
}
