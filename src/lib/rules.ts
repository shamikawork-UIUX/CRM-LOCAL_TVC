// Pure business rules (no DB access) — unit tested in rules.test.ts.
import type { DocStatus, ProcessType, Stage, SubmissionMethod, DocHandledBy } from "@prisma/client";

const DAY = 864e5;
export const STAGES: Stage[] = ["DOCS_PENDING", "DOCS_REVIEW", "READY_TO_SUBMIT", "SUBMITTED", "PROCESSING", "DECISION", "HANDED_OVER", "CLOSED"];
/** Stages where nothing more is expected from us or the embassy. */
export const FINISHED_STAGES: Stage[] = ["DECISION", "HANDED_OVER", "CLOSED"];

export const STAGE_LABEL: Record<Stage, string> = {
  DOCS_PENDING: "Documents pending",
  DOCS_REVIEW: "Documents review",
  READY_TO_SUBMIT: "Ready to submit",
  SUBMITTED: "Submitted",
  PROCESSING: "Processing",
  DECISION: "Decision",
  HANDED_OVER: "Handed over",
  CLOSED: "Withdrawn",
};

export const PROCESS_LABEL: Record<ProcessType, string> = {
  NONE: "No visa needed",
  VISA_ON_ARRIVAL: "Visa on arrival",
  E_VISA_CUSTOMER: "E-visa (customer applies)",
  E_VISA_AGENCY: "E-visa (we apply online)",
  EMBASSY_SUBMISSION: "Embassy / VFS submission",
};

export type Settings = { reminderFirstDays: number; reminderEveryDays: number; reminderMax: number; docDueDays: number };
export const DEFAULT_SETTINGS: Settings = { reminderFirstDays: 3, reminderEveryDays: 3, reminderMax: 3, docDueDays: 7 };
export function readSettings(json: unknown): Settings {
  return { ...DEFAULT_SETTINGS, ...(typeof json === "object" && json ? (json as Partial<Settings>) : {}) };
}

export function submissionMethodFor(p: ProcessType): SubmissionMethod {
  if (p === "E_VISA_AGENCY") return "ONLINE";
  if (p === "EMBASSY_SUBMISSION") return "EMBASSY";
  return "CUSTOMER_SELF";
}

/** Status a new document row starts with. */
export function initialDocStatus(handledBy: DocHandledBy, requestNow: boolean): DocStatus {
  if (handledBy === "CUSTOMER_SUBMITS_DIRECTLY") return "CUSTOMER_HANDLES";
  return requestNow ? "REQUESTED" : "NOT_REQUESTED";
}

/** Stage after conversion: countries without a document chase skip ahead. */
export function initialStage(p: ProcessType, docsToCollect: number): Stage {
  if (p === "NONE") return "HANDED_OVER"; // nothing to apply for: done
  if (docsToCollect === 0) return "READY_TO_SUBMIT";
  return "DOCS_PENDING";
}

/**
 * Document due date: the normal window (docDueDays), pulled earlier when travel is close
 * so there is still time to process. Never earlier than tomorrow.
 */
export function docDueDate(now: Date, settings: Settings, travelDate?: Date | null, processingDays = 0): Date {
  let due = now.getTime() + settings.docDueDays * DAY;
  if (travelDate) {
    const latest = travelDate.getTime() - (processingDays + 3) * DAY;
    due = Math.min(due, latest);
  }
  return new Date(Math.max(due, now.getTime() + DAY));
}

const OPEN_DOC: DocStatus[] = ["REQUESTED", "REJECTED"];
const DONE_DOC: DocStatus[] = ["APPROVED", "NOT_NEEDED", "CUSTOMER_HANDLES"];

/** Stage the application should move to based on its documents (only moves forward from doc stages). */
export function suggestStage(current: Stage, docs: { status: DocStatus; required: boolean }[]): Stage | null {
  if (current !== "DOCS_PENDING" && current !== "DOCS_REVIEW") return null;
  const req = docs.filter((d) => d.required);
  if (req.every((d) => DONE_DOC.includes(d.status))) return "READY_TO_SUBMIT";
  if (current === "DOCS_PENDING" && req.every((d) => DONE_DOC.includes(d.status) || d.status === "UPLOADED")) return "DOCS_REVIEW";
  return null;
}

/** Target days in each stage before it counts as stuck (SUBMITTED uses processing days). */
export const STAGE_TARGET_DAYS: Partial<Record<Stage, number>> = {
  DOCS_PENDING: 14,
  DOCS_REVIEW: 2,
  READY_TO_SUBMIT: 3,
  DECISION: 3,
};

export type DelayInput = {
  stage: Stage;
  stageChangedAt: Date;
  travelDate?: Date | null;
  processingDays: number;
  docs: { status: DocStatus; dueAt?: Date | null }[];
};

/** Returns the reasons an application is delayed (empty = on track). */
export function delayReasons(a: DelayInput, now: Date): string[] {
  if (a.stage === "CLOSED" || a.stage === "HANDED_OVER") return [];
  const reasons: string[] = [];
  const days = (ms: number) => Math.floor(ms / DAY);

  const overdue = a.docs.filter((d) => OPEN_DOC.includes(d.status) && d.dueAt && d.dueAt < now).length;
  if (overdue) reasons.push(`${overdue} document${overdue > 1 ? "s" : ""} overdue`);

  const inStage = days(now.getTime() - a.stageChangedAt.getTime());
  if (a.stage === "SUBMITTED" || a.stage === "PROCESSING") {
    if (inStage > a.processingDays) reasons.push(`Decision overdue (${inStage} days since submission)`);
  } else {
    const target = STAGE_TARGET_DAYS[a.stage];
    if (target !== undefined && inStage > target) reasons.push(`${inStage} days in ${STAGE_LABEL[a.stage].toLowerCase()}`);
  }

  if (a.travelDate && STAGES.indexOf(a.stage) < STAGES.indexOf("SUBMITTED")) {
    const left = days(a.travelDate.getTime() - now.getTime());
    if (left < a.processingDays) reasons.push(`Travel in ${left} days, not yet submitted`);
  }
  return reasons;
}

/** Whether a reminder for a requested document is due now. */
export function reminderDue(
  d: { status: DocStatus; requestedAt?: Date | null },
  sent: Date[],
  settings: Settings,
  now: Date,
): boolean {
  if (!OPEN_DOC.includes(d.status) || !d.requestedAt) return false;
  if (sent.length >= settings.reminderMax) return false;
  const last = sent.length ? Math.max(...sent.map((s) => s.getTime())) : null;
  if (last === null) return now.getTime() - d.requestedAt.getTime() >= settings.reminderFirstDays * DAY;
  return now.getTime() - last >= settings.reminderEveryDays * DAY;
}

/**
 * Whether an earlier approved document can be carried into a new application.
 * Passport copy: passport must be valid 6+ more months. Photo: under 6 months old.
 * Bank statements etc. go stale quickly, so only keys listed here are reused.
 */
export const REUSABLE_KEYS = ["passport", "photo", "nic", "birth_certificate", "marriage_certificate"];
export function canReuse(
  reuseKey: string | null | undefined,
  ctx: { passportExpiry?: Date | null; uploadedAt: Date },
  now: Date,
) {
  if (!reuseKey || !REUSABLE_KEYS.includes(reuseKey)) return false;
  if (reuseKey === "passport") return !!ctx.passportExpiry && ctx.passportExpiry.getTime() - now.getTime() > 182 * DAY;
  if (reuseKey === "photo") return now.getTime() - ctx.uploadedAt.getTime() < 180 * DAY;
  return true;
}
