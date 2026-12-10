import { describe, expect, it } from "vitest";
import { generatePassword, passwordProblem } from "./passwords";

describe("generatePassword", () => {
  it("makes readable, mixed passwords that differ each time", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const p = generatePassword();
      expect(p).toMatch(/^[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}$/);
      expect(p).not.toMatch(/[01OIl]/);
      expect(passwordProblem(p)).toBeNull();
      seen.add(p);
    }
    expect(seen.size).toBe(50);
  });
  it("rejects short passwords", () => expect(passwordProblem("abc")).toMatch(/8 characters/));
});
