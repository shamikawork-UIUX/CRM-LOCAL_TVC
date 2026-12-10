import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("csv guard", () => {
  it("keeps phone numbers but still neutralises formulas", () => {
    expect(toCsv([["+94 72 610 3005", "+(1) 555-0100"]])).toBe("+94 72 610 3005,+(1) 555-0100");
    expect(toCsv([["+SUM(A1)", "=1+1", "-2+3"]])).toBe("'+SUM(A1),'=1+1,'-2+3");
  });
});
