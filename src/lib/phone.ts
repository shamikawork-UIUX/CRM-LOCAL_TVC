/**
 * Phone numbers: people type digits only; we store one clean form (E.164, e.g. +94775676565)
 * and show it grouped (+94 77 567 6565). Local Sri Lankan numbers get +94 automatically.
 */
export const DEFAULT_CC = "94";

/** Just the digits someone typed, keeping a leading + if they started with one. */
export function phoneDigits(raw: string) {
  const t = raw.trim();
  return (t.startsWith("+") ? "+" : "") + t.replace(/\D/g, "");
}

/** Any typed form → "+94775676565". Returns "" for empty input. */
export function normalizePhone(raw: string | null | undefined): string {
  if (!raw) return "";
  let d = phoneDigits(raw);
  if (!d.replace("+", "")) return "";
  if (d.startsWith("+")) return "+" + d.slice(1).replace(/^0+/, "");
  if (d.startsWith("00")) return "+" + d.slice(2);            // 0044… international prefix
  if (d.startsWith("0")) return `+${DEFAULT_CC}${d.slice(1)}`; // 0775676565 → +94775676565
  if (d.startsWith(DEFAULT_CC) && d.length >= 11) return "+" + d;   // 94775676565
  if (d.length <= 9) return `+${DEFAULT_CC}${d}`;               // 775676565
  d = "+" + d;
  return d;
}

/** "+94775676565" → "+94 77 567 6565". Other countries: +CC then groups of 3–4. */
export function formatPhone(value: string | null | undefined): string {
  const n = normalizePhone(value);
  if (!n) return "";
  const d = n.slice(1);
  if (d.startsWith(DEFAULT_CC)) {
    const r = d.slice(2);
    return ["+" + DEFAULT_CC, r.slice(0, 2), r.slice(2, 5), r.slice(5, 9), r.slice(9)].filter(Boolean).join(" ");
  }
  // unknown country: assume a 2-digit code, then 3-3-4
  const cc = d.slice(0, 2), r = d.slice(2);
  return ["+" + cc, r.slice(0, 3), r.slice(3, 6), r.slice(6)].filter(Boolean).join(" ");
}

/** Why a number can't be right, or null if it looks fine. */
export function phoneProblem(raw: string | null | undefined): string | null {
  const n = normalizePhone(raw);
  if (!n) return null;
  const d = n.slice(1);
  if (d.startsWith(DEFAULT_CC)) return d.length === 11 ? null : "Sri Lankan numbers have 10 digits, e.g. 077 123 4567.";
  return d.length >= 8 && d.length <= 15 ? null : "That number looks too short or too long.";
}
