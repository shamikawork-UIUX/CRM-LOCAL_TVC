// SHOWCASE BUILD: no database server. A full PostgreSQL (PGlite) runs inside the app's memory,
// so every page and action works as usual, but nothing is kept once the app stops.
import { PrismaClient } from "@prisma/client";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { setupShowcase } from "./showcase";

type Showcase = { client: PrismaClient; ready: Promise<void> };
// Kept on globalThis so the data survives hot reloads in development.
const g = globalThis as unknown as { showcase?: Showcase };

function start(): Showcase {
  const pg = new PGlite(); // no data directory = in memory only
  // The adapter is typed against an older Prisma helper package; it works the same at runtime.
  type Adapter = NonNullable<ConstructorParameters<typeof PrismaClient>[0]>["adapter"];
  const raw = new PrismaClient({ adapter: new PrismaPGlite(pg) as unknown as Adapter });
  const ready = setupShowcase(pg, raw);
  ready.catch((e) => console.error("[showcase] Could not build the in-memory database:", e));

  // Every query waits until the tables and sample data exist.
  const extended = raw.$extends({
    query: { $allOperations: async ({ args, query }) => { await ready; return query(args); } },
  });
  const client = new Proxy(extended, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "$transaction") {
        return async (...args: unknown[]) => { await ready; return (value as (...a: unknown[]) => unknown).apply(target, args); };
      }
      return value;
    },
  }) as unknown as PrismaClient;
  return { client, ready };
}

/** The database is created on first use, so importing this file costs nothing. */
export const db = new Proxy({} as PrismaClient, {
  get(_, prop) {
    const client = (g.showcase ??= start()).client;
    const value = Reflect.get(client, prop);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
