import { PrismaClient } from "@prisma/client";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { expect, test } from "vitest";
import { setupShowcase } from "./showcase";

/** One copy of the app: its own database, built from scratch. */
async function build() {
  const pg = new PGlite();
  type Adapter = NonNullable<ConstructorParameters<typeof PrismaClient>[0]>["adapter"];
  const db = new PrismaClient({ adapter: new PrismaPGlite(pg) as unknown as Adapter });
  await setupShowcase(pg, db);
  const ids: string[] = [];
  const tables = await pg.query<{ table_name: string }>(
    "select table_name from information_schema.columns where table_schema = 'public' and column_name = 'id' order by 1",
  );
  for (const { table_name } of tables.rows) {
    const rows = await pg.query<{ id: string }>(`select id from "${table_name}" order by id`);
    ids.push(...rows.rows.map((r) => `${table_name}:${r.id}`));
  }
  const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@demo.travel" } });
  await pg.close();
  return { ids, admin: admin.id };
}

test("every copy of the app builds the same record ids", async () => {
  const [a, b] = [await build(), await build()];
  expect(a.ids.length).toBeGreaterThan(100);
  expect(b).toEqual(a);
  // nothing was left with a random id
  expect(a.ids.filter((i) => !/:[a-zA-Z]+-\d+$/.test(i))).toEqual([]);
}, 60_000);
