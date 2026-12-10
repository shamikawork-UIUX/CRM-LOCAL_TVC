/**
 * Slows down password guessing: after 5 wrong attempts on one account within 15 minutes,
 * that account can't be signed into for 15 minutes. Kept in memory (one server); a restart clears it.
 */
const LIMIT = 5;
const WINDOW = 15 * 60_000;

type Entry = { fails: number[]; lockedUntil: number };
const store: Map<string, Entry> = ((globalThis as { __loginGuard?: Map<string, Entry> }).__loginGuard ??= new Map());

const key = (kind: "staff" | "customer", id: string) => `${kind}:${id.toLowerCase().trim()}`;

/** Minutes left on a lock, or 0 if they may try. */
export function lockedFor(kind: "staff" | "customer", id: string, now = Date.now()) {
  const e = store.get(key(kind, id));
  return e && e.lockedUntil > now ? Math.ceil((e.lockedUntil - now) / 60_000) : 0;
}

export function recordFailure(kind: "staff" | "customer", id: string, now = Date.now()) {
  if (!id.trim()) return;
  const k = key(kind, id);
  const e = store.get(k) ?? { fails: [], lockedUntil: 0 };
  e.fails = [...e.fails.filter((t) => now - t < WINDOW), now];
  if (e.fails.length >= LIMIT) { e.lockedUntil = now + WINDOW; e.fails = []; }
  store.set(k, e);
}

export function clearFailures(kind: "staff" | "customer", id: string) {
  store.delete(key(kind, id));
}
