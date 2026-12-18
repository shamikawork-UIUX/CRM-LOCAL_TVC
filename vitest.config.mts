import { defineConfig } from "vitest/config";
import path from "node:path";

// SHOWCASE BUILD: the database tests (*.db.test.ts) run against the in-memory database (src/lib/db.ts),
// which each test file builds fresh with the setup and sample data. No database server is needed.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    exclude: ["**/node_modules/**"],
  },
});
