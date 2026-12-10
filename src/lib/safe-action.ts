import { unstable_rethrow } from "next/navigation";
import type { FormState } from "./form-state";
import { can, requireStaff, type Staff } from "./permissions";
import type { Permission } from "./access";

/** A problem the person can fix; its message is shown to them as-is. */
export class UserError extends Error {}

const FIELD_NAMES: Record<string, string> = { name: "Name", code: "Code", visaName: "Visa type", countryName: "Country name", countryCode: "Country code" };

/** Turns anything thrown by an action into a sentence for the form. Redirects still go through. */
export function friendly(e: unknown): string {
  const code = (e as { code?: string })?.code;
  if (code === "P2002") {
    const target = String((e as { meta?: { target?: unknown } }).meta?.target ?? "");
    return target.includes("code") ? "That country code is already used by another country. Pick a different one." : "Something with that name already exists.";
  }
  if (code === "P2003") return "This is still used elsewhere, so it can't be changed or removed.";
  if (e instanceof UserError) return e.message;
  if (e instanceof Error) {
    const m = e.message.match(/^(\w+) is required$/);
    if (m) return `${FIELD_NAMES[m[1]] ?? m[1]} is required.`;
    if (!/prisma|invalid `|ECONN|timeout/i.test(e.message) && e.message.length < 200) return e.message;
  }
  console.error(e);
  return "Something went wrong and nothing was saved. Please try again.";
}

/** Runs an action for <ActionForm>: returns { ok } or a readable { error } instead of a crash page. */
export async function run(prev: FormState, fn: () => Promise<string | void>): Promise<FormState> {
  try {
    const go = await fn();
    return { ok: true, error: null, go: go || undefined, n: prev.n + 1 };
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, error: friendly(e), n: prev.n + 1 };
  }
}

/** For form actions: the signed-in staff member, or an inline "no permission" message (never a silent redirect). */
export async function requireFor(p: Permission): Promise<Staff> {
  const u = await requireStaff();
  if (!can(u, p)) throw new UserError("You don't have permission to change this. Ask a Super Admin for access.");
  return u;
}
