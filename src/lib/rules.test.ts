import { describe, expect, it } from "vitest";
import { canReuse, delayReasons, docDueDate, DEFAULT_SETTINGS, initialDocStatus, initialStage, reminderDue, suggestStage } from "./rules";

const d = (s: string) => new Date(s + "T00:00:00Z");
const now = d("2026-12-08");

describe("initial state", () => {
  it("skips the document chase when nothing to collect", () => {
    expect(initialStage("NONE", 0)).toBe("HANDED_OVER");
    expect(initialStage("VISA_ON_ARRIVAL", 0)).toBe("READY_TO_SUBMIT");
    expect(initialStage("EMBASSY_SUBMISSION", 4)).toBe("DOCS_PENDING");
  });
  it("marks customer-handled docs as info only", () => {
    expect(initialDocStatus("CUSTOMER_SUBMITS_DIRECTLY", true)).toBe("CUSTOMER_HANDLES");
    expect(initialDocStatus("AGENCY_COLLECTS", true)).toBe("REQUESTED");
    expect(initialDocStatus("AGENCY_COLLECTS", false)).toBe("NOT_REQUESTED");
  });
});

describe("docDueDate", () => {
  it("uses the normal window when travel is far", () => {
    expect(docDueDate(now, DEFAULT_SETTINGS, d("2027-03-01"), 15)).toEqual(d("2026-12-15"));
  });
  it("pulls earlier when travel is close, but not before tomorrow", () => {
    expect(docDueDate(now, DEFAULT_SETTINGS, d("2026-12-20"), 5)).toEqual(d("2026-12-12"));
    expect(docDueDate(now, DEFAULT_SETTINGS, d("2026-12-10"), 15)).toEqual(d("2026-12-09"));
  });
});

describe("suggestStage", () => {
  it("moves to review when all required docs uploaded, ready when approved", () => {
    expect(suggestStage("DOCS_PENDING", [{ status: "UPLOADED", required: true }, { status: "REQUESTED", required: false }])).toBe("DOCS_REVIEW");
    expect(suggestStage("DOCS_REVIEW", [{ status: "APPROVED", required: true }, { status: "CUSTOMER_HANDLES", required: true }])).toBe("READY_TO_SUBMIT");
    expect(suggestStage("DOCS_PENDING", [{ status: "REQUESTED", required: true }])).toBeNull();
    expect(suggestStage("SUBMITTED", [{ status: "APPROVED", required: true }])).toBeNull();
  });
});

describe("delayReasons", () => {
  const base = { stage: "DOCS_PENDING" as const, stageChangedAt: d("2026-12-01"), processingDays: 15, docs: [] };
  it("is on track by default", () => {
    expect(delayReasons({ ...base, travelDate: d("2027-03-01") }, now)).toEqual([]);
  });
  it("flags overdue docs, stuck stage, close travel and late decisions", () => {
    expect(delayReasons({ ...base, docs: [{ status: "REQUESTED", dueAt: d("2026-12-05") }, { status: "APPROVED", dueAt: d("2026-12-05") }] }, now)).toEqual(["1 document overdue"]);
    expect(delayReasons({ ...base, stageChangedAt: d("2026-11-01") }, now)).toEqual(["37 days in documents pending"]);
    expect(delayReasons({ ...base, travelDate: d("2026-12-18") }, now)).toEqual(["Travel in 10 days, not yet submitted"]);
    expect(delayReasons({ ...base, stage: "SUBMITTED", stageChangedAt: d("2026-11-10"), travelDate: d("2026-12-18") }, now)).toEqual(["Decision overdue (28 days since submission)"]);
    expect(delayReasons({ ...base, stage: "CLOSED", stageChangedAt: d("2020-01-01") }, now)).toEqual([]);
  });
});

describe("reminderDue", () => {
  const doc = { status: "REQUESTED" as const, requestedAt: d("2026-12-04") };
  it("waits for the first interval, then repeats, then stops at max", () => {
    expect(reminderDue(doc, [], DEFAULT_SETTINGS, d("2026-12-06"))).toBe(false);
    expect(reminderDue(doc, [], DEFAULT_SETTINGS, d("2026-12-07"))).toBe(true);
    expect(reminderDue(doc, [d("2026-12-07")], DEFAULT_SETTINGS, d("2026-12-08"))).toBe(false);
    expect(reminderDue(doc, [d("2026-12-07")], DEFAULT_SETTINGS, d("2026-12-10"))).toBe(true);
    expect(reminderDue(doc, [d("2026-12-01"), d("2026-12-02"), d("2026-12-03")], DEFAULT_SETTINGS, d("2026-12-20"))).toBe(false);
    expect(reminderDue({ ...doc, status: "UPLOADED" }, [], DEFAULT_SETTINGS, d("2026-12-20"))).toBe(false);
  });
});

describe("canReuse", () => {
  it("passport needs 6 months validity; photo must be recent; statements never", () => {
    expect(canReuse("passport", { passportExpiry: d("2028-01-01"), uploadedAt: d("2025-01-01") }, now)).toBe(true);
    expect(canReuse("passport", { passportExpiry: d("2027-03-01"), uploadedAt: d("2026-12-01") }, now)).toBe(false);
    expect(canReuse("photo", { uploadedAt: d("2026-10-01") }, now)).toBe(true);
    expect(canReuse("photo", { uploadedAt: d("2026-01-01") }, now)).toBe(false);
    expect(canReuse(null, { uploadedAt: now }, now)).toBe(false);
    expect(canReuse("bank", { uploadedAt: now }, now)).toBe(false);
  });
});
