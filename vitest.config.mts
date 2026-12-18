import { defineConfig } from "vitest/config";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

// Tests named *.db.test.ts write to a database. They only ever use TEST_DATABASE_URL, and only
// when it is a local database (localhost), so they can never touch the live database.
// Without one they are skipped and the rest still run.
const fromEnvFile = (k: string) =>
  existsSync(".env") ? readFileSync(".env", "utf8").match(new RegExp(`^${k}=(.*)$`, "m"))?.[1].trim().replace(/^["']|["']$/g, "") : undefined;
const testDb = process.env.TEST_DATABASE_URL ?? fromEnvFile("TEST_DATABASE_URL");
const local = !!testDb && ["localhost", "127.0.0.1"].includes(new URL(testDb).hostname);
if (!local) console.warn("Database tests skipped: set TEST_DATABASE_URL in .env to a local database (e.g. postgresql://USER@localhost:5432/visa_crm_test).");

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    fileParallelism: false,
    exclude: ["**/node_modules/**", ...(local ? [] : ["**/*.db.test.ts"])],
    env: local ? { DATABASE_URL: testDb! } : {},
  },
});
