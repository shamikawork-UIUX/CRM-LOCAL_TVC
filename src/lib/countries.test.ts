import { describe, expect, it } from "vitest";
import { isoCode, suggestCode } from "./countries";

describe("country codes", () => {
  it("uses the real ISO code for known countries", () => {
    expect(isoCode("Canada")).toBe("CA");
    expect(isoCode("  cambodia ")).toBe("KH");
    expect(suggestCode("United Kingdom")).toBe("GB");
  });
  it("never suggests a code that's already taken", () => {
    expect(suggestCode("Canada", ["CA"])).toBe("CN");
    expect(suggestCode("Narnia", ["NA"])).toBe("NR");
    expect(suggestCode("Narnia", ["NA", "NR"])).toBe("NN");
  });
  it("returns empty for an empty name", () => {
    expect(suggestCode("")).toBe("");
  });
});
