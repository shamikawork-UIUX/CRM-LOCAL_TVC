"use server";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/permissions";

/** The customer finished or skipped the portal tour; it won't open by itself again. */
export async function markCustomerTourSeen() {
  const c = await requireCustomer();
  await db.customer.update({ where: { id: c.id }, data: { tourSeenAt: new Date() } });
}
