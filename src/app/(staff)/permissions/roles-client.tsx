"use client";
import { ActionForm, Dialog, DialogBody, DialogClose, DialogFooter, Submit } from "@/components/client";
import { deleteRoleForm, renameRoleForm, setSuperAdminForm } from "../staff/actions";

export function RoleRow({ role }: { role: { id: string; name: string; description: string | null; perms: number; users: number } }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-body font-medium text-ink">{role.name}</p>
        <p className="text-small text-ink-3">{role.perms} permission{role.perms === 1 ? "" : "s"} · {role.users ? `used by ${role.users}` : "not used yet"}{role.description ? ` · ${role.description}` : ""}</p>
      </div>
      <Dialog trigger="Edit" triggerClass="btn-secondary btn-sm" title={`Edit role “${role.name}”`} sub="To change its permissions, open someone with this role and use “Update role”." width={440}>
        <ActionForm action={renameRoleForm}>
          <input type="hidden" name="id" value={role.id} />
          <DialogBody>
            <label className="block"><span className="label">Name</span><input name="name" required maxLength={40} defaultValue={role.name} className="input" autoFocus /></label>
            <label className="block"><span className="label">Description (optional)</span><input name="description" maxLength={120} defaultValue={role.description ?? ""} placeholder="e.g. Creates documents and checklists" className="input" /></label>
          </DialogBody>
          <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">Save</Submit></DialogFooter>
        </ActionForm>
        <ActionForm action={deleteRoleForm} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-4">
          <input type="hidden" name="id" value={role.id} />
          <span className="text-small text-ink-3">{role.users ? `${role.users} ${role.users === 1 ? "person keeps" : "people keep"} the same access, shown as Custom.` : "Nobody uses this role."}</span>
          <button type="submit" onClick={(e) => { if (!confirm(`Delete the role “${role.name}”?`)) e.preventDefault(); }} className="text-body font-medium text-danger hover:underline">Delete role</button>
        </ActionForm>
      </Dialog>
    </li>
  );
}

/** Promote to / remove from Super Admin, with the consequences spelled out. */
export function SuperAdminDialog({ id, name, make, trigger, triggerClass, open, onClose }: { id: string; name: string; make: boolean; trigger?: React.ReactNode; triggerClass?: string; open?: boolean; onClose?: () => void }) {
  return (
    <Dialog trigger={trigger} triggerClass={triggerClass} open={open} onClose={onClose} width={480}
      title={make ? `Make ${name} a Super Admin?` : `Remove Super Admin from ${name}?`}
      sub={make
        ? "They'll be able to do everything: change payments, staff, permissions, settings and other Super Admins."
        : "They become a Visa consultant who can see everything. You can narrow that on the Permissions page."}>
      <ActionForm action={setSuperAdminForm}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="make" value={make ? "1" : "0"} />
        <DialogFooter><DialogClose /><Submit className={make ? "btn-dialog-primary" : "btn-dialog-danger"}>{make ? "Make Super Admin" : "Remove Super Admin"}</Submit></DialogFooter>
      </ActionForm>
    </Dialog>
  );
}
