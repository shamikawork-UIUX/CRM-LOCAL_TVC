import type { DocStatus, Outcome, Stage } from "@prisma/client";

/** Customer-facing helpers for the portal: the visa journey, document progress, trip countdown. */

export type StepState = "done" | "current" | "upcoming" | "problem";
export type JourneyStep = { key: string; title: string; text: string; icon: string; state: StepState; at: Date | null };

type JourneyApp = {
  stage: Stage; outcome: Outcome | null; onHold: boolean;
  createdAt: Date; submittedAt: Date | null; decisionAt: Date | null; handedOverAt: Date | null; stageChangedAt: Date;
};

const ORDER: Record<Stage, number> = { DOCS_PENDING: 0, DOCS_REVIEW: 0, READY_TO_SUBMIT: 0, SUBMITTED: 1, PROCESSING: 2, DECISION: 3, HANDED_OVER: 4, CLOSED: -1 };

export function journey(a: JourneyApp): JourneyStep[] {
  const at = ORDER[a.stage];
  const steps: Omit<JourneyStep, "state">[] = [
    { key: "docs", title: "Your documents", text: "You upload them, we check every page.", icon: "folder", at: a.createdAt },
    { key: "submitted", title: "Application submitted", text: "We send your application to the embassy.", icon: "upload", at: a.submittedAt },
    { key: "processing", title: "Embassy processing", text: "The embassy reviews it. This part takes the longest.", icon: "clock", at: a.stage === "PROCESSING" ? a.stageChangedAt : null },
    { key: "decision", title: "Decision", text: "We tell you the moment we hear back.", icon: "file-check", at: a.decisionAt },
    { key: "handover", title: "Passport back to you", text: "Collect your passport with the visa inside.", icon: "passport", at: a.handedOverAt },
  ];
  return steps.map((s, i) => {
    let state: StepState = i < at ? "done" : i === at ? "current" : "upcoming";
    if (a.stage === "HANDED_OVER" && i === 4) state = "done";
    if (i === 3 && a.outcome === "REJECTED" && at >= 3) state = "problem";
    return { ...s, state, at: state === "upcoming" ? null : s.at };
  });
}

/** What the customer should know right now, in one friendly sentence plus what comes next. */
export function nowCard(a: JourneyApp, docs: { todo: number; checking: number }) {
  if (a.stage === "CLOSED") return { title: "This application is closed", text: "Your consultant closed this application. Get in touch if that's unexpected." };
  if (a.onHold) return { title: "We've paused things for a moment", text: "Your consultant will be in touch about what happens next." };
  if (a.outcome === "APPROVED" && a.stage !== "HANDED_OVER") return { title: `Your visa is approved`, text: "We'll let you know when your passport is ready to collect." };
  if (a.outcome === "REJECTED") return { title: "We've received the embassy's decision", text: "Your consultant will call you to talk it through and explain your options." };
  switch (a.stage) {
    case "DOCS_PENDING":
    case "DOCS_REVIEW":
      if (docs.todo > 0) return { title: `${docs.todo} document${docs.todo > 1 ? "s" : ""} to go`, text: `Upload ${docs.todo > 1 ? "them" : "it"} in Documents. A clear phone photo is fine.` };
      if (docs.checking > 0) return { title: "We're checking your documents", text: "Nothing to do for now. We'll message you if anything needs fixing." };
      return { title: "All documents received", text: "We're getting your application ready to submit." };
    case "READY_TO_SUBMIT": return { title: "Your application is ready", text: "We're preparing it for the embassy now." };
    case "SUBMITTED": return { title: "Submitted to the embassy", text: "Now we wait for them to start reviewing it." };
    case "PROCESSING": return { title: "The embassy is reviewing your application", text: "We check in regularly and will tell you as soon as there's news." };
    case "DECISION": return { title: "The decision is in", text: "Your consultant will contact you shortly." };
    case "HANDED_OVER": return { title: "Your passport has been returned", text: "Have a great trip." };
  }
}

export type DocLike = { status: DocStatus; required: boolean };

/** Counts for the progress ring: uploaded or accepted out of everything we asked for. */
export function docProgress(docs: DocLike[]) {
  const asked = docs.filter((d) => ["REQUESTED", "REJECTED", "UPLOADED", "APPROVED"].includes(d.status));
  const done = asked.filter((d) => d.status === "UPLOADED" || d.status === "APPROVED").length;
  return {
    total: asked.length,
    done,
    todo: asked.filter((d) => d.status === "REQUESTED" || d.status === "REJECTED").length,
    checking: asked.filter((d) => d.status === "UPLOADED").length,
    accepted: asked.filter((d) => d.status === "APPROVED").length,
    pct: asked.length ? Math.round((done / asked.length) * 100) : 100,
  };
}

/** "in 42 days", "tomorrow", or null when there's no date / it has passed. */
export function countdown(travel: Date | null, now = new Date()) {
  if (!travel) return null;
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(travel) - day(now)) / 864e5);
  if (days < 0) return null;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

export type Tone = "brand" | "green" | "amber" | "red" | "gray";
type ActivityRow = { action: string; actorType: string; payload: unknown; createdAt: Date };

/**
 * Activity rows the customer should see, in their words. Internal events (views, notes,
 * assignments, delays, undo) return null and stay hidden.
 */
export function customerActivity(a: ActivityRow): { title: string; tone: Tone; tag: string } | null {
  const p = (a.payload ?? {}) as Record<string, unknown>;
  const doc = typeof p.document === "string" ? p.document : null;
  const docs = Array.isArray(p.documents) ? (p.documents as string[]) : [];
  const stage = typeof p.to_stage === "string" ? p.to_stage : null;
  switch (a.action) {
    case "created": return { title: "Application started", tone: "brand", tag: "Started" };
    case "doc_uploaded": return doc ? { title: a.actorType === "CUSTOMER" ? `You uploaded ${doc}` : `We added ${doc} for you`, tone: "brand", tag: "Uploaded" } : null;
    case "doc_approved": return { title: doc ? `${doc} accepted` : docs.length ? `${docs.length} document${docs.length > 1 ? "s" : ""} accepted` : "Documents accepted", tone: "green", tag: "Accepted" };
    case "doc_rejected": return doc ? { title: `${doc} needs a fix`, tone: "red", tag: "Action needed" } : null;
    case "doc_added": return doc ? { title: `We asked for ${doc}`, tone: "amber", tag: "Requested" } : null;
    case "doc_requested": return { title: docs.length ? `We asked for ${docs.length} document${docs.length > 1 ? "s" : ""}` : "Documents requested", tone: "amber", tag: "Requested" };
    case "reminder_sent": return { title: "Reminder sent about your documents", tone: "gray", tag: "Reminder" };
    case "stage_changed": return stage ? { title: `Status: ${stage}`, tone: "brand", tag: "Update" } : null;
    case "outcome": return stage ? { title: `Visa ${stage.toLowerCase()}`, tone: /approv/i.test(stage) ? "green" : "red", tag: "Decision" } : null;
    default: return null;
  }
}

/** Digits for wa.me / tel: links, or null when there's no usable number. */
export function phoneDigits(phone: string | null | undefined) {
  const d = (phone ?? "").replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  return d.replace(/\D/g, "").length >= 7 ? d : null;
}
