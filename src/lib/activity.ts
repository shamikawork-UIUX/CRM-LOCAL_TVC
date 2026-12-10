import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { alertFromActivity } from "./alerts";

type Tx = Prisma.TransactionClient | typeof db;

export type Actor =
  | { type: "STAFF"; id: string; name: string }
  | { type: "CUSTOMER"; id: string; name: string }
  | { type: "SYSTEM" };

export async function logActivity(
  tx: Tx,
  organizationId: string,
  entityType: "BOOKING" | "APPLICATION" | "DOCUMENT" | "CUSTOMER" | "STAFF" | "SETTINGS",
  entityId: string,
  actor: Actor,
  action: string,
  payload?: Prisma.InputJsonValue,
) {
  const row = {
    organizationId,
    entityType,
    entityId,
    actorType: actor.type,
    actorId: actor.type === "SYSTEM" ? null : actor.id,
    actorName: actor.type === "SYSTEM" ? "System" : actor.name,
    action,
    payload,
  };
  await tx.activity.create({ data: row });
  // Bell alerts for Super Admins and the consultant who owns the record (see lib/alerts.ts).
  await alertFromActivity(tx as Prisma.TransactionClient, row);
}
