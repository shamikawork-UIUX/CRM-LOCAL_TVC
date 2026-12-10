"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

type State = { k: "idle" } | { k: "sending"; pct: number } | { k: "done" } | { k: "error"; msg: string };

/**
 * Compact upload control for a list row. On iPhone/Android the file picker already offers
 * Take Photo / Photo Library / Files, so one button covers everything. Shows progress inline.
 */
export function UploadButton({ documentId, label = "Upload", onState }: { documentId: string; label?: string; onState?: (s: State) => void }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [st, setSt] = useState<State>({ k: "idle" });
  const set = (s: State) => { setSt(s); onState?.(s); };

  function send(file?: File | null) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) return set({ k: "error", msg: "Larger than 15 MB" });
    const fd = new FormData();
    fd.set("documentId", documentId);
    fd.set("file", file);
    const x = new XMLHttpRequest();
    x.open("POST", "/api/files/upload");
    x.upload.onprogress = (e) => e.lengthComputable && set({ k: "sending", pct: Math.round((e.loaded / e.total) * 100) });
    x.onload = () => {
      if (x.status < 300) { set({ k: "done" }); setTimeout(() => router.refresh(), 700); return; }
      let msg = "Upload failed";
      try { msg = JSON.parse(x.responseText).error ?? msg; } catch {}
      set({ k: "error", msg });
    };
    x.onerror = () => set({ k: "error", msg: "No connection" });
    set({ k: "sending", pct: 0 });
    x.send(fd);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="flex shrink-0 flex-col items-end"
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); send(e.dataTransfer.files[0]); }}>
      <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,application/pdf,image/*" className="hidden" onChange={(e) => send(e.target.files?.[0])} />
      {st.k === "sending" ? (
        <span className="flex h-8 min-w-[76px] items-center justify-center gap-2 rounded-full bg-[#f2f4f7] px-3 text-small font-semibold text-ink-2 tabular-nums" aria-live="polite">
          <svg viewBox="0 0 20 20" className="size-4 -rotate-90"><circle cx="10" cy="10" r="8" fill="none" stroke="#eaecf0" strokeWidth="2.5" /><circle cx="10" cy="10" r="8" fill="none" stroke="#0b6fd6" strokeWidth="2.5" strokeDasharray="50.3" strokeDashoffset={50.3 * (1 - st.pct / 100)} strokeLinecap="round" /></svg>
          {st.pct}%
        </span>
      ) : st.k === "done" ? (
        <span className="flex h-8 min-w-[76px] items-center justify-center gap-1 rounded-full bg-[#e7ffe4] px-3 text-small font-semibold text-success" aria-live="polite">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>Done
        </span>
      ) : (
        <button type="button" onClick={() => input.current?.click()}
          className="h-8 min-w-[76px] cursor-pointer rounded-full bg-[#f2f4f7] px-4 text-small font-semibold text-brand transition hover:bg-[#eaecf0]">
          {st.k === "error" ? "Retry" : label}
        </button>
      )}
      {st.k === "error" && <span role="alert" className="mt-1 text-small text-danger">{st.msg}</span>}
    </div>
  );
}
