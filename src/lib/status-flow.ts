// Which visa statuses can follow which. Shared by the status dialog and the server action,
// so staff can only move an application forward one valid step (or put it on hold).

export type VisaStatus = "SUBMITTED" | "PROCESSING" | "APPROVED" | "REJECTED" | "HANDED_OVER" | "ON_HOLD";
/** `null` = still collecting documents (nothing lodged yet). */
export type CurrentStatus = VisaStatus | null;

const NEXT: Record<string, VisaStatus[]> = {
  NONE: ["SUBMITTED", "ON_HOLD"],
  SUBMITTED: ["PROCESSING", "APPROVED", "REJECTED", "ON_HOLD"],
  PROCESSING: ["APPROVED", "REJECTED", "ON_HOLD"],
  APPROVED: ["HANDED_OVER"],
  REJECTED: ["SUBMITTED"], // re-lodged after a refusal
  HANDED_OVER: [],
};

/** Statuses offered from the current one. `resume` = the status underneath an ON_HOLD. */
export function nextStatuses(current: CurrentStatus, resume: CurrentStatus = null): VisaStatus[] {
  if (current === "ON_HOLD") return [...(resume ? [resume] : []), ...NEXT[resume ?? "NONE"].filter((s) => s !== "ON_HOLD")];
  return NEXT[current ?? "NONE"];
}

export function canMove(current: CurrentStatus, to: string, resume: CurrentStatus = null): boolean {
  return to === current || (nextStatuses(current, resume) as string[]).includes(to);
}

export const STATUS_LABEL: Record<VisaStatus, string> = {
  SUBMITTED: "Submitted", PROCESSING: "Processing", APPROVED: "Approved", REJECTED: "Rejected", HANDED_OVER: "Handed over", ON_HOLD: "On hold",
};

/** What the current state means, written from the real state (never a guess about the next one). */
export function describeCurrent(current: CurrentStatus): string {
  switch (current) {
    case null: return "Still collecting documents. Mark it submitted once it's lodged with the embassy.";
    case "SUBMITTED": return "Lodged with the embassy, waiting for them to confirm receipt.";
    case "PROCESSING": return "The embassy is working on it.";
    case "APPROVED": return "The visa was approved. Mark it handed over once the customer has their passport.";
    case "REJECTED": return "The visa was refused. If the customer re-applies, mark it submitted again.";
    case "HANDED_OVER": return "Closed. The passport and visa are back with the customer.";
    case "ON_HOLD": return "Paused. Delay alerts are off until you pick a status.";
  }
}

export const NEXT_HELP: Record<VisaStatus, string> = {
  SUBMITTED: "Lodged with the embassy or online portal.",
  PROCESSING: "The embassy has confirmed receipt and is working on it.",
  APPROVED: "The embassy approved the visa.",
  REJECTED: "The embassy refused the visa. Explain the next steps in the customer message.",
  HANDED_OVER: "The passport and visa are back with the customer. This closes the application.",
  ON_HOLD: "Pauses delay alerts until you pick a new status.",
};
