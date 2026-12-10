import { UserError } from "./safe-action";
import { normalizePhone, phoneProblem } from "./phone";

/** Reads a phone field and returns it in the stored form (+94775676565), or explains what's wrong. */
export function readPhone(fd: FormData, required: true, name?: string): string;
export function readPhone(fd: FormData, required?: false, name?: string): string | null;
export function readPhone(fd: FormData, required = false, name = "phone") {
  const raw = String(fd.get(name) ?? "");
  const n = normalizePhone(raw);
  if (!n) { if (required) throw new UserError("Enter a phone number."); return null; }
  const problem = phoneProblem(n);
  if (problem) throw new UserError(`Phone number: ${problem}`);
  return n;
}
