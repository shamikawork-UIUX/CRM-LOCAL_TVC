"use client";
import { useState } from "react";
import { ActionForm, Dialog, DialogBody, DialogClose, DialogFooter, Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { suggestCode } from "@/lib/countries";
import { createCountryForm } from "../actions";

export function AddCountryDialog({ taken, processes }: { taken: string[]; processes: [string, string][] }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState<string | null>(null);
  return (
    <Dialog trigger="+ Add country" triggerClass="btn-primary" title="Add country" sub="Then set up the documents for its first visa type." width={560}>
      <ActionForm action={createCountryForm}>
        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><input name="name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. France" className="input" /></Field>
            <Field label="Code" hint={code === null && name ? "Filled in from the name. You can change it." : undefined}>
              <input name="code" required maxLength={3} value={code ?? suggestCode(name, taken)} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="FR" className="input uppercase placeholder:normal-case" />
            </Field>
            <div className="sm:col-span-2"><Field label="How the visa is processed">
              <select name="processType" className="input">{processes.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field></div>
            <Field label="Typical processing days"><input name="days" type="number" min={1} max={365} defaultValue={15} className="input" /></Field>
            <Field label="First visa type"><input name="visaType" defaultValue="Tourist" className="input" /></Field>
          </div>
        </DialogBody>
        <DialogFooter><DialogClose /><Submit className="btn-dialog-primary" pending="Adding…">Add and set up documents</Submit></DialogFooter>
      </ActionForm>
    </Dialog>
  );
}
