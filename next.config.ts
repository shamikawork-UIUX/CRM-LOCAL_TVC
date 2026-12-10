import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Let other devices on the local network load the dev server (hot reload, scripts).
  allowedDevOrigins: ["192.168.1.7", "192.168.1.12", "192.168.*.*", "*.local"],
};

export default nextConfig;
