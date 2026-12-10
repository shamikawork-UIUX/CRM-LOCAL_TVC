// Display wording and colours shared by every screen (pure; safe on the client).
import type { ConsultationStatus, ConsultationType, DocStatus, Outcome, Stage } from "@prisma/client";

export type Tone = "gray" | "blue" | "amber" | "green" | "red" | "violet";

export const CONSULT_TYPE: Record<ConsultationType, string> = { VIDEO: "Video meeting", OFFICE: "Office visit", HOME: "Home visit" };
export const CONSULT_STATUS: Record<ConsultationStatus, [string, Tone]> = {
  SCHEDULED: ["Scheduled", "blue"],
  ATTENDED: ["Attended", "green"],
  NO_SHOW: ["No-show", "red"],
  CANCELLED: ["Cancelled", "gray"],
};

export type AppLike = { stage: Stage; outcome?: Outcome | null; onHold?: boolean };

/** One status word per application, as in the Figma list and header badges. */
export function appStatus(a: AppLike): [string, Tone] {
  if (a.stage === "CLOSED") return ["Withdrawn", "gray"];
  if (a.onHold) return ["On hold", "amber"];
  switch (a.stage) {
    case "DOCS_PENDING": return ["Documents pending", "gray"];
    case "DOCS_REVIEW": return ["Under review", "blue"];
    case "READY_TO_SUBMIT": return ["Ready to submit", "blue"];
    case "SUBMITTED": return ["Submitted", "violet"];
    case "PROCESSING": return ["Processing", "blue"];
    case "DECISION": return a.outcome === "REJECTED" ? ["Rejected", "red"] : ["Approved", "green"];
    case "HANDED_OVER": return ["Handed over", "green"];
  }
}

/** Dashboard "Visa application status" groups, in bar order. */
export const STATUS_GROUPS = [
  { key: "awaiting", label: "Awaiting documents", color: "#93c5fd" },
  { key: "review", label: "Under review", color: "#60a5fa" },
  { key: "processing", label: "Processing", color: "#2563eb" },
  { key: "decision", label: "Decision received", color: "#1e3a8a" },
  { key: "completed", label: "Completed", color: "#16a34a" },
  { key: "hold", label: "On hold", color: "#f59e0b" },
  { key: "withdrawn", label: "Withdrawn", color: "#90959f" },
] as const;
export function statusGroup(a: AppLike): (typeof STATUS_GROUPS)[number]["key"] {
  if (a.stage === "CLOSED") return "withdrawn";
  if (a.onHold) return "hold";
  if (a.stage === "DOCS_PENDING") return "awaiting";
  if (a.stage === "DOCS_REVIEW" || a.stage === "READY_TO_SUBMIT") return "review";
  if (a.stage === "SUBMITTED" || a.stage === "PROCESSING") return "processing";
  if (a.stage === "DECISION") return "decision";
  return "completed";
}

/** The five customer-visible steps (Overview → Visa progress). */
export const PROGRESS_STEPS = ["Documents", "Submitted", "Processing", "Decision", "Handed over"] as const;
export function progressIndex(stage: Stage) {
  return { DOCS_PENDING: 0, DOCS_REVIEW: 0, READY_TO_SUBMIT: 0, SUBMITTED: 1, PROCESSING: 2, DECISION: 3, HANDED_OVER: 4, CLOSED: -1 }[stage];
}

export const DOC_STATUS: Record<DocStatus, [string, Tone]> = {
  NOT_REQUESTED: ["Not requested", "gray"],
  REQUESTED: ["Waiting for customer", "gray"],
  UPLOADED: ["Awaiting review", "amber"],
  APPROVED: ["Approved", "green"],
  REJECTED: ["Returned", "red"],
  NOT_NEEDED: ["Not needed", "gray"],
  CUSTOMER_HANDLES: ["Customer does it", "blue"],
};

export const UNAVAILABLE_TYPE = { LEAVE: "Leave", PERSONAL: "Personal", OTHER: "Other" } as const;

/** Calendar colours, one per staff member (cycled), plus the fixed legend colours. */
export const STAFF_COLORS = [
  { solid: "#188bf6", soft: "#ebf6ff", text: "#0a5fb8" },
  { solid: "#dc8a0b", soft: "#fff6e6", text: "#b54708" },
  { solid: "#8b5cf6", soft: "#f4eeff", text: "#6941c6" },
  { solid: "#16a34a", soft: "#e7ffe4", text: "#067647" },
  { solid: "#0ea5e9", soft: "#e0f2fe", text: "#0369a1" },
  { solid: "#db2777", soft: "#fce7f3", text: "#be185d" },
];
export const NEEDS_SP = { solid: "#be0024", soft: "#ffeff0", text: "#be0024" };
export const OFF_COLOR = { solid: "#7b7b7b", soft: "#ececec", text: "#475467" };
