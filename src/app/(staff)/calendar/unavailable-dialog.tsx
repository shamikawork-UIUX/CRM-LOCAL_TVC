"use client";
import { useState } from "react";
import { ActionForm, Dialog, DialogBody, DialogClose, DialogFooter, SegmentedInput, Submit, Toggle } from "@/components/client";
import { addUnavailable } from "./actions";

export function UnavailableDialog({ staff, self, today }: { staff: { id: string; name: string }[] | null; self: string; today: string }) {
  const [allDay, setAllDay] = useState(true);
  const [start, setStart] = useState(today);
  return (
    <Dialog trigger={<><span className="text-body-lg leading-none">+</span> Add unavailable period</>} triggerClass="btn-primary btn-lg" width={560}
      title="Add unavailable period" sub="Bookings can't be assigned to someone while they're unavailable. Admins are told about any booking that clashes.">
      <ActionForm action={addUnavailable}>
        <DialogBody>
          {staff ? (
            <label className="block"><span className="label-sm">Visa consultant</span>
              <select name="userId" required className="input" defaultValue="">
                <option value="" disabled>Select visa consultant</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          ) : <input type="hidden" name="userId" value={self} />}
          <div><span className="label-sm">Type</span>
            <SegmentedInput name="type" defaultValue="LEAVE" options={[{ value: "LEAVE", label: "Leave" }, { value: "PERSONAL", label: "Personal" }, { value: "OTHER", label: "Other" }]} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label-sm">Start date</span><input name="startDate" type="date" required value={start} onChange={(e) => setStart(e.target.value)} className="input" /></label>
            <label><span className="label-sm">End date</span><input name="endDate" type="date" required min={start} defaultValue={today} key={start} className="input" /></label>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#f2f4f7] px-2.5 py-3">
            <span className="text-body font-medium text-ink">All day</span>
            <Toggle name="allDay" checked={allDay} onChange={setAllDay} />
          </div>
          {!allDay && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className="label-sm">Start time</span><input name="startTime" type="time" required defaultValue="09:00" className="input" /></label>
              <label><span className="label-sm">End time</span><input name="endTime" type="time" required defaultValue="13:00" className="input" /></label>
            </div>
          )}
          <label className="block"><span className="label-sm">Reason (optional)</span><textarea maxLength={1000} name="reason" rows={2} className="textarea" placeholder="e.g. Annual leave" /></label>
        </DialogBody>
        <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">Add period</Submit></DialogFooter>
      </ActionForm>
    </Dialog>
  );
}
