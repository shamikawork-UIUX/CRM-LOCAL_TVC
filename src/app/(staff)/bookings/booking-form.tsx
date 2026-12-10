import type { Booking, Country } from "@prisma/client";
import { Field, toInputDate, toInputDateTime } from "@/components/ui";
import { ActionForm, DialogBody, DialogClose, DialogFooter, Submit } from "@/components/client";
import { CheckedInput } from "@/components/checked-input";
import type { FormState } from "@/lib/form-state";
import { CONSULT_TYPE } from "@/lib/labels";
import { PhoneInput } from "@/components/phone-input";
import { SlotPicker } from "@/components/slot-picker";

const SOURCES = { PHONE: "Phone", WALK_IN: "Walk-in", WHATSAPP: "WhatsApp", EMAIL: "Email", WEB_FORM: "Website" };

/** Fields shared by "New booking" and "Edit booking" dialogs. */
export function BookingForm({ action, countries, b, submit }: { action: (prev: FormState, fd: FormData) => Promise<FormState>; countries: Country[]; b?: Booking; submit: string }) {
  return (
    <ActionForm action={action}>
      {b && <input type="hidden" name="id" value={b.id} />}
      <DialogBody>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><CheckedInput kind="name" label="Full name" name="name" required autoComplete="off" defaultValue={b?.name} placeholder="e.g. Nimal Perera" /></Field>
          <Field label="Contact number"><PhoneInput required defaultValue={b?.phone} /></Field>
          <Field label="Email address"><CheckedInput kind="email" name="email" defaultValue={b?.email ?? ""} placeholder="name@gmail.com" /></Field>
          <Field label="Preferred destination">
            <select name="countryId" defaultValue={b?.destinationCountryId ?? ""} className="input"><option value="">Not decided</option>{countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </Field>
          <Field label="Consultation">
            <select name="consultationType" defaultValue={b?.consultationType ?? "OFFICE"} className="input">{Object.entries(CONSULT_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          <Field label="Duration">
            <select name="durationMin" defaultValue={String(b?.durationMin ?? 60)} className="input">{[30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select>
          </Field>
          <div className="sm:col-span-2"><SlotPicker name="consultationAt" label="Date & time" defaultValue={toInputDateTime(b?.consultationAt)} allowPast={!!b} openStart="08:00" openEnd="19:00" /></div>
          <Field label="Intended travel date"><CheckedInput kind="future" label="Travel date" name="travelDate" min={b?.travelDate ? undefined : toInputDate(new Date())} defaultValue={toInputDate(b?.travelDate)} /></Field>
          {!b && (
            <Field label="Came in by">
              <select name="source" defaultValue="PHONE" className="input">{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
          )}
          <div className="sm:col-span-2"><Field label="Purpose"><input name="purpose" maxLength={300} defaultValue={b?.purpose ?? ""} placeholder="e.g. Student visa for a master's programme" className="input" /></Field></div>
          <div className="sm:col-span-2"><Field label="Notes (staff only)"><textarea name="notes" rows={2} maxLength={2000} defaultValue={b?.notes ?? ""} className="textarea" /></Field></div>
        </div>
      </DialogBody>
      <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">{submit}</Submit></DialogFooter>
    </ActionForm>
  );
}
