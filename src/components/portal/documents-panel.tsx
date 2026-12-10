"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";
import { UploadButton } from "./upload-button";

export type PanelDoc = {
  id: string; name: string; status: string; required: boolean;
  instructions: string | null; rejectionNote: string | null; dueAt: string | null; fileId: string | null;
  /** Upload a copy now and bring the original to the appointment. */
  original?: boolean;
};

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
function due(iso: string | null) {
  if (!iso) return null;
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5);
  if (days < 0) return { text: `Overdue since ${fmt(iso)}`, cls: "text-danger" };
  if (days <= 3) return { text: days === 0 ? "Due today" : `Due in ${days} day${days > 1 ? "s" : ""}`, cls: "text-[#b45309]" };
  return { text: `Due ${fmt(iso)}`, cls: "text-ink-3" };
}

function Glyph({ kind }: { kind: "todo" | "fix" | "checking" | "accepted" | "task" | "taskDone" }) {
  const map = {
    todo: ["bg-brand-soft text-brand", "upload"], fix: ["bg-[#fef3f2] text-danger", "alert"],
    checking: ["bg-[#fef3c7] text-[#b45309]", "clock"], accepted: ["bg-[#e7ffe4] text-success", "check"],
    task: ["bg-[#f2f4f7] text-ink-3", "check"], taskDone: ["bg-success text-white", "check"],
  } as const;
  const [cls, icon] = map[kind];
  return <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${cls}`}><Icon name={icon} size={15} /></span>;
}

/** Documents as a grouped list with a segmented control: To do · Submitted · Your tasks. */
export function DocumentsPanel({ appId, todo, submitted, tasks, title = "Documents" }: { title?: string; appId: string; todo: PanelDoc[]; submitted: PanelDoc[]; tasks: PanelDoc[] }) {
  const tabs = [
    { key: "todo", label: "To do", n: todo.length },
    { key: "submitted", label: "Submitted", n: submitted.length },
    ...(tasks.length ? [{ key: "tasks", label: "Your tasks", n: tasks.length }] : []),
  ];
  const [tab, setTab] = useState(todo.length ? "todo" : "submitted");
  const [ticked, setTicked] = useState<string[]>([]);
  const key = `self-done:${appId}`;
  useEffect(() => { try { setTicked(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch {} }, [key]);
  const tick = (id: string) => {
    const next = ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id];
    setTicked(next); localStorage.setItem(key, JSON.stringify(next));
  };

  const rows = tab === "todo" ? todo : tab === "submitted" ? submitted : tasks;

  return (
    <div className="pcard flex min-h-0 flex-col overflow-hidden">
      <div className="flex flex-col gap-2.5 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-heading font-semibold text-ink">{title}</h2>
        <div role="tablist" aria-label="Documents" className="flex rounded-lg bg-[#f2f4f7] p-0.5">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`flex h-7 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 sm:flex-none text-small font-medium whitespace-nowrap transition ${tab === t.key ? "bg-white text-ink" : "text-ink-3 hover:text-ink"}`}>
              {t.label}<span className={`tabular-nums ${tab === t.key ? "text-ink-3" : ""}`}>{t.n}</span>
            </button>
          ))}
        </div>
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto" role="tabpanel">
        {rows.length === 0 && (
          <li className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <span className="mb-3 flex size-10 items-center justify-center rounded-full bg-[#e7ffe4] text-success"><Icon name="check" size={18} /></span>
            <p className="text-body font-medium text-ink">{tab === "todo" ? "Nothing left to upload" : "Nothing here yet"}</p>
            <p className="text-small text-ink-3">{tab === "todo" ? "We'll let you know if we need anything else." : "Documents you upload will appear here."}</p>
          </li>
        )}
        {rows.map((d) => {
          const fix = d.status === "REJECTED";
          const done = ticked.includes(d.id);
          const kind = tab === "tasks" ? (done ? "taskDone" : "task") : fix ? "fix" : d.status === "UPLOADED" ? "checking" : d.status === "APPROVED" ? "accepted" : "todo";
          const dd = tab === "todo" ? due(d.dueAt) : null;
          return (
            <li key={d.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
              {tab === "tasks"
                ? <button type="button" onClick={() => tick(d.id)} aria-pressed={done} aria-label={`Mark ${d.name} done`} className="cursor-pointer"><Glyph kind={kind} /></button>
                : <Glyph kind={kind} />}
              <div className="min-w-0 flex-1">
                <p className={`truncate text-body font-medium ${done ? "text-ink-3 line-through" : "text-ink"}`}>{d.name}</p>
                {fix && d.rejectionNote ? <p className="text-small text-danger">{d.rejectionNote}</p>
                  : d.instructions ? <p className="line-clamp-2 text-small text-ink-3" title={d.instructions}>{d.instructions}</p> : null}
                {(dd || (!d.required && tab === "todo") || tab === "submitted") && (
                  <p className="text-small text-ink-3">
                    {tab === "submitted" ? (d.status === "APPROVED" ? <span className="text-success">Accepted</span> : <span className="text-[#b45309]">Being checked</span>) : null}
                    {dd && <span className={dd.cls}>{dd.text}</span>}
                    {!d.required && tab === "todo" && <span>{dd ? " · " : ""}Optional</span>}
                  </p>
                )}
                {d.original && tab !== "tasks" && <p className="text-small font-medium text-brand">Also bring the original to your appointment</p>}
              </div>
              {tab === "todo" && <UploadButton documentId={d.id} label={fix ? "Re-upload" : "Upload"} />}
              {tab === "submitted" && (
                <div className="flex shrink-0 items-center gap-1">
                  {d.fileId && <Link href={`/api/files/${d.fileId}`} target="_blank" className="flex h-8 items-center rounded-full px-3 text-small font-semibold text-brand hover:bg-[#f2f4f7]">View</Link>}
                  {d.status === "UPLOADED" && <UploadButton documentId={d.id} label="Replace" />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {tab === "tasks" && <p className="border-t border-line px-4 py-2.5 text-small text-ink-3">Tick these off as you go. Only you can see the ticks.</p>}
    </div>
  );
}
