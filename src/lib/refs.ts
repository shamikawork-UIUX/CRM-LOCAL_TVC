import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

/** Issues the next BK-/APP- number for an organization (atomic increment). */
export async function nextRef(tx: Tx, organizationId: string, kind: "booking" | "application") {
  const field = kind === "booking" ? "bookingSeq" : "appSeq";
  const org = await tx.organization.update({ where: { id: organizationId }, data: { [field]: { increment: 1 } } });
  return kind === "booking" ? org.bookingSeq : org.appSeq;
}

export const bookingRef = (n: number) => `BK-${n}`;
export const appRef = (n: number) => `APP-${n}`;

/** Parses "BK-1040" / "APP-3007" / "1040" from a search box. */
export function parseRef(q: string): number | null {
  const m = q.trim().match(/^(?:bk-|app-)?(\d{3,7})$/i);
  return m ? Number(m[1]) : null;
}
