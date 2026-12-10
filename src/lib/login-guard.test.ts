import { describe, expect, it } from "vitest";
import { clearFailures, lockedFor, recordFailure } from "./login-guard";

describe("login guard", () => {
  it("locks an account after 5 wrong passwords, for 15 minutes", () => {
    const t = 1_000_000;
    for (let i = 0; i < 4; i++) recordFailure("staff", "A@x.lk", t + i);
    expect(lockedFor("staff", "a@x.lk", t + 10)).toBe(0);
    recordFailure("staff", "a@x.lk", t + 20);
    expect(lockedFor("staff", "a@x.lk", t + 30)).toBe(15);
    expect(lockedFor("customer", "a@x.lk", t + 30)).toBe(0); // separate kinds
    expect(lockedFor("staff", "a@x.lk", t + 20 + 15 * 60_000 + 1)).toBe(0);
  });
  it("forgets old failures and resets on success", () => {
    recordFailure("customer", "bob", 0);
    for (let i = 0; i < 4; i++) recordFailure("customer", "bob", 20 * 60_000 + i);
    expect(lockedFor("customer", "bob", 20 * 60_000 + 10)).toBe(0);
    clearFailures("customer", "bob");
    recordFailure("customer", "bob", 20 * 60_000 + 20);
    expect(lockedFor("customer", "bob", 20 * 60_000 + 30)).toBe(0);
  });
});
