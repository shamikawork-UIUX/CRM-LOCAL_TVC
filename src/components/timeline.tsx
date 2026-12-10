import { db } from "@/lib/db";
import { ago } from "./ui";

const LABEL: Record<string, string> = {
  created: "created", updated: "updated details", assigned: "changed assignee", consulted: "marked consultation done",
  converted: "converted to application", lost: "marked lost", reopened: "reopened", stage_changed: "moved stage",
  doc_uploaded: "uploaded", doc_approved: "approved", doc_rejected: "asked to re-upload", doc_not_needed: "marked not needed",
  doc_requested: "requested documents", doc_added: "added document", reminder_sent: "sent reminder", marked_delayed: "flagged delayed",
  doc_viewed: "viewed", customer_updated: "updated customer", outcome: "recorded decision",
};

export async function Timeline({ entities }: { entities: { type: string; id: string }[] }) {
  const items = await db.activity.findMany({
    where: { OR: entities.map((e) => ({ entityType: e.type, entityId: e.id })), action: { not: "doc_viewed" } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return (
    <div className="card">
      <h2 className="border-b border-slate-200 px-4 py-2 text-heading font-semibold">Activity</h2>
      <ul className="max-h-96 overflow-y-auto px-4 py-2 text-body">
        {items.length === 0 && <li className="py-2 text-ink-3">No activity yet.</li>}
        {items.map((a) => {
          const p = (a.payload ?? {}) as Record<string, unknown>;
          const detail = [p.document, p.to_stage, p.reason, p.note, Array.isArray(p.documents) ? (p.documents as string[]).join(", ") : null, Array.isArray(p.reasons) ? (p.reasons as string[]).join("; ") : null].filter(Boolean).join(" — ");
          return (
            <li key={a.id} className="border-b border-slate-100 py-2 last:border-0">
              <span className="font-medium">{a.actorName}</span> {LABEL[a.action] ?? a.action}
              {detail && <span className="text-ink-2"> · {detail}</span>}
              <div className="text-small text-ink-3">{ago(a.createdAt)}</div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
