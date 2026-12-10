"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionForm, Check, Dialog, DialogBody, DialogClose, DialogFooter, Menu, MenuItem, SegmentedInput, Submit, useDialog } from "@/components/client";
import { approveDoc, markNotNeeded, reopenDoc, returnDoc, sendReminder, updateStatus } from "../actions";
import { describeCurrent, NEXT_HELP, nextStatuses, STATUS_LABEL, type CurrentStatus, type VisaStatus } from "@/lib/status-flow";

// ---------- Update visa status ----------

/** "Update status" button in the page header. Offers only the valid next steps from the current status. */
export function StatusDialog({ id, current, resume, message, note, primary = true }: { id: string; current: CurrentStatus; resume: CurrentStatus; message: string | null; note: string | null; primary?: boolean }) {
  const options = nextStatuses(current, resume);
  const [status, setStatus] = useState<string>("");
  if (options.length === 0) return null;
  return (
    <Dialog title="Update visa status" sub={<>Now: <b className="font-semibold text-ink">{current ? STATUS_LABEL[current] : "Collecting documents"}</b> · {describeCurrent(current)}</>} trigger="Update status" triggerClass={primary ? "btn-primary" : "btn-secondary"} width={560}>
      <ActionForm action={updateStatus}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="status" value={status} />
        <DialogBody>
          <fieldset>
            <legend className="mb-2.5 text-body font-semibold text-ink">Move to</legend>
            <div className="space-y-2">
              {options.map((s) => (
                <label key={s} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${status === s ? "border-brand bg-brand-soft" : "border-slate-200 hover:bg-slate-50"}`}>
                  <input type="radio" name="_pick" value={s} checked={status === s} onChange={() => setStatus(s)} className="mt-0.5 accent-[var(--color-brand)]" />
                  <span>
                    <span className="block text-body font-medium text-ink">{s === resume && current === "ON_HOLD" ? `Resume: ${STATUS_LABEL[s]}` : STATUS_LABEL[s]}</span>
                    <span className="block text-small text-ink-3">{NEXT_HELP[s]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="label">Message for the customer</span>
            <textarea maxLength={2000} name="customerMessage" rows={3} defaultValue={message ?? ""} placeholder="Shown on their progress page and emailed to them" className="textarea" />
          </label>
          <label className="block">
            <span className="label">Internal note <span className="font-normal text-ink-3">· optional, staff only</span></span>
            <textarea maxLength={2000} name="internalNote" rows={2} defaultValue={note ?? ""} className="textarea" />
          </label>
        </DialogBody>
        <DialogFooter>
          <DialogClose />
          <Submit className="btn-dialog-primary" disabled={!status}>{status ? `Mark ${STATUS_LABEL[status as VisaStatus].toLowerCase()}` : "Save"}</Submit>
        </DialogFooter>
      </ActionForm>
    </Dialog>
  );
}

/** Overflow menu on the application header: rare and destructive actions. */
export function AppMoreMenu({ id, label, closed, canStatus, withdraw, reopen }: { id: string; label: string; closed: boolean; canStatus: boolean; withdraw: (fd: FormData) => Promise<void>; reopen: (fd: FormData) => Promise<void> }) {
  if (!canStatus) return null;
  return (
    <Menu label="More actions">
      {() => closed ? (
        <form action={reopen}><input type="hidden" name="id" value={id} /><MenuItem type="submit">Reopen application</MenuItem></form>
      ) : (
        <form action={withdraw} onSubmit={(e) => { if (!confirm(`Withdraw ${label}? It stops delay alerts and reminders.`)) e.preventDefault(); }}>
          <input type="hidden" name="id" value={id} /><MenuItem type="submit" danger>Withdraw application</MenuItem>
        </form>
      )}
    </Menu>
  );
}

// ---------- Document row actions ----------

export type DocRow = {
  id: string;
  name: string;
  status: string;
  fileId: string | null;
  fileName: string | null;
  customerFirst: string;
};

function UploadBody({ doc }: { doc: DocRow }) {
  const router = useRouter();
  const { close } = useDialog();
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("Hard copy at the office");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("documentId", doc.id);
    fd.set("file", file);
    fd.set("source", source);
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    setBusy(false);
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? "Upload failed");
    close();
    router.refresh();
  };
  return (
    <>
      <DialogBody>
        <div>
          <span className="label-sm">Where did this copy come from?</span>
          <SegmentedInput name="sourcePick" value={source} onChange={setSource} options={["Hard copy at the office", "Sent by email", "WhatsApp"].map((v) => ({ value: v, label: v }))} />
        </div>
        <label className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] border-2 border-dashed p-6 text-center ${file ? "border-brand bg-[#ebf6ff]" : "border-[#d0d5dd] hover:border-brand"}`}>
          <span className="text-body font-semibold text-ink">{file ? file.name : "Choose a file"}</span>
          <span className="text-small text-ink-3">PDF, JPG or PNG · up to 15 MB</span>
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,.heic,application/pdf,image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <p className="text-small text-ink-3">Files you upload count as approved. {doc.customerFirst} is notified.</p>
        {error && <p className="text-small text-danger">{error}</p>}
      </DialogBody>
      <DialogFooter><DialogClose /><button type="button" disabled={!file || busy} onClick={send} className="btn-dialog-primary">{busy ? "Uploading…" : "Upload"}</button></DialogFooter>
    </>
  );
}

function Hidden({ doc }: { doc: DocRow }) {
  return <input type="hidden" name="docId" value={doc.id} />;
}

export function DocActions({ doc, appId, can }: { doc: DocRow; appId: string; can: { approve: boolean; ret: boolean; upload: boolean; review: boolean } }) {
  const [open, setOpen] = useState<null | "approve" | "upload" | "reopen" | "return">(null);
  const close = () => setOpen(null);
  const submitted = doc.status === "UPLOADED";
  const approved = doc.status === "APPROVED";
  const waiting = doc.status === "REQUESTED" || doc.status === "REJECTED" || doc.status === "NOT_REQUESTED";
  const fileBox = doc.fileName && <div className="rounded-lg bg-[#f9fafb] px-3 py-2.5 text-small text-ink">{doc.fileName}</div>;

  return (
    <div className="flex items-center gap-2.5">
      {submitted && can.approve && <button type="button" onClick={() => setOpen("approve")} className="h-10 w-[75px] rounded-md bg-success text-body font-medium text-white hover:bg-[#067647]">Approve</button>}
      {!submitted && doc.fileId && <a href={`/api/files/${doc.fileId}`} target="_blank" rel="noreferrer" className="flex h-10 w-[75px] items-center justify-center rounded-md border border-[#eaecf0] text-body font-medium text-ink hover:bg-slate-50">Open</a>}
      {!submitted && !doc.fileId && waiting && can.upload && <button type="button" onClick={() => setOpen("upload")} className="h-10 w-[75px] rounded-md border-[1.5px] border-brand text-body font-medium text-brand hover:bg-[#ebf6ff]">Upload</button>}
      {!submitted && !doc.fileId && !(waiting && can.upload) && <span className="w-[75px]" />}
      <Menu>
        {(done) => (
          <>
            {doc.fileId && <MenuItem href={`/api/files/${doc.fileId}`}>Open file</MenuItem>}
            {can.upload && <MenuItem onClick={() => { done(); setOpen("upload"); }}>{doc.fileId ? "Replace file" : "Upload on behalf"}</MenuItem>}
            {approved && can.review && <MenuItem onClick={() => { done(); setOpen("reopen"); }}>Reopen for review</MenuItem>}
            {(submitted || approved) && can.ret && <MenuItem onClick={() => { done(); setOpen("return"); }}>Return to customer</MenuItem>}
            {waiting && can.review && (
              <form action={sendReminder}><input type="hidden" name="id" value={appId} /><Hidden doc={doc} /><MenuItem type="submit">Send Reminder</MenuItem></form>
            )}
            {waiting && can.review && (
              <form action={markNotNeeded}><Hidden doc={doc} /><MenuItem type="submit" danger>Mark not needed</MenuItem></form>
            )}
          </>
        )}
      </Menu>

      <Dialog open={open === "approve"} onClose={close} width={494} title={`Approve ${doc.name}?`}
        sub={<span className="text-body leading-5">{doc.customerFirst} will see this document as approved on the website. If this was a mistake you can undo it right after, or reopen it for review later.</span>}>
        <form action={approveDoc}>
          <Hidden doc={doc} />
          {fileBox && <div className="px-6 pb-4">{fileBox}</div>}
          <div className="flex justify-end gap-2.5 px-6 pb-6"><DialogClose /><Submit className="btn-dialog-primary bg-success hover:bg-[#067647]">Approve</Submit></div>
        </form>
      </Dialog>

      <Dialog open={open === "upload"} onClose={close} width={520} title={`Upload ${doc.name}`} sub="Upload a copy on the customer's behalf.">
        {open === "upload" && <UploadBody doc={doc} />}
      </Dialog>

      <Dialog open={open === "reopen"} onClose={close} width={494} title={`Reopen ${doc.name}?`} sub={<span className="text-body leading-5">It goes back to “Submitted” so it can be checked again. The customer still sees it as under review.</span>}>
        <form action={reopenDoc}>
          <Hidden doc={doc} />
          <DialogBody><label className="block"><span className="label-sm">Reason (optional, staff only)</span><input name="note" className="input" placeholder="e.g. Embassy asked for a newer statement" /></label></DialogBody>
          <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">Reopen</Submit></DialogFooter>
        </form>
      </Dialog>

      <Dialog open={open === "return"} onClose={close} width={520} title={`Return ${doc.name}?`} sub={<span className="text-body leading-5">{doc.customerFirst} is emailed straight away and asked to upload it again.</span>}>
        <form action={returnDoc}>
          <Hidden doc={doc} />
          <DialogBody>
            {fileBox}
            <label className="block"><span className="label-sm">What needs fixing? (the customer sees this)</span>
              <textarea maxLength={1000} name="note" required rows={3} className="textarea" placeholder="e.g. The background must be white." />
            </label>
          </DialogBody>
          <DialogFooter><DialogClose /><Submit className="btn-dialog-danger">Return to customer</Submit></DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}

// ---------- Assign / request documents ----------

export function AssignDocuments({ action, appId, library, outstanding, triggerClass }: {
  action: (fd: FormData) => Promise<void>;
  appId: string;
  library: { id: string; name: string; instructions: string | null; customer: string | null }[];
  outstanding: { id: string; name: string }[];
  triggerClass: string;
}) {
  const [tab, setTab] = useState<"library" | "request">(library.length ? "library" : "request");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  return (
    <Dialog trigger="Assign document" triggerClass={triggerClass} width={620} title="Assign documents" sub="Add documents from the library, or ask the customer for the ones still outstanding.">
      <div className="px-6 pb-4">
        <SegmentedInput name="mode" value={tab} onChange={(v) => setTab(v as "library" | "request")} options={[{ value: "library", label: "Add from library" }, { value: "request", label: `Request outstanding (${outstanding.length})` }]} />
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={appId} />
        {tab === "library" ? (
          <DialogBody>
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {library.length === 0 && <p className="text-body text-ink-3">Everything in the library is already on this checklist. Add new documents under Settings → Document library, or name a one-off below.</p>}
              {library.map((l) => (
                <label key={l.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
                  <Check name="libraryIds" value={l.id} checked={picked.has(l.id)} onChange={(v) => { const s = new Set(picked); if (v) s.add(l.id); else s.delete(l.id); setPicked(s); }} />
                  <span className="min-w-0">
                    <span className="block text-body font-semibold text-ink">{l.name}{l.customer && <span className="ml-2 text-small font-medium text-brand">{l.customer}</span>}</span>
                    {l.instructions && <span className="block truncate text-small text-ink-3">{l.instructions}</span>}
                  </span>
                </label>
              ))}
            </div>
            <label className="block"><span className="label-sm">Or a one-off document</span><input name="name" className="input" placeholder="e.g. Letter from employer" /></label>
            <label className="flex items-center gap-2.5 text-body text-ink"><Check name="request" defaultChecked /> Ask the customer for them now (one email)</label>
          </DialogBody>
        ) : (
          <DialogBody>
            {outstanding.length === 0 ? <p className="text-body text-ink-3">Nothing outstanding — every document has been requested or received.</p> : (
              <div className="space-y-1">
                {outstanding.map((d) => <label key={d.id} className="flex items-center gap-3 px-2 py-1.5 text-body font-medium text-ink"><Check name="docIds" value={d.id} defaultChecked />{d.name}</label>)}
              </div>
            )}
            <input type="hidden" name="__request" value="1" />
            <label className="block"><span className="label-sm">Message to the customer (optional)</span><textarea maxLength={2000} name="message" rows={3} className="textarea" placeholder="Anything they should know before uploading" /></label>
          </DialogBody>
        )}
        <DialogFooter><DialogClose /><Submit className="btn-dialog-primary" pending="Sending…">{tab === "library" ? "Add documents" : "Send request"}</Submit></DialogFooter>
      </form>
    </Dialog>
  );
}
