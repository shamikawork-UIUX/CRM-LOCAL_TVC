import { describe, expect, it } from "vitest";
import { afterFailure, minutesLeft, type Entry } from "./login-guard";

const fail = (e: Entry | null, ...times: number[]) => times.reduce<Entry | null>((acc, t) => afterFailure(acc, t), e);

describe("login guard", () => {
  it("locks an account after 5 wrong passwords, for 15 minutes", () => {
    const t = 1_000_000;
    const four = fail(null, t, t + 1, t + 2, t + 3);
    expect(minutesLeft(four, t + 10)).toBe(0);
    const five = afterFailure(four, t + 20);
    expect(minutesLeft(five, t + 30)).toBe(15);
    expect(minutesLeft(five, t + 20 + 15 * 60_000 + 1)).toBe(0);
  });
  it("forgets failures older than 15 minutes", () => {
    const e = fail(null, 0, 20 * 60_000, 20 * 60_000 + 1, 20 * 60_000 + 2, 20 * 60_000 + 3);
    expect(minutesLeft(e, 20 * 60_000 + 10)).toBe(0);
  });
});
