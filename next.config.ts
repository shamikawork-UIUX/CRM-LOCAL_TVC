import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // SHOWCASE BUILD: the in-memory PostgreSQL (WebAssembly) must load from node_modules, not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pglite-prisma-adapter"],
  // Let other devices on the local network load the dev server (hot reload, scripts).
  allowedDevOrigins: ["192.168.1.7", "192.168.1.12", "192.168.*.*", "*.local"],
};

export default nextConfig;
