// Prepares the LOCAL test database named in TEST_DATABASE_URL: creates it if missing, applies the
// migrations and loads the setup data the database tests expect. Works on macOS and Windows.
//   npm run db:test:setup
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const fromEnvFile = (k) =>
  existsSync(".env") ? readFileSync(".env", "utf8").match(new RegExp(`^${k}=(.*)$`, "m"))?.[1].trim().replace(/^["']|["']$/g, "") : undefined;
const url = process.env.TEST_DATABASE_URL || fromEnvFile("TEST_DATABASE_URL");
if (!url) {
  console.error("Set TEST_DATABASE_URL in .env first, e.g. postgresql://postgres:PASSWORD@localhost:5432/visa_crm_test");
  process.exit(1);
}
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
  console.error("Stopped: TEST_DATABASE_URL must be a local database (localhost). The tests delete data.");
  process.exit(1);
}
if (url === (process.env.DATABASE_URL || fromEnvFile("DATABASE_URL"))) {
  console.error("Stopped: TEST_DATABASE_URL must be a different database from DATABASE_URL. The tests delete data.");
  process.exit(1);
}
const env = { ...process.env, DATABASE_URL: url };
for (const cmd of ["npx prisma migrate deploy", "npx tsx prisma/seed.ts"]) {
  const r = spawnSync(cmd, { stdio: "inherit", shell: true, env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
console.log("Test database ready. Run: npm test");
