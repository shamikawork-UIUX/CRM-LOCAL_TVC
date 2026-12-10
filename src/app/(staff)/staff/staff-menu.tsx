"use client";
import { useState } from "react";
import { Dialog, DialogClose, Menu, MenuItem, Submit } from "@/components/client";
import { setStaffActive } from "./actions";
import { SuperAdminDialog } from "../permissions/roles-client";
import { EditStaffDialog, ResetPasswordDialog, type StaffRow } from "./staff-client";

/** Row actions. Your own row only offers profile and password. */
export function StaffMenu({ user }: { user: StaffRow }) {
  const [open, setOpen] = useState<null | "edit" | "reset" | "suspend" | "admin">(null);
  const close = () => setOpen(null);
  return (
    <div className="inline-block">
      <Menu label={`Actions for ${user.name}`}>
        {(done) => (
          <>
            <MenuItem onClick={() => { done(); setOpen("edit"); }}>{user.self ? "Edit my profile" : "Edit profile"}</MenuItem>
            {user.self ? <MenuItem href="/account/password">Change my password</MenuItem> : <MenuItem onClick={() => { done(); setOpen("reset"); }}>Reset password</MenuItem>}
            {!user.admin && <MenuItem href={`/permissions?user=${user.id}`}>Permissions</MenuItem>}
            {!user.self && user.active && <MenuItem onClick={() => { done(); setOpen("admin"); }}>{user.admin ? "Remove Super Admin" : "Make Super Admin"}</MenuItem>}
            {!user.self && (user.active
              ? <MenuItem danger onClick={() => { done(); setOpen("suspend"); }}>Suspend account</MenuItem>
              : <form action={setStaffActive}><input type="hidden" name="id" value={user.id} /><input type="hidden" name="active" value="1" /><MenuItem type="submit">Reactivate account</MenuItem></form>)}
          </>
        )}
      </Menu>

      <EditStaffDialog user={user} open={open === "edit"} onClose={close} />
      {!user.self && <ResetPasswordDialog user={user} open={open === "reset"} onClose={close} />}
      {!user.self && (
        <Dialog open={open === "suspend"} onClose={close} width={480} title={`Suspend ${user.name}?`}
          sub={<span className="text-body leading-5">They&apos;re signed out straight away and can&apos;t sign in until you reactivate them. Their open bookings and applications stay assigned and show on the dashboard for reassigning.</span>}>
          <form action={setStaffActive}>
            <input type="hidden" name="id" value={user.id} /><input type="hidden" name="active" value="0" />
            <div className="flex justify-end gap-2.5 px-6 pb-6"><DialogClose /><Submit className="btn-dialog-danger">Suspend</Submit></div>
          </form>
        </Dialog>
      )}
      {!user.self && <SuperAdminDialog id={user.id} name={user.name} make={!user.admin} open={open === "admin"} onClose={close} />}
    </div>
  );
}
