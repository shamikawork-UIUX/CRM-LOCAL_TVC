import { cache } from "react";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/permissions";
import { customerActivity, docProgress, journey, nowCard } from "../../journey";
import type { FeedItem } from "@/components/portal/parts";

/** Everything the customer pages need about one application. Cached per request. */
export const loadApp = cache(async (id: string) => {
  const c = await requireCustomer();
  const a = await db.application.findFirst({
    where: { id, customerId: c.id },
    include: {
      visaType: { include: { country: true } },
      assignedTo: { select: { id: true, name: true, email: true, phone: true, photoKey: true } },
      documents: { orderBy: { sortOrder: "asc" }, include: { files: { orderBy: { version: "desc" }, take: 1 } } },
    },
  });
  if (!a) notFound();
  const p = docProgress(a.documents);
  return { c, a, p, steps: journey(a), now: nowCard(a, p) };
});

export type Loaded = Awaited<ReturnType<typeof loadApp>>;


/** Customer-visible updates for an application, newest first. */
export async function loadFeed(appId: string, take = 30): Promise<FeedItem[]> {
  const rows = await db.activity.findMany({ where: { entityType: "APPLICATION", entityId: appId }, orderBy: { createdAt: "desc" }, take: take * 3 });
  const out: FeedItem[] = [];
  for (const r of rows) {
    const m = customerActivity(r);
    if (m) out.push({ id: r.id, ...m, at: r.createdAt });
    if (out.length >= take) break;
  }
  return out;
}

/** Documents shaped for the client panel, in the order a customer should tackle them. */
export function panelDocs(a: Loaded["a"]) {
  const shape = (d: Loaded["a"]["documents"][number]) => ({
    id: d.id, name: d.name, status: d.status, required: d.required, instructions: d.instructions,
    rejectionNote: d.rejectionNote, dueAt: d.dueAt?.toISOString() ?? null, fileId: d.files[0]?.id ?? null,
    original: d.handledBy === "UPLOAD_AND_ORIGINAL",
  });
  return {
    todo: a.documents.filter((d) => d.status === "REQUESTED" || d.status === "REJECTED")
      .sort((x, y) => Number(y.status === "REJECTED") - Number(x.status === "REJECTED") || Number(y.required) - Number(x.required)).map(shape),
    submitted: a.documents.filter((d) => d.status === "UPLOADED" || d.status === "APPROVED").map(shape),
    // things to do themselves, plus originals to bring to the appointment
    tasks: [
      ...a.documents.filter((d) => d.status === "CUSTOMER_HANDLES").map(shape),
      ...a.documents.filter((d) => d.handledBy === "UPLOAD_AND_ORIGINAL" && d.status !== "NOT_NEEDED")
        .map((d) => ({ ...shape(d), id: `orig-${d.id}`, name: `Bring the original: ${d.name}`, instructions: "Take it with you to your appointment." })),
    ],
  };
}
