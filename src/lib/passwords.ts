import { randomInt } from "node:crypto";

// No 0/O, 1/l/I: easy to read out or type from a WhatsApp message.
const LOWER = "abcdefghjkmnpqrstuvwxyz", UPPER = "ABCDEFGHJKMNPQRSTUVWXYZ", DIGIT = "23456789";
const pick = (s: string) => s[randomInt(s.length)];

/** A readable temporary password like "k7Qm-4xTr-9pWz" (always has upper, lower and a digit). */
export function generatePassword() {
  const all = LOWER + UPPER + DIGIT;
  for (;;) {
    const chars = Array.from({ length: 12 }, () => pick(all)).join("");
    if (/[a-z]/.test(chars) && /[A-Z]/.test(chars) && /\d/.test(chars)) return chars.match(/.{4}/g)!.join("-");
  }
}

/** Why a password isn't acceptable, or null. */
export function passwordProblem(pw: string) {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (pw.length > 128) return "Keep it under 128 characters.";
  return null;
}
