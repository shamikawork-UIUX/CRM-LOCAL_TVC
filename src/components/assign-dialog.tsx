"use client";
import { useState } from "react";
import { Dialog, DialogClose, DialogFooter, Submit } from "./client";
import type { Eligibility } from "@/lib/availability";

export type Candidate = { id: string; name: string; line: string } & Eligibility;

const STATUS: Record<Candidate["status"], { label: string; cls: string }> = {
  ELIGIBLE: { label: "Eligible", cls: "bg-[#e7ffe4] text-success" },
  CONFLICT: { label: "Conflict", cls: "bg-[#ffe4e4] text-danger" },
  UNAVAILABLE: { label: "Unavailable", cls: "bg-[#ffe4e4] text-danger" },
  NOT_PERMITTED: { label: "Not permitted", cls: "bg-[#f2f4f7] text-ink-3" },
};
const AVATARS = ["bg-[#ebf6ff] text-brand", "bg-[#e7ffe4] text-success", "bg-[#fff6e6] text-ink", "bg-[#f4eeff] text-[#6941c6]"];
const ini = (n: string) => n.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

/** "Assign Visa Consultant": every staff member checked against hours, appointments, leave and permissions. */
export function AssignDialog({ action, id, candidates, sub, slot, currentId, kind, trigger, triggerClass }: {
  action: (fd: FormData) => Promise<void>;
  id: string;
  candidates: Candidate[];
  sub: string;
  slot: string | null;
  currentId: string | null;
  kind: "booking" | "application";
  trigger: React.ReactNode;
  triggerClass: string;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const chosen = candidates.find((c) => c.id === sel);
  return (
    <Dialog trigger={trigger} triggerClass={triggerClass} title="Assign Visa Consultant" width={620}
      sub={<><p>{sub}</p><p className="mt-2">Checked against permissions, working hours, appointments, unavailable periods and workload.</p></>}>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="assignedToId" value={sel ?? ""} />
        <div className="space-y-2 px-6 pb-5">
          {candidates.length === 0 && <p className="text-body text-ink-3">No active staff yet. Add one under Staff accounts.</p>}
          {candidates.map((c, i) => {
            const selected = c.id === sel;
            const blocked = c.status === "UNAVAILABLE" || c.status === "NOT_PERMITTED";
            const st = selected ? { label: "Selected", cls: "bg-[#ebf6ff] text-brand" } : c.id === currentId ? { label: "Current", cls: "bg-[#f2f4f7] text-ink-2" } : STATUS[c.status];
            return (
              <button type="button" key={c.id} disabled={blocked || c.id === currentId} onClick={() => setSel(c.id)}
                className={`w-full space-y-2.5 rounded-[10px] p-3 text-left ${selected ? "border-[1.5px] border-brand bg-[#ebf6ff]" : "border border-[#eaecf0] bg-[#f9fafb] hover:border-[#d0d5dd]"} disabled:cursor-not-allowed`}>
                <div className="flex items-center gap-2.5">
                  <span className={`flex size-[34px] shrink-0 items-center justify-center rounded-full text-small font-semibold ${AVATARS[i % AVATARS.length]}`}>{ini(c.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-ink">{c.name}</span>
                    <span className="block text-small leading-4 text-ink-3">{c.line}</span>
                  </span>
                  <span className={`rounded-[20px] px-2 py-[3px] text-small leading-4 font-semibold whitespace-nowrap ${st.cls}`}>{st.label}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {c.facts.map((f) => (
                    <span key={f.text} className="flex items-center gap-[5px] rounded-[5px] bg-white px-1.5 py-[3px] text-small text-ink-3">
                      <span className={`size-[5px] rounded-full ${f.ok ? "bg-success" : "bg-[#d92d20]"}`} />
                      {f.text}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
        {chosen && (
          <div className="px-6 pb-5">
            <div className="rounded-lg bg-[#e4f2ff] p-3 text-small">
              <p className="font-semibold text-brand">Review assignment</p>
              <p className="text-ink-3">
                {kind === "booking"
                  ? `${chosen.name} will receive the booking${slot ? ` on ${slot}` : ""} and it will leave the unassigned list.`
                  : `${chosen.name} will become responsible for this application and is notified straight away.`}
                {chosen.status === "CONFLICT" && " Heads up: this clashes with their schedule."}
              </p>
            </div>
          </div>
        )}
        <DialogFooter>
          <DialogClose />
          <Submit className="btn-dialog-primary w-[188px]" disabled={!sel} pending="Assigning…">Confirm assignment</Submit>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
