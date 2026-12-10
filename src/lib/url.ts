import { headers } from "next/headers";
import { networkInterfaces } from "node:os";

/** This machine's local-network address (e.g. 192.168.1.7), so dev links work on phones and other computers. */
function lanIp() {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) return a.address;
  }
  return null;
}

/**
 * Base URL for links we send people (emails, sign-in links).
 * APP_URL wins when it's a real address. Otherwise it's taken from the current request, and
 * "localhost" is swapped for the LAN address, because localhost only works on this computer.
 */
export async function appBaseUrl() {
  const env = process.env.APP_URL?.replace(/\/$/, "");
  if (env && !/\/\/(localhost|127\.0\.0\.1)(:|$)/.test(env)) return env;
  let host = env ? new URL(env).host : "localhost:3000";
  let proto = "http";
  try {
    const h = await headers();
    host = h.get("x-forwarded-host") ?? h.get("host") ?? host;
    proto = h.get("x-forwarded-proto") ?? proto;
  } catch {
    // outside a request (scripts): keep the defaults
  }
  const [name, port] = host.split(":");
  if (name === "localhost" || name === "127.0.0.1") {
    const ip = lanIp();
    if (ip) host = `${ip}${port ? `:${port}` : ""}`;
  }
  return `${proto}://${host}`;
}
