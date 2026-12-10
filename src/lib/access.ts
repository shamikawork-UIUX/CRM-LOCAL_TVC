// Staff permissions: a preset, a data scope and per-feature switches (Permissions screen).
// Pure module — safe to import from client components.

export const PERMISSION_GROUPS = [
  { key: "dashboard", label: "Dashboard", actions: [["view", "View"]] },
  { key: "bookings", label: "Bookings", actions: [["view", "View"], ["edit", "Edit"], ["cancel", "Cancel"], ["assign", "Assign"]] },
  { key: "customers", label: "Customers", actions: [["view", "View"], ["create", "Create"], ["edit", "Edit"]] },
  { key: "applications", label: "Visa applications", actions: [["create", "Create"], ["edit", "Edit"], ["assign", "Assign"], ["status", "Update status"]] },
  { key: "documents", label: "Documents", actions: [["view", "View"], ["review", "Review"], ["approve", "Approve"], ["return", "Return"], ["upload", "Upload"]] },
  { key: "reports", label: "Reports", actions: [["view", "View"], ["export", "Export"]] },
  { key: "settings", label: "Settings", actions: [["documents", "Documents & checklists"], ["manage", "Countries & reminders"]] },
] as const;

export type Permission = { [G in (typeof PERMISSION_GROUPS)[number] as G["key"]]: `${G["key"]}.${G["actions"][number][0]}` }[(typeof PERMISSION_GROUPS)[number]["key"]];
export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.actions.map(([a]) => `${g.key}.${a}` as Permission));

/** Built-in presets, a saved role ("ROLE", see roleId) or hand-picked switches ("CUSTOM"). */
// SALES_PERSON is the stored key for the "Visa consultant" role (kept so existing accounts don't need rewriting).
export type Preset = "READ_ONLY" | "SALES_PERSON" | "ROLE" | "CUSTOM";
export type BuiltIn = Exclude<Preset, "CUSTOM" | "ROLE">;
export type Scope = "OWN" | "ALL";
export type Access = { preset: Preset; scope: Scope; perms: Permission[]; roleId?: string; roleName?: string };

export const PRESETS: Record<BuiltIn, { label: string; help: string; perms: Permission[] }> = {
  SALES_PERSON: {
    label: "Visa consultant",
    help: "Runs consultations, starts visa applications, reviews documents and updates the visa status. Cannot cancel or reassign bookings, assign applications, export reports or change settings.",
    perms: [
      "dashboard.view", "bookings.view", "bookings.edit", "customers.view", "customers.create", "customers.edit",
      "applications.create", "applications.edit", "applications.status",
      "documents.view", "documents.review", "documents.approve", "documents.return", "documents.upload", "reports.view",
    ],
  },
  READ_ONLY: {
    label: "Read only",
    help: "Can look at bookings, customers and documents. Cannot change anything.",
    perms: ["dashboard.view", "bookings.view", "customers.view", "documents.view"],
  },
};
export const PRESET_LABEL: Record<Preset, string> = { SALES_PERSON: "Visa consultant", READ_ONLY: "Read only", ROLE: "Saved role", CUSTOM: "Custom" };
export const SCOPE_HELP: Record<Scope, string> = {
  OWN: "Only the bookings, customers and applications assigned to them.",
  ALL: "Every booking, customer and application in the business.",
};

export function readAccess(json: unknown): Access {
  const j = (json && typeof json === "object" ? json : {}) as Partial<Access>;
  // "CONSULTANT" (and the old "Case officer") were merged into Visa consultant
  const preset: Preset = j.preset && j.preset in PRESET_LABEL ? j.preset : "SALES_PERSON";
  const scope: Scope = j.scope === "ALL" ? "ALL" : "OWN";
  const perms = preset === "CUSTOM" || preset === "ROLE" ? cleanPerms(j.perms ?? []) : PRESETS[preset].perms;
  if (preset === "ROLE" && typeof j.roleId === "string") return { preset, scope, perms, roleId: j.roleId, roleName: typeof j.roleName === "string" ? j.roleName : "Saved role" };
  return { preset: preset === "ROLE" ? "CUSTOM" : preset, scope, perms };
}

/** Keeps only permissions that exist (drops anything stale or made up). */
export const cleanPerms = (list: unknown[]) => [...new Set(list.filter((p): p is Permission => ALL_PERMISSIONS.includes(p as Permission)))];

/** The access a staff member gets from a saved role. */
export const roleAccess = (role: { id: string; name: string; perms: string[] }, scope: Scope): Access =>
  ({ preset: "ROLE", scope, perms: cleanPerms(role.perms), roleId: role.id, roleName: role.name });

/** Label for the Staff list and Permissions screen. */
export const accessLabel = (a: Access) => (a.preset === "ROLE" ? a.roleName ?? "Saved role" : PRESET_LABEL[a.preset]);

/** Whether a staff member can run consultations (used by assignment checks). */
export const canConsult = (a: Access) => a.perms.includes("bookings.edit");

/** "Mon–Fri · 09:00–17:00" style presets offered in the Add Visa Consultant dialog. */
export const HOURS = {
  "weekdays-9-5": { label: "Mon–Fri · 09:00–17:00", days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" },
  "weekdays-8-4": { label: "Mon–Fri · 08:00–16:00", days: [1, 2, 3, 4, 5], start: "08:00", end: "16:00" },
  "mon-sat-9-5": { label: "Mon–Sat · 09:00–17:00", days: [1, 2, 3, 4, 5, 6], start: "09:00", end: "17:00" },
  "weekdays-mornings": { label: "Mon–Fri · 09:00–13:00", days: [1, 2, 3, 4, 5], start: "09:00", end: "13:00" },
} as const;
