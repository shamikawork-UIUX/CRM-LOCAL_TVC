"use server";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { can, requireStaff, staffActor, customerScope } from "@/lib/permissions";
import { createCustomerLinkToken } from "@/lib/customer-link";
import { appBaseUrl } from "@/lib/email";

/** Makes a one-time portal sign-in link for staff to copy or send on WhatsApp. */
export async function createSignInLink(customerId: string): Promise<{ url: string } | { error: string }> {
  const u = await requireStaff();
  if (!can(u, "customers.edit")) return { error: "You don't have permission to give customers portal access." };
  const c = await db.customer.findFirst({ where: { id: customerId, ...customerScope(u) } });
  if (!c) return { error: "This customer no longer exists." };
  const token = await createCustomerLinkToken(c.id);
  await logActivity(db, u.organizationId, "CUSTOMER", c.id, staffActor(u), "login_link_created");
  return { url: `${await appBaseUrl()}/portal/link/${token}` };
}
