import { describe, expect, it } from "vitest";
import { canMove, nextStatuses } from "./status-flow";

describe("visa status flow", () => {
  it("starts at submitted while documents are being collected", () => {
    expect(nextStatuses(null)).toEqual(["SUBMITTED", "ON_HOLD"]);
    expect(canMove(null, "APPROVED")).toBe(false);
  });
  it("only hands over an approved visa", () => {
    expect(canMove("PROCESSING", "HANDED_OVER")).toBe(false);
    expect(canMove("APPROVED", "HANDED_OVER")).toBe(true);
  });
  it("closes after hand-over", () => {
    expect(nextStatuses("HANDED_OVER")).toEqual([]);
  });
  it("resumes from hold to the status underneath, or onward", () => {
    expect(nextStatuses("ON_HOLD", "PROCESSING")).toEqual(["PROCESSING", "APPROVED", "REJECTED"]);
    expect(canMove("ON_HOLD", "SUBMITTED", "PROCESSING")).toBe(false);
  });
  it("allows re-saving the current status (to update the customer message)", () => {
    expect(canMove("SUBMITTED", "SUBMITTED")).toBe(true);
  });
});
