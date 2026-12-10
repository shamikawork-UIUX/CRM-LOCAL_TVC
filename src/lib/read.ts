/**
 * Validated FormData readers for server actions. Each returns the clean value, or throws a UserError
 * whose message is shown under the form. Same rules as the browser (lib/validate.ts).
 */
import { UserError } from "./safe-action";
import { date as rawDate, str } from "./forms";
import {
  amountProblem, dobProblem, emailProblem, futureDateProblem, lengthProblem, nameProblem, nationalityProblem, normalizeEmail,
  normalizeName, normalizePassportNo, passportExpiryProblem, passportNoProblem, referenceProblem, urlProblem, usernameProblem,
} from "./validate";
export { readPhone } from "./phone-server";

const fail = (p: string | null) => { if (p) throw new UserError(p); };

export function readEmail(fd: FormData, k = "email", required = false): string | null {
  const v = normalizeEmail(str(fd, k));
  if (!v) { if (required) throw new UserError("Enter an email address."); return null; }
  const p = emailProblem(v);
  if (p) throw new UserError(`Email address: ${p}`);
  return v;
}

export function readName(fd: FormData, k = "name", what = "Name"): string {
  const v = normalizeName(str(fd, k));
  if (!v) throw new UserError(`${what} is required.`);
  fail(nameProblem(v, what));
  return v;
}

export function readPassportNo(fd: FormData, k = "passportNo"): string | null {
  const v = normalizePassportNo(str(fd, k));
  if (!v) return null;
  fail(passportNoProblem(v));
  return v;
}

export function readNationality(fd: FormData, k = "nationality"): string | null {
  const v = normalizeName(str(fd, k));
  if (!v) return null;
  fail(nationalityProblem(v));
  return v;
}

function readDateRaw(fd: FormData, k: string) {
  const s = str(fd, k);
  if (!s) return null;
  const d = rawDate(fd, k);
  if (!d) throw new UserError("One of the dates isn't a valid date.");
  return d;
}

export function readDob(fd: FormData, k = "dob") {
  const d = readDateRaw(fd, k);
  fail(dobProblem(d));
  return d;
}

export function readPassportExpiry(fd: FormData, dob: Date | null, k = "passportExpiry") {
  const d = readDateRaw(fd, k);
  fail(passportExpiryProblem(d, dob));
  return d;
}

/**
 * A date that should be today or later (travel, appointment, consultation). An unchanged earlier
 * value is allowed, so old records can still be edited.
 */
export function readFutureDate(fd: FormData, k: string, what: string, existing?: Date | null) {
  const d = readDateRaw(fd, k);
  if (d && existing && Math.abs(d.getTime() - existing.getTime()) < 60_000) return d;
  fail(futureDateProblem(d, what));
  return d;
}

/** Any valid date (or none), e.g. "paid on". Not more than a day ahead. */
export function readPastDate(fd: FormData, k: string, what: string) {
  const d = readDateRaw(fd, k);
  if (d && d.getTime() > Date.now() + 864e5) throw new UserError(`${what} can't be in the future.`);
  return d;
}

export function readText(fd: FormData, k: string, max: number, what = "This", required = false): string | null {
  const v = str(fd, k);
  if (!v) { if (required) throw new UserError(`${what} is required.`); return null; }
  fail(lengthProblem(v, max, what));
  return v;
}

export function readUrl(fd: FormData, k: string): string | null {
  const v = str(fd, k);
  if (!v) return null;
  fail(urlProblem(v));
  return v;
}

/** Money in whole units (the app stores integers). */
export function readAmount(fd: FormData, k = "amount", required = true): number | null {
  const v = str(fd, k);
  if (!v) { if (required) throw new UserError("Enter the amount."); return null; }
  fail(amountProblem(v));
  return Math.round(Number(v.replace(/,/g, "")));
}

export function readReference(fd: FormData, k: string): string | null {
  const v = str(fd, k);
  if (!v) return null;
  fail(referenceProblem(v));
  return v;
}

export function readUsername(fd: FormData, k = "username"): string | null {
  const v = str(fd, k)?.toLowerCase() ?? null;
  if (!v) return null;
  fail(usernameProblem(v));
  return v;
}

export function readIntIn(fd: FormData, k: string, min: number, max: number, what: string): number {
  const v = str(fd, k);
  const n = v === null ? NaN : Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new UserError(`${what} must be a whole number from ${min} to ${max}.`);
  return n;
}

/** One value from a fixed list (selects), so tampered forms can't store anything else. */
export function readChoice<T extends string>(fd: FormData, k: string, allowed: readonly T[], fallback?: T): T {
  const v = str(fd, k);
  if (v && (allowed as readonly string[]).includes(v)) return v as T;
  if (fallback !== undefined && !v) return fallback;
  throw new UserError("Pick one of the options in the list.");
}
