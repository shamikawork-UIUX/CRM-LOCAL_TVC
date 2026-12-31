// SHOWCASE BUILD: builds the in-memory database when the app starts.
// Creates the tables from prisma/migrations, then the setup data (countries, checklists, library),
// a Super Admin login and the sample data. Everything lives in memory: stopping the app clears it,
// and the next start begins again from the same sample data.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import type { PGlite } from "@electric-sql/pglite";
import type { PrismaClient } from "@prisma/client";
import { seed } from "../../prisma/seed";
import { seedDemo } from "../../prisma/demo";
import { withFixedIds } from "./fixed-ids";

export const SHOWCASE_PASSWORD = "changeme123";

export async function setupShowcase(pg: PGlite, client: PrismaClient) {
  const db = withFixedIds(client);
  const dir = path.join(process.cwd(), "prisma", "migrations");
  const migrations = readdirSync(dir).filter((n) => /^\d+_/.test(n)).sort();
  for (const m of migrations) await pg.exec(readFileSync(path.join(dir, m, "migration.sql"), "utf8"));

  await seed(db);
  const org = await db.organization.findFirstOrThrow();
  await db.user.create({
    data: {
      organizationId: org.id, name: "Super Admin", email: "admin@demo.travel",
      passwordHash: await bcrypt.hash(SHOWCASE_PASSWORD, 10), role: "ADMIN", active: true,
    },
  });
  await seedDemo(db);

  console.log(
    `\n[showcase] In-memory database ready. Nothing is saved: stopping the app resets everything.\n` +
      `[showcase] Super Admin:  admin@demo.travel / ${SHOWCASE_PASSWORD}\n` +
      `[showcase] Consultants:  sara@demo.travel, fathimah@demo.travel, ravi@demo.travel / ${SHOWCASE_PASSWORD}\n`,
  );
}
