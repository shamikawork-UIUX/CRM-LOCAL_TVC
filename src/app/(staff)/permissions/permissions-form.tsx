"use client";
import { useMemo, useState } from "react";
import { PERMISSION_GROUPS, PRESETS, SCOPE_HELP, type Access, type BuiltIn, type Permission } from "@/lib/access";
import { ActionForm, Submit, Toggle } from "@/components/client";
import { savePermissionsForm } from "../staff/actions";

export type RoleOption = { id: string; name: string; description: string | null; perms: Permission[]; users: number };

const BUILT_INS = Object.keys(PRESETS) as BuiltIn[];
const same = (a: Set<string>, b: string[]) => a.size === b.length && b.every((p) => a.has(p));

/** Pill-style radio group that wraps (there can be many saved roles). */
function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-body ${value === o.value ? "border-brand bg-[#edf6ff] font-medium text-brand" : "border-[#d0d5dd] text-ink-2 hover:bg-slate-50"}`}>
          {o.label}{o.hint && <span className={`text-small ${value === o.value ? "text-brand" : "text-ink-3"}`}>{o.hint}</span>}
        </button>
      ))}
    </div>
  );
}

export function PermissionsForm({ id, name, access, roles }: { id: string; name: string; access: Access; roles: RoleOption[] }) {
  const initial = access.preset === "ROLE" && access.roleId ? `role:${access.roleId}` : access.preset;
  const [pick, setPick] = useState<string>(initial);
  // the preset or role the switches started from, so we can offer "update this role"
  const [basedOn, setBasedOn] = useState<string>(initial);
  const [scope, setScope] = useState(access.scope);
  const [perms, setPerms] = useState<Set<Permission>>(new Set(access.perms));
  const [open, setOpen] = useState(access.preset === "CUSTOM");
  const [roleName, setRoleName] = useState("");
  const first = name.split(" ")[0];

  const permsOf = (v: string): Permission[] | null =>
    v.startsWith("role:") ? roles.find((r) => `role:${r.id}` === v)?.perms ?? null : BUILT_INS.includes(v as BuiltIn) ? PRESETS[v as BuiltIn].perms : null;
  const choose = (v: string) => {
    setPick(v); setBasedOn(v);
    const p = permsOf(v);
    if (p) setPerms(new Set(p)); else setOpen(true);
  };
  const flip = (p: Permission, on: boolean) => {
    const s = new Set(perms);
    if (on) s.add(p); else s.delete(p);
    setPerms(s);
    const base = permsOf(basedOn);
    setPick(base && same(s, base) ? basedOn : "CUSTOM");
  };

  const baseRole = basedOn.startsWith("role:") ? roles.find((r) => `role:${r.id}` === basedOn) : undefined;
  const changedRole = pick === "CUSTOM" && baseRole;
  const help = useMemo(() => {
    if (pick === "CUSTOM") return "Hand-picked switches, listed below. Save them as a role to reuse them for other people.";
    if (pick.startsWith("role:")) { const r = roles.find((x) => `role:${x.id}` === pick); return r?.description || `Your saved role · ${r?.perms.length} permissions · used by ${r?.users ?? 0}.`; }
    return PRESETS[pick as BuiltIn]?.help ?? "";
  }, [pick, roles]);

  return (
    <ActionForm action={savePermissionsForm} inline className="space-y-6">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="preset" value={pick} />
      <input type="hidden" name="scope" value={scope} />
      {baseRole && <input type="hidden" name="roleId" value={baseRole.id} />}
      {[...perms].map((p) => <input key={p} type="hidden" name="perms" value={p} />)}

      <div className="space-y-3">
        <p className="text-body font-semibold text-ink">Role</p>
        <Pills label="Role" value={pick} onChange={choose} options={[
          ...BUILT_INS.map((b) => ({ value: b as string, label: PRESETS[b].label })),
          ...roles.map((r) => ({ value: `role:${r.id}`, label: r.name, hint: r.users ? `· ${r.users}` : undefined })),
          { value: "CUSTOM", label: "Custom" },
        ]} />
        <p className="max-w-[720px] text-body text-ink-3">{help}</p>
      </div>
      <div className="space-y-3">
        <p className="text-body font-semibold text-ink">Can see</p>
        <Pills label="Can see" value={scope} onChange={setScope} options={[{ value: "OWN", label: "Their own assigned work" }, { value: "ALL", label: "Everything" }]} />
        <p className="text-body text-ink-3">{SCOPE_HELP[scope]}</p>
      </div>

      <div>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-2 text-body font-medium text-brand">
          <span className={`inline-block transition ${open ? "rotate-90" : ""}`}>›</span> {open ? "Hide" : "Show"} individual permissions
        </button>
        {open && (
          <div className="mt-4 grid gap-x-8 gap-y-5 rounded-lg border border-line p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {PERMISSION_GROUPS.map((g) => (
              <div key={g.key}>
                <p className="mb-2 text-small font-semibold text-ink">{g.label}</p>
                <div className="space-y-2">
                  {g.actions.map(([a, label]) => {
                    const p = `${g.key}.${a}` as Permission;
                    return (
                      <div key={p} className="flex items-center justify-between gap-3 text-body text-ink-2">
                        <span>{label}</span>
                        <Toggle checked={perms.has(p)} onChange={(v) => flip(p, v)} />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {pick === "CUSTOM" && (
        <div className="space-y-3 rounded-lg bg-[#f9fafb] p-4">
          {changedRole && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
              <p className="text-body text-ink-2">Changed from <span className="font-semibold text-ink">{baseRole.name}</span>. Apply these switches to everyone with that role?</p>
              <Submit name="intent" value="update-role" className="btn-secondary" pending="Updating…">Update role for {baseRole.users || 1} {(baseRole.users || 1) === 1 ? "person" : "people"}</Submit>
            </div>
          )}
          <label className="block">
            <span className="label">Save these switches as a new role (optional)</span>
            <div className="flex flex-wrap gap-3">
              <input name="roleName" value={roleName} onChange={(e) => setRoleName(e.target.value)} maxLength={40}
                // Enter here means "save as role", never the first submit button in the form ("update role")
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  const btn = e.currentTarget.form?.querySelector<HTMLButtonElement>('button[value="new-role"]');
                  if (btn && !btn.disabled) btn.click();
                }} placeholder="e.g. Document manager" className="input max-w-[280px]" />
              <Submit name="intent" value="new-role" disabled={!roleName.trim()} className="btn-secondary" pending="Saving…">Save as role</Submit>
            </div>
            <span className="mt-1 block text-small text-ink-3">The role is given to {first} and can then be picked for anyone.</span>
          </label>
        </div>
      )}

      <div className="sticky bottom-0 -mx-1 border-t border-line bg-white px-1 py-3">
        <Submit name="intent" value="save" className="btn-primary">Save {first}&apos;s permissions</Submit>
      </div>
    </ActionForm>
  );
}
