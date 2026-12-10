import type { Outcome, Stage } from "@prisma/client";

/** Customer-friendly wording for each stage. */
export function customerStage(s: Stage, outcome?: Outcome | null, onHold = false) {
  if (s === "CLOSED") return "Withdrawn";
  if (s === "HANDED_OVER") return "Completed";
  if (onHold) return "On hold";
  if (outcome === "APPROVED") return "Visa approved";
  if (outcome === "REJECTED") return "Decision received";
  return {
    DOCS_PENDING: "Waiting for your documents",
    DOCS_REVIEW: "We are checking your documents",
    READY_TO_SUBMIT: "Preparing your application",
    SUBMITTED: "Submitted to the embassy",
    PROCESSING: "Embassy processing",
    DECISION: "Decision received",
  }[s];
}
