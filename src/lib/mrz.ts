/**
 * Reads the machine-readable zone (MRZ) of a passport photo page (ICAO 9303, TD3: 2 lines × 44).
 * Pure and dependency-free so it runs in the browser on OCR output, and in tests.
 */

export type MrzField<T> = { value: T; valid: boolean };
export type PassportMrz = {
  surname: string;
  givenNames: string;
  /** "Given Names Surname", title-cased. */
  fullName: string;
  passportNo: MrzField<string>;
  /** ISO 3166 alpha-3 as printed (D = Germany). */
  nationalityCode: string;
  nationality: string;
  issuingCode: string;
  dob: MrzField<string | null>; // YYYY-MM-DD
  sex: "M" | "F" | "X";
  expiry: MrzField<string | null>; // YYYY-MM-DD
  /** Every check digit passed, including the composite one. */
  allValid: boolean;
  raw: [string, string];
};

const WEIGHTS = [7, 3, 1];
const charValue = (c: string) => (c === "<" ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55);
export const checkDigit = (s: string) => String([...s].reduce((sum, c, i) => sum + charValue(c) * WEIGHTS[i % 3], 0) % 10);

// OCR confuses these; numeric fields can only hold digits, name fields only letters.
const TO_DIGIT: Record<string, string> = { O: "0", Q: "0", D: "0", U: "0", I: "1", L: "1", T: "1", Z: "2", S: "5", B: "8", G: "6", A: "4" };
const TO_ALPHA: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "5": "S", "8": "B", "6": "G", "4": "A" };
const digits = (s: string) => [...s].map((c) => TO_DIGIT[c] ?? c).join("");
const alpha = (s: string) => [...s].map((c) => TO_ALPHA[c] ?? c).join("");

/** Normalises one OCR line: uppercase, MRZ alphabet only, common filler misreads fixed. */
export function cleanLine(line: string) {
  let s = line.toUpperCase().replace(/[«‹]/g, "<").replace(/\s+/g, "").replace(/[^A-Z0-9<]/g, "");
  // Split-glyph misread: every "<" came out as "<K" / "<L". Undo it when the pattern is consistent.
  // Line 1 starts "P<" + issuing country (e.g. "P<LKA"), so only look past that header.
  const head = /^P/.test(s) ? 5 : 0, rest = s.slice(head);
  const lt = (rest.match(/</g) ?? []).length, split = (rest.match(/<[KL]/g) ?? []).length;
  if (lt >= 3 && split / lt >= 0.75) s = s.slice(0, head) + rest.replace(/<[KL]/g, "<");
  return s
    .replace(/(?<=<)[KC](?=<)/g, "<"); // "<K<" is almost always "<<<"
}

/** Finds the two TD3 lines in free OCR text. */
export function findMrzLines(text: string): [string, string] | null {
  const lines = text.split(/\r?\n/).map(cleanLine).filter((l) => l.length >= 30);
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i], b = lines[i + 1];
    if (/^P[A-Z<]/.test(a) && a.includes("<<")) return [fit(a), b];
  }
  // Line 1 lost: try the last two long lines.
  if (lines.length >= 2) {
    const [a, b] = lines.slice(-2);
    if (a.includes("<<") && /\d/.test(b)) return [fit(a), b];
  }
  return null;
}
/**
 * Line 2 is 28 data characters, a 14-character optional field and 2 check digits. OCR often adds or
 * drops filler in the optional field, so anchor both ends and rebuild an all-filler middle.
 */
function fitLine2(l: string) {
  if (l.length === 44 || l.length < 32) return fit(l);
  const mid = l.slice(28, -2);
  return /^[<KLCE]*$/.test(mid) ? l.slice(0, 28) + "<".repeat(14) + l.slice(-2) : fit(l);
}
const fit = (l: string) => (l.length >= 44 ? l.slice(0, 44) : l.padEnd(44, "<"));

/**
 * The filler "<" is often read as K, L, C or E. Trailing filler always starts with "<", so a run that
 * starts with "<" and holds only those look-alikes is filler, not name. Lone look-alikes between
 * fillers ("<<K<L<") are dropped too.
 */
export function cleanNames(s: string) {
  return s
    .replace(/<[<KLCE]*$/, "")
    .replace(/<([KLCE])(?=<|$)/g, "<")
    .replace(/<+$/, "");
}

const title = (s: string) => s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());

/** YYMMDD → YYYY-MM-DD. Birth dates are in the past; expiry dates are within the next 20 years. */
export function mrzDate(yymmdd: string, kind: "birth" | "expiry", now = new Date()): string | null {
  if (!/^\d{6}$/.test(yymmdd)) return null;
  const yy = +yymmdd.slice(0, 2), mm = +yymmdd.slice(2, 4), dd = +yymmdd.slice(4, 6);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const cur = now.getFullYear() % 100;
  const century = kind === "birth" ? (yy > cur ? 1900 : 2000) : yy > cur + 20 ? 1900 : 2000;
  const d = new Date(Date.UTC(century + yy, mm - 1, dd));
  if (d.getUTCDate() !== dd) return null;
  return d.toISOString().slice(0, 10);
}

/** Parses TD3 lines. Returns null when the lines can't be a passport. */
export function parseTd3(l1: string, l2: string, now = new Date()): PassportMrz | null {
  l1 = fit(cleanLine(l1));
  l2 = fitLine2(cleanLine(l2));
  if (l1[0] !== "P") return null;

  const issuingCode = alpha(l1.slice(2, 5)).replace(/</g, "");
  const names = cleanNames(alpha(l1.slice(5)));
  const [sur, given = ""] = names.split("<<");
  const surname = title(sur.replace(/</g, " ").trim());
  const givenNames = title(given.replace(/</g, " ").trim());
  if (!surname) return null;

  const docRaw = l2.slice(0, 9), docCheck = digits(l2[9]);
  // Passport numbers mix letters and digits; trust the check digit to pick the right reading.
  const docNo = [docRaw, digits(docRaw)].find((v) => checkDigit(v) === docCheck) ?? docRaw;
  const nationalityCode = alpha(l2.slice(10, 13)).replace(/</g, "");
  const dobRaw = digits(l2.slice(13, 19)), dobCheck = digits(l2[19]);
  const sexRaw = l2[20];
  const expRaw = digits(l2.slice(21, 27)), expCheck = digits(l2[27]);
  // Optional personal number: when it holds only filler look-alikes it is empty filler.
  const personalRaw = l2.slice(28, 42);
  const personal = /^[<KLCE]+$/.test(personalRaw) ? "<".repeat(14) : personalRaw, personalCheck = digits(l2[42]);
  const composite = digits(l2[43]);

  const docValid = checkDigit(docNo) === docCheck;
  const dobValid = checkDigit(dobRaw) === dobCheck;
  const expValid = checkDigit(expRaw) === expCheck;
  const personalValid = personal.replace(/</g, "") === "" ? personalCheck === "0" || personalCheck === "<" || checkDigit(personal) === personalCheck : checkDigit(personal) === personalCheck;
  const compositeValid = checkDigit(docNo + docCheck + dobRaw + dobCheck + expRaw + expCheck + personal + personalCheck) === composite;

  return {
    surname,
    givenNames,
    fullName: [givenNames, surname].filter(Boolean).join(" "),
    passportNo: { value: docNo.replace(/</g, ""), valid: docValid },
    nationalityCode,
    nationality: countryName(nationalityCode),
    issuingCode,
    dob: { value: mrzDate(dobRaw, "birth", now), valid: dobValid },
    sex: sexRaw === "M" || sexRaw === "F" ? sexRaw : "X",
    expiry: { value: mrzDate(expRaw, "expiry", now), valid: expValid },
    allValid: docValid && dobValid && expValid && personalValid && compositeValid,
    raw: [l1, l2],
  };
}

export function parseMrzText(text: string, now = new Date()) {
  const lines = findMrzLines(text);
  return lines ? parseTd3(lines[0], lines[1], now) : null;
}

/** Months until expiry (negative when expired). */
export function monthsUntil(iso: string, now = new Date()) {
  const d = new Date(iso + "T00:00:00Z");
  return (d.getUTCFullYear() - now.getUTCFullYear()) * 12 + (d.getUTCMonth() - now.getUTCMonth()) - (d.getUTCDate() < now.getUTCDate() ? 1 : 0);
}

const COUNTRIES: Record<string, string> = {
  LKA: "Sri Lanka", IND: "India", PAK: "Pakistan", BGD: "Bangladesh", NPL: "Nepal", MDV: "Maldives", CHN: "China", JPN: "Japan", KOR: "South Korea",
  SGP: "Singapore", MYS: "Malaysia", THA: "Thailand", IDN: "Indonesia", PHL: "Philippines", VNM: "Vietnam", ARE: "United Arab Emirates", SAU: "Saudi Arabia",
  QAT: "Qatar", OMN: "Oman", KWT: "Kuwait", BHR: "Bahrain", TUR: "Türkiye", GBR: "United Kingdom", IRL: "Ireland", D: "Germany", DEU: "Germany",
  FRA: "France", ITA: "Italy", ESP: "Spain", PRT: "Portugal", NLD: "Netherlands", BEL: "Belgium", CHE: "Switzerland", AUT: "Austria", POL: "Poland",
  SWE: "Sweden", NOR: "Norway", DNK: "Denmark", FIN: "Finland", GRC: "Greece", CZE: "Czechia", HUN: "Hungary", ROU: "Romania", RUS: "Russia", UKR: "Ukraine",
  USA: "United States", CAN: "Canada", MEX: "Mexico", BRA: "Brazil", ARG: "Argentina", AUS: "Australia", NZL: "New Zealand", ZAF: "South Africa",
  EGY: "Egypt", NGA: "Nigeria", KEN: "Kenya", LBN: "Lebanon", JOR: "Jordan", ISR: "Israel", IRN: "Iran", IRQ: "Iraq", AFG: "Afghanistan",
};
export const countryName = (code: string) => COUNTRIES[code] ?? code;
