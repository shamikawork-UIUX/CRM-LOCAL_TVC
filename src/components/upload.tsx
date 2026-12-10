"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

/** Click or drag-and-drop upload for one document. Refreshes the page when done. */
export function Upload({ documentId, label = "Upload", compact = false }: { documentId: string; label?: string; compact?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function send(file?: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("documentId", documentId);
    fd.set("file", file);
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    setBusy(false);
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "Upload failed");
    else router.refresh();
    if (input.current) input.current.value = "";
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files[0]); }}
      className={compact ? "" : `rounded-md border-2 border-dashed p-3 text-center text-body ${over ? "border-brand bg-brand/5" : "border-slate-300"}`}
    >
      <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,application/pdf,image/*" className="hidden" onChange={(e) => send(e.target.files?.[0])} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={compact ? "btn-outline btn-sm" : "btn-primary"}>
        {busy ? "Uploading…" : label}
      </button>
      {!compact && <span className="ml-2 text-small text-ink-3">or drop a file · PDF, JPG, PNG · max 15 MB</span>}
      {error && <p className="mt-1 text-small text-red-600">{error}</p>}
    </div>
  );
}
