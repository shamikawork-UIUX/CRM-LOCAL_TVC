import { describe, expect, it } from "vitest";
import { checkDigit, findMrzLines, monthsUntil, parseMrzText, parseTd3 } from "./mrz";

// ICAO 9303 specimen passport (Utopia).
const L1 = "P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<";
const L2 = "L898902C36UTO7408122F1204159ZE184226B<<<<<10";
const NOW = new Date("2026-12-08T00:00:00Z");

describe("mrz", () => {
  it("computes ICAO check digits", () => {
    expect(checkDigit("L898902C3")).toBe("6");
    expect(checkDigit("740812")).toBe("2");
    expect(checkDigit("120415")).toBe("9");
  });

  it("parses the ICAO specimen with every check digit valid", () => {
    const p = parseTd3(L1, L2, NOW)!;
    expect(p.fullName).toBe("Anna Maria Eriksson");
    expect(p.passportNo).toEqual({ value: "L898902C3", valid: true });
    expect(p.dob).toEqual({ value: "1974-08-12", valid: true });
    expect(p.expiry).toEqual({ value: "2012-04-15", valid: true });
    expect(p.sex).toBe("F");
    expect(p.allValid).toBe(true);
  });

  it("finds the MRZ in noisy OCR text and repairs common misreads", () => {
    const ocr = `REPUBLIC OF UTOPIA\nPassport No.\n${L1.replace(/<<<</, "<K<<")}\n${L2.replace("7408122F", "74O8l22F").toLowerCase()} \n`;
    const p = parseMrzText(ocr, NOW)!;
    expect(p.fullName).toBe("Anna Maria Eriksson");
    expect(p.dob.value).toBe("1974-08-12");
    expect(p.allValid).toBe(true);
  });

  it("flags a field whose check digit fails", () => {
    const p = parseTd3(L1, L2.replace("L898902C3", "L898902C8"), NOW)!;
    expect(p.passportNo.valid).toBe(false);
    expect(p.allValid).toBe(false);
  });

  it("maps Sri Lankan passports and picks the right century", () => {
    const l1 = "P<LKAPERERA<<NIMALI<SANDUNI<<<<<<<<<<<<<<<<<";
    const doc = "N1234567<", dob = "950314", exp = "310922";
    const body = `${doc}${checkDigit(doc)}LKA${dob}${checkDigit(dob)}F${exp}${checkDigit(exp)}<<<<<<<<<<<<<<0`;
    const l2 = body + checkDigit(body.slice(0, 10) + body.slice(13, 20) + body.slice(21, 43));
    const p = parseTd3(l1, l2, NOW)!;
    expect(p.fullName).toBe("Nimali Sanduni Perera");
    expect(p.nationality).toBe("Sri Lanka");
    expect(p.dob.value).toBe("1995-03-14");
    expect(p.expiry.value).toBe("2031-09-22");
    expect(p.allValid).toBe(true);
  });

  it("treats misread trailing filler as filler, not name", () => {
    const p = parseMrzText("P<LKAFERNANDO<<KAVYA<SANDAMINI<<KKLLKLLLLLLLLKL\nN8472615<2LKA9607044F2703213<<<<<<<<<L<L<L<<04", NOW)!;
    expect(p.fullName).toBe("Kavya Sandamini Fernando");
    expect(p.allValid).toBe(true);
    const split = parseMrzText("P<LKAFERNANDO<K<KKAVYA<KSANDAMINI<K<KLLLLLLLLLLKLKL\nN8472615<2LKA9607044F2703213<<KK<<L04", NOW)!;
    expect(split.fullName).toBe("Kavya Sandamini Fernando");
    expect(split.allValid).toBe(true);
    expect(parseTd3("P<LKASILVA<<KASUN<KUMARA<<<<<<<<<<<<<<<<<<<<<<<", L2, NOW)!.fullName).toBe("Kasun Kumara Silva");
    expect(parseTd3("P<GBRPAUL<<MICHAEL<<<<<<<<<<<<<<<<<<<<<<<<<<<", L2, NOW)!.surname).toBe("Paul");
  });

  it("returns null when there is no MRZ", () => {
    expect(findMrzLines("Just a photo of a cat")).toBeNull();
  });

  it("counts months to expiry", () => {
    expect(monthsUntil("2027-05-08", NOW)).toBe(5);
    expect(monthsUntil("2026-11-01", NOW)).toBeLessThan(0);
  });
});
