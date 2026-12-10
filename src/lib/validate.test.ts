import { describe, expect, it } from "vitest";
import { amountProblem, dobProblem, emailProblem, emailSuggestion, futureDateProblem, nameProblem, nationalityProblem, normalizeEmail, normalizePassportNo, passportExpiryProblem, passportExpiryWarning, passportNoProblem, referenceProblem, urlProblem } from "./validate";

const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };

describe("email", () => {
  it("accepts normal addresses and tidies them", () => {
    for (const e of ["nimal@gmail.com", "a.b+visa@travelco.lk", "X@Sub.Example.co.uk"]) expect(emailProblem(e)).toBeNull();
    expect(normalizeEmail("  Nimal@GMAIL.com ")).toBe("nimal@gmail.com");
  });
  it("rejects broken ones", () => {
    for (const e of ["nimal", "nimal@", "nimal@gmail", "nim al@gmail.com", "nimal@@gmail.com", "nimal..x@gmail.com", "@gmail.com"]) expect(emailProblem(e)).not.toBeNull();
  });
  it("catches common typos", () => {
    expect(emailSuggestion("nimal@gmial.com")).toBe("nimal@gmail.com");
    expect(emailProblem("nimal@gmail.con")).toMatch(/nimal@gmail.com/);
  });
});

describe("names and passport", () => {
  it("names", () => {
    expect(nameProblem("Nimal Perera")).toBeNull();
    expect(nameProblem("D'Silva-Fernando Jr.")).toBeNull();
    expect(nameProblem("Nimal 2")).toMatch(/numbers/);
    expect(nameProblem("N")).toMatch(/short/);
    expect(nameProblem("@@nimal")).not.toBeNull();
  });
  it("passport numbers", () => {
    expect(passportNoProblem("N1234567")).toBeNull();
    expect(normalizePassportNo(" n 123-4567 ")).toBe("N1234567");
    expect(passportNoProblem("N12")).toMatch(/6 to 9/);
    expect(passportNoProblem("ABCDEFG")).toMatch(/numbers/);
    expect(passportNoProblem("N12345$7")).not.toBeNull();
  });
  it("nationality", () => {
    expect(nationalityProblem("Sri Lankan")).toBeNull();
    expect(nationalityProblem("LKA")).toBeNull();
    expect(nationalityProblem("123")).not.toBeNull();
  });
});

describe("dates", () => {
  it("date of birth", () => {
    expect(dobProblem("1990-05-01")).toBeNull();
    expect(dobProblem(inDays(3))).toMatch(/future/);
    expect(dobProblem("1850-01-01")).toMatch(/120/);
  });
  it("passport expiry", () => {
    expect(passportExpiryProblem("2030-01-01", "1990-01-01")).toBeNull();
    expect(passportExpiryProblem("1980-01-01", "1990-01-01")).toMatch(/after the date of birth/);
    expect(passportExpiryWarning(inDays(-2))).toMatch(/expired/);
    expect(passportExpiryWarning(inDays(60))).toMatch(/6 months/);
    expect(passportExpiryWarning(inDays(400))).toBeNull();
    expect(passportExpiryWarning(inDays(300), inDays(200))).toMatch(/travel date/);
  });
  it("future dates", () => {
    expect(futureDateProblem(inDays(10), "Travel date")).toBeNull();
    expect(futureDateProblem(inDays(-3), "Travel date")).toMatch(/past/);
    expect(futureDateProblem(inDays(3000))).toMatch(/5 years/);
  });
});

describe("other fields", () => {
  it("links, amounts and references", () => {
    expect(urlProblem("https://meet.google.com/abc-defg-hij")).toBeNull();
    expect(urlProblem("meet.google.com/abc")).not.toBeNull();
    expect(urlProblem("javascript:alert(1)")).not.toBeNull();
    expect(amountProblem("15000")).toBeNull();
    expect(amountProblem("15,000.50")).toBeNull();
    expect(amountProblem("-5")).not.toBeNull();
    expect(amountProblem("abc")).not.toBeNull();
    expect(referenceProblem("VFS/2026-1234")).toBeNull();
    expect(referenceProblem("<script>")).not.toBeNull();
  });
});
