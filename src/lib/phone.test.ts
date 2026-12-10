import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone, phoneProblem } from "./phone";

describe("phone numbers", () => {
  it("turns any Sri Lankan form into one stored value", () => {
    for (const typed of ["0775676565", "775676565", "94775676565", "+94775676565", "+94 77 567 6565", "077-567-6565", "0094775676565"])
      expect(normalizePhone(typed)).toBe("+94775676565");
  });
  it("shows it grouped", () => {
    expect(formatPhone("0775676565")).toBe("+94 77 567 6565");
    expect(formatPhone("077567")).toBe("+94 77 567");
    expect(formatPhone("")).toBe("");
  });
  it("keeps other countries", () => {
    expect(normalizePhone("+447911123456")).toBe("+447911123456");
    expect(phoneProblem("+447911123456")).toBeNull();
  });
  it("spots numbers that are too short", () => {
    expect(phoneProblem("07756")).toMatch(/10 digits/);
    expect(phoneProblem("0775676565")).toBeNull();
    expect(phoneProblem("")).toBeNull();
  });
});
