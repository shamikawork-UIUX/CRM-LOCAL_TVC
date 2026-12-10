// Turns stored activity rows into human sentences (History, Timeline, Activity logs).
type Row = { action: string; actorName: string | null; entityType: string; payload: unknown };
type P = Record<string, unknown>;

const list = (v: unknown) => (Array.isArray(v) ? (v as string[]).join(", ") : "");

/** Verb phrase after the actor's name, e.g. "approved a document". */
const VERB: Record<string, (p: P, entity: string) => string> = {
  created: (_p, e) => (e === "BOOKING" ? "created a booking" : e === "APPLICATION" ? "started a visa application" : "created a record"),
  updated: () => "updated details",
  assigned: () => "assigned a booking",
  app_assigned: () => "assigned an application",
  consulted: () => "recorded a consultation as attended",
  no_show: () => "recorded a no-show",
  cancelled: () => "cancelled a booking",
  reopened: () => "reopened a booking",
  not_going_ahead: () => "recorded that a customer isn't going ahead",
  followed_up: () => "logged a follow-up",
  converted: () => "started a visa application",
  meeting_sent: () => "sent meeting details",
  payment_recorded: () => "recorded a payment",
  stage_changed: () => "updated a visa status",
  outcome: () => "recorded a visa decision",
  doc_uploaded: () => "uploaded a document",
  doc_approved: () => "approved a document",
  doc_rejected: () => "returned a document",
  doc_reopened: () => "reopened a document for review",
  doc_not_needed: () => "marked a document not needed",
  doc_requested: () => "requested documents",
  doc_added: () => "added a document",
  doc_viewed: () => "viewed a document",
  reminder_sent: () => "sent a reminder",
  marked_delayed: () => "flagged an application as delayed",
  customer_created: () => "added a new customer",
  customer_updated: () => "updated a customer",
  login_created: () => "created a customer login",
  login_link_created: () => "created a one-time sign-in link",
  undo: () => "undid an action",
  staff_added: () => "added a staff account",
  staff_updated: () => "updated a staff account",
  staff_suspended: () => "suspended a staff account",
  staff_reactivated: () => "reactivated a staff account",
  permissions_changed: () => "changed permissions",
  unavailable_added: () => "added an unavailable period",
  settings_changed: () => "changed settings",
  marketing_exported: () => "exported the marketing list",
};

export function verb(a: Row) {
  return (VERB[a.action] ?? (() => a.action.replace(/_/g, " ")))((a.payload ?? {}) as P, a.entityType);
}

/** Second line with the specifics (document name, status change, reason …). */
export function detail(a: Row) {
  const p = (a.payload ?? {}) as P;
  const parts = [
    p.ref, p.document, p.to ? `→ ${p.to}` : null, p.to_stage ? `Status → ${p.to_stage}` : null,
    p.reason ? `Reason: ${p.reason}` : null, p.note, list(p.documents), list(p.reasons),
  ].filter((x) => typeof x === "string" && x) as string[];
  return parts.join(" · ");
}

/** Sentence for the application timeline, e.g. "Passport approved". */
export function timelineTitle(a: Row) {
  const p = (a.payload ?? {}) as P;
  const doc = typeof p.document === "string" ? p.document : null;
  switch (a.action) {
    case "doc_approved": return doc ? `${doc} approved` : `Documents approved (${list(p.documents)})`;
    case "doc_rejected": return `${doc} returned${p.note ? `: ${p.note}` : ""}`;
    case "doc_uploaded": return a.actorName && p.source ? `Hard copy of ${doc} uploaded` : `${doc} uploaded`;
    case "doc_reopened": return `${doc} reopened for review`;
    case "doc_requested": return `Documents requested${Array.isArray(p.documents) ? ` (${(p.documents as string[]).length})` : ""}`;
    case "doc_added": return `${doc} added to the checklist`;
    case "reminder_sent": return `Reminder sent to the customer for ${list(p.documents) || "outstanding documents"}`;
    case "stage_changed": return `Status changed to ${p.to_stage}`;
    case "outcome": return `Visa ${String(p.to_stage).toLowerCase()}`;
    case "created": return "Visa application created";
    case "app_assigned": return `Assigned to ${p.to}`;
    case "marked_delayed": return `Flagged as delayed: ${list(p.reasons)}`;
    case "updated": return "Application details updated";
    case "undo": return `Undid the last change${doc ? ` to ${doc}` : ""}`;
    default: return `${a.actorName ?? "Someone"} ${verb(a)}`;
  }
}

export const CATEGORY: Record<string, string> = { BOOKING: "Bookings", APPLICATION: "Applications", DOCUMENT: "Documents", CUSTOMER: "Customers", STAFF: "Staff", SETTINGS: "Settings" };
export function category(a: Row) {
  if (a.action.startsWith("doc_") || a.action === "reminder_sent") return "Documents";
  return CATEGORY[a.entityType] ?? a.entityType;
}
