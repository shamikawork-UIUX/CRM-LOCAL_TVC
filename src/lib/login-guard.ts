/**
 * Slows down password guessing: after 5 wrong attempts on one account within 15 minutes,
 * that account can't be signed into for 15 minutes. Kept in the database, so it holds on
 * hosts that run many short-lived copies of the app (e.g. Vercel).
 */
import { db } from "./db";

export const LIMIT = 5;
export const WINDOW = 15 * 60_000;

export type Entry = { fails: number[]; lockedUntil: number };
type Kind = "staff" | "customer";
const key = (kind: Kind, id: string) => `${kind}:${id.toLowerCase().trim()}`;

// ── the rules (pure, unit-tested) ──
export function minutesLeft(e: Entry | null, now: number) {
  return e && e.lockedUntil > now ? Math.ceil((e.lockedUntil - now) / 60_000) : 0;
}
export function afterFailure(e: Entry | null, now: number): Entry {
  const fails = [...(e?.fails ?? []).filter((t) => now - t < WINDOW), now];
  return fails.length >= LIMIT ? { fails: [], lockedUntil: now + WINDOW } : { fails, lockedUntil: e?.lockedUntil ?? 0 };
}

// ── stored ──
async function load(k: string): Promise<Entry | null> {
  const r = await db.loginThrottle.findUnique({ where: { key: k } });
  return r ? { fails: r.fails.map((d) => d.getTime()), lockedUntil: r.lockedUntil?.getTime() ?? 0 } : null;
}

/** Minutes left on a lock, or 0 if they may try. */
export async function lockedFor(kind: Kind, id: string, now = Date.now()) {
  if (!id.trim()) return 0;
  return minutesLeft(await load(key(kind, id)), now);
}

export async function recordFailure(kind: Kind, id: string, now = Date.now()) {
  if (!id.trim()) return;
  const k = key(kind, id);
  const next = afterFailure(await load(k), now);
  const data = { fails: next.fails.map((t) => new Date(t)), lockedUntil: next.lockedUntil ? new Date(next.lockedUntil) : null };
  await db.loginThrottle.upsert({ where: { key: k }, create: { key: k, ...data }, update: data });
}

export async function clearFailures(kind: Kind, id: string) {
  await db.loginThrottle.deleteMany({ where: { key: key(kind, id) } });
}
