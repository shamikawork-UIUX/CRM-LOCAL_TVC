import { db } from "./db";
import { hashToken, newToken } from "./tokens";

export const LINK_HOURS = 24;

/** A one-time portal sign-in link. Making a new one cancels any earlier unused link. Only the hash is stored. */
export async function createCustomerLinkToken(customerId: string) {
  const token = newToken();
  await db.$transaction([
    db.customerLoginToken.updateMany({ where: { customerId, usedAt: null }, data: { usedAt: new Date() } }),
    db.customerLoginToken.create({ data: { customerId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LINK_HOURS * 3600e3) } }),
  ]);
  return token;
}

/** The customer a link belongs to, if it's still unused and in date. Doesn't use it up. */
export async function peekCustomerLink(token: string) {
  const t = await db.customerLoginToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { customer: true } });
  if (!t || t.usedAt || t.expiresAt < new Date()) return null;
  return t.customer;
}

/**
 * Uses up a link and signs the customer in. It works like a password reset: the old password stops working
 * and they choose their own straight away.
 */
export async function redeemCustomerLink(token: string) {
  const hash = hashToken(token);
  return db.$transaction(async (tx) => {
    const t = await tx.customerLoginToken.findUnique({ where: { tokenHash: hash } });
    if (!t || t.usedAt || t.expiresAt < new Date()) return null;
    const claimed = await tx.customerLoginToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) return null; // someone else used it at the same moment
    return tx.customer.update({ where: { id: t.customerId }, data: { passwordHash: null, mustChangePassword: true } });
  });
}
