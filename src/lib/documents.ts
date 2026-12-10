import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "./db";
import { logActivity, type Actor } from "./activity";
import { STAGE_LABEL, suggestStage } from "./rules";
import { readAccess } from "./access";

type Tx = Prisma.TransactionClient | typeof db;

/** Resolves who is asking and whether they may access this application. Null = no access. */
export async function applicationAccess(applicationId: string) {
  const s = await auth();
  if (!s?.user) return null;
  const app = await db.application.findUnique({ where: { id: applicationId } });
  if (!app || app.organizationId !== s.user.organizationId) return null;
  if (s.user.role === "CUSTOMER") {
    if (app.customerId !== s.user.id) return null;
    return { app, actor: { type: "CUSTOMER", id: s.user.id, name: s.user.name ?? "Customer" } as Actor, isStaff: false };
  }
  if (s.user.role === "SALES" && app.assignedToId !== s.user.id) {
    const u = await db.user.findUnique({ where: { id: s.user.id } });
    if (!u?.active || readAccess(u.access).scope !== "ALL") return null;
  }
  return { app, actor: { type: "STAFF", id: s.user.id, name: s.user.name ?? "" } as Actor, isStaff: true };
}

/** Moves the application forward automatically when its documents allow it. */
export async function autoAdvance(tx: Tx, applicationId: string, actor: Actor = { type: "SYSTEM" }) {
  const app = await tx.application.findUniqueOrThrow({ where: { id: applicationId }, include: { documents: true } });
  const next = suggestStage(app.stage, app.documents);
  if (!next) return null;
  await tx.application.update({ where: { id: app.id }, data: { stage: next, stageChangedAt: new Date() } });
  await logActivity(tx, app.organizationId, "APPLICATION", app.id, actor.type === "SYSTEM" ? actor : { type: "SYSTEM" }, "stage_changed", { to_stage: STAGE_LABEL[next] });
  return next;
}
