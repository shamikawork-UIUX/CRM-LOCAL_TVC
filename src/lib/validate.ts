/**
 * Data rules shared by the browser (instant messages under fields) and the server (the real guard).
 * Each `…Problem` returns a sentence to show, or null when the value is fine.
 * Warnings (`…Warning`) never block saving; they point out something worth a second look.
 */
export { phoneProblem, normalizePhone, formatPhone } from "./phone";

const DAY = 864e5;
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const asDate = (v: Date | string | null | undefined) => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00` : v);
  return isNaN(d.getTime()) ? null : d;
};

// ── Email ────────────────────────────────────────────────────────────
export const normalizeEmail = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();

const EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
/** Common slips in popular addresses. */
const TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com", "gmal.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gnail.com": "gmail.com",
  "gmaill.com": "gmail.com", "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmail.cm": "gmail.com", "gmail.om": "gmail.com", "gmail.lk": "gmail.com",
  "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.con": "yahoo.com", "yahoo.co": "yahoo.com",
  "hotmial.com": "hotmail.com", "hotmal.com": "hotmail.com", "hotmail.con": "hotmail.com", "hotmail.co": "hotmail.com",
  "outlok.com": "outlook.com", "outlook.con": "outlook.com", "iclod.com": "icloud.com", "icloud.con": "icloud.com",
};
/** "name@gmial.com" → "name@gmail.com"; null when nothing looks mistyped. */
export function emailSuggestion(v: string | null | undefined) {
  const e = normalizeEmail(v);
  const at = e.lastIndexOf("@");
  if (at < 1) return null;
  const fix = TYPOS[e.slice(at + 1)];
  return fix ? `${e.slice(0, at)}@${fix}` : null;
}
export function emailProblem(v: string | null | undefined): string | null {
  const e = normalizeEmail(v);
  if (!e) return null;
  if (e.length > 254) return "That email address is too long.";
  if (/\s/.test(e)) return "Email addresses can't contain spaces.";
  if (!e.includes("@")) return "An email address needs an @, e.g. name@gmail.com.";
  if (!EMAIL.test(e) || e.includes("..")) return "That doesn't look like a complete email address, e.g. name@gmail.com.";
  const s = emailSuggestion(e);
  if (s) return `Check the spelling. Did you mean ${s}?`;
  return null;
}

// ── Names ────────────────────────────────────────────────────────────
export const normalizeName = (v: string | null | undefined) => (v ?? "").trim().replace(/\s+/g, " ");
export function nameProblem(v: string | null | undefined, what = "Name"): string | null {
  const n = normalizeName(v);
  if (!n) return null;
  if (/\d/.test(n)) return `${what} can't contain numbers.`;
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(n)) return `${what} can only use letters, spaces, dots, dashes and apostrophes.`;
  if ((n.match(/\p{L}/gu) ?? []).length < 2) return `${what} is too short.`;
  if (n.length > 100) return `${what} is too long (100 characters at most).`;
  return null;
}

// ── Passport ─────────────────────────────────────────────────────────
export const normalizePassportNo = (v: string | null | undefined) => (v ?? "").toUpperCase().replace(/[\s-]/g, "");
export function passportNoProblem(v: string | null | undefined): string | null {
  const p = normalizePassportNo(v);
  if (!p) return null;
  if (!/^[A-Z0-9]+$/.test(p)) return "Passport numbers use only letters and numbers.";
  if (p.length < 6 || p.length > 9) return "Passport numbers are 6 to 9 characters, e.g. N1234567.";
  if (!/\d/.test(p)) return "A passport number includes numbers, e.g. N1234567.";
  return null;
}
export function nationalityProblem(v: string | null | undefined): string | null {
  const n = normalizeName(v);
  if (!n) return null;
  if (!/^[\p{L} .'’-]{2,60}$/u.test(n)) return "Nationality should be a country, e.g. Sri Lankan or LKA.";
  return null;
}

// ── Dates ────────────────────────────────────────────────────────────
export function dobProblem(v: Date | string | null | undefined): string | null {
  const d = asDate(v);
  if (!v) return null;
  if (!d) return "That isn't a valid date.";
  if (d.getTime() > Date.now()) return "Date of birth can't be in the future.";
  if (d.getFullYear() < new Date().getFullYear() - 120) return "Check the year: that would make them over 120.";
  return null;
}
export function passportExpiryProblem(v: Date | string | null | undefined, dob?: Date | string | null): string | null {
  const d = asDate(v);
  if (!v) return null;
  if (!d) return "That isn't a valid date.";
  const b = asDate(dob);
  if (b && d <= b) return "Passport expiry must be after the date of birth.";
  if (d.getFullYear() > new Date().getFullYear() + 20) return "Check the year: passports are valid for at most about 10 years.";
  return null;
}
/** Not blocking: many visas need 6 months of validity left after travel. */
export function passportExpiryWarning(v: Date | string | null | undefined, travel?: Date | string | null): string | null {
  const d = asDate(v);
  if (!d) return null;
  if (d < startOfToday()) return "This passport has expired. The customer will need to renew it before applying.";
  const from = asDate(travel) ?? new Date();
  const sixMonths = new Date(from); sixMonths.setMonth(sixMonths.getMonth() + 6);
  if (d < sixMonths) return `Expires within 6 months of ${asDate(travel) ? "the travel date" : "today"}. Many countries refuse visas for passports this close to expiry.`;
  return null;
}
/** Travel and consultation dates on new entries shouldn't be in the past. */
export function futureDateProblem(v: Date | string | null | undefined, what = "This date"): string | null {
  const d = asDate(v);
  if (!v) return null;
  if (!d) return "That isn't a valid date.";
  if (d.getTime() < startOfToday().getTime()) return `${what} is in the past.`;
  if (d.getTime() > Date.now() + 5 * 365 * DAY) return `${what} is more than 5 years away. Check the year.`;
  return null;
}

// ── Other fields ─────────────────────────────────────────────────────
export function urlProblem(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw 0;
    if (!u.hostname.includes(".")) throw 0;
  } catch { return "Enter a full web link, starting with https://"; }
  return null;
}
export function amountProblem(v: string | number | null | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return "Enter the amount as a number, e.g. 15000.";
  const n = Number(s);
  if (n <= 0) return "The amount must be more than zero.";
  if (n > 100_000_000) return "That amount looks too large. Check for extra zeros.";
  return null;
}
export function referenceProblem(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  if (s.length > 60) return "References are 60 characters at most.";
  if (!/^[\p{L}\p{N} ./#_-]+$/u.test(s)) return "References use letters, numbers, spaces and . / - # only.";
  return null;
}
export function lengthProblem(v: string | null | undefined, max: number, what = "This"): string | null {
  return (v ?? "").trim().length > max ? `${what} is too long (${max} characters at most).` : null;
}
export function usernameProblem(v: string | null | undefined): string | null {
  const s = (v ?? "").trim().toLowerCase();
  if (!s) return null;
  if (!/^[a-z0-9._@-]{3,60}$/.test(s)) return "Usernames are 3–60 characters: letters, numbers, dots, dashes or @.";
  return null;
}

/** Field kinds the browser inputs know about (names are passed from server components, so no functions). */
export type FieldKind = "email" | "name" | "passport" | "nationality" | "dob" | "expiry" | "future" | "url" | "amount" | "reference" | "username";
export function problemFor(kind: FieldKind, v: string, ctx: { dob?: string; label?: string } = {}): string | null {
  switch (kind) {
    case "email": return emailProblem(v);
    case "name": return nameProblem(v, ctx.label ?? "Name");
    case "passport": return passportNoProblem(v);
    case "nationality": return nationalityProblem(v);
    case "dob": return dobProblem(v);
    case "expiry": return passportExpiryProblem(v, ctx.dob);
    case "future": return futureDateProblem(v, ctx.label ?? "This date");
    case "url": return urlProblem(v);
    case "amount": return amountProblem(v);
    case "reference": return referenceProblem(v);
    case "username": return usernameProblem(v);
  }
}
export function normalizeFor(kind: FieldKind, v: string): string {
  if (kind === "email") return normalizeEmail(v);
  if (kind === "name" || kind === "nationality") return normalizeName(v);
  if (kind === "passport") return normalizePassportNo(v);
  if (kind === "username") return v.trim().toLowerCase();
  if (kind === "url" || kind === "reference" || kind === "amount") return v.trim();
  return v;
}
