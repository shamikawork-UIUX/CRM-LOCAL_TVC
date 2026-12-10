import { describe, expect, it } from "vitest";
import { countdown, docProgress, journey, nowCard } from "./journey";

const base = { outcome: null, onHold: false, createdAt: new Date(2026, 0, 1), submittedAt: null, decisionAt: null, handedOverAt: null, stageChangedAt: new Date(2026, 0, 5) };

describe("journey", () => {
  it("marks earlier steps done and the current one", () => {
    const s = journey({ ...base, stage: "PROCESSING", submittedAt: new Date(2026, 0, 4) });
    expect(s.map((x) => x.state)).toEqual(["done", "done", "current", "upcoming", "upcoming"]);
    expect(s[2].at).toEqual(base.stageChangedAt);
    expect(s[3].at).toBeNull();
  });
  it("shows a refusal as a problem and a handover as finished", () => {
    expect(journey({ ...base, stage: "DECISION", outcome: "REJECTED" })[3].state).toBe("problem");
    expect(journey({ ...base, stage: "HANDED_OVER", outcome: "APPROVED" }).every((x) => x.state === "done")).toBe(true);
  });
});

describe("docProgress", () => {
  it("counts uploaded and accepted as done, ignores documents we didn't ask for", () => {
    const p = docProgress([
      { status: "APPROVED", required: true }, { status: "UPLOADED", required: true },
      { status: "REQUESTED", required: true }, { status: "REJECTED", required: true }, { status: "NOT_NEEDED", required: false },
    ]);
    expect(p).toMatchObject({ total: 4, done: 2, todo: 2, checking: 1, accepted: 1, pct: 50 });
  });
});

describe("nowCard", () => {
  it("tells the customer how many documents are left", () => {
    expect(nowCard({ ...base, stage: "DOCS_PENDING" }, { todo: 2, checking: 0 }).title).toBe("2 documents to go");
    expect(nowCard({ ...base, stage: "DOCS_REVIEW" }, { todo: 0, checking: 3 }).title).toBe("We're checking your documents");
    expect(nowCard({ ...base, stage: "DECISION", outcome: "APPROVED" }, { todo: 0, checking: 0 }).title).toContain("approved");
  });
});

describe("countdown", () => {
  it("counts whole days to travel", () => {
    const now = new Date(2026, 11, 9, 18, 0);
    expect(countdown(new Date(2026, 11, 10, 6, 0), now)).toBe("tomorrow");
    expect(countdown(new Date(2027, 0, 20), now)).toBe("in 42 days");
    expect(countdown(new Date(2026, 11, 1), now)).toBeNull();
  });
});

import { customerActivity, phoneDigits } from "./journey";

describe("customerActivity", () => {
  const row = (action: string, payload: unknown = {}, actorType = "STAFF") => ({ action, payload, actorType, createdAt: new Date() });
  it("words events for the customer and hides internal ones", () => {
    expect(customerActivity(row("doc_uploaded", { document: "Passport" }, "CUSTOMER"))?.title).toBe("You uploaded Passport");
    expect(customerActivity(row("doc_uploaded", { document: "Passport" }))?.title).toBe("We added Passport for you");
    expect(customerActivity(row("doc_rejected", { document: "Bank statement", note: "stamp" }))).toMatchObject({ title: "Bank statement needs a fix", tone: "red" });
    expect(customerActivity(row("outcome", { to_stage: "Approved" }))).toMatchObject({ title: "Visa approved", tone: "green" });
    for (const a of ["doc_viewed", "app_assigned", "marked_delayed", "updated", "undo"]) expect(customerActivity(row(a))).toBeNull();
  });
});

describe("phoneDigits", () => {
  it("keeps a leading plus and digits only", () => {
    expect(phoneDigits("+94 77 123-4567")).toBe("+94771234567");
    expect(phoneDigits("12")).toBeNull();
    expect(phoneDigits(null)).toBeNull();
  });
});
