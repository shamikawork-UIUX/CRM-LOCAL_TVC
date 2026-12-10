import { db } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { readSettings } from "@/lib/rules";
import { Field } from "@/components/ui";
import { Submit , ActionForm } from "@/components/client";
import { saveReminderSettings } from "../actions";

export default async function RemindersPage() {
  const u = await requirePermission("settings.manage");
  const org = await db.organization.findUniqueOrThrow({ where: { id: u.organizationId } });
  const s = readSettings(org.settings);
  return (
    <ActionForm action={saveReminderSettings} inline className="card max-w-xl space-y-4 p-5">
      <Field label="Company name (shown in emails)"><input name="orgName" defaultValue={org.name} className="input" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Documents due after (days)"><input name="docDueDays" type="number" defaultValue={s.docDueDays} className="input" /></Field>
        <Field label="First reminder after (days)"><input name="reminderFirstDays" type="number" defaultValue={s.reminderFirstDays} className="input" /></Field>
        <Field label="Then remind every (days)"><input name="reminderEveryDays" type="number" defaultValue={s.reminderEveryDays} className="input" /></Field>
        <Field label="Max reminders per document"><input name="reminderMax" type="number" defaultValue={s.reminderMax} className="input" /></Field>
      </div>
      <p className="text-small text-ink-3">Reminders and the delay check run once a day. Due dates are moved earlier automatically when the travel date is close.</p>
      <div className="flex justify-end"><Submit>Save</Submit></div>
    </ActionForm>
  );
}
