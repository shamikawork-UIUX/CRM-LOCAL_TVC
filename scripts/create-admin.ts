// Creates (or resets) a Super Admin login. Use it once on a fresh database, or if every admin is locked out.
//   npm run admin:create -- --email you@company.com --name "Your Name" [--password "at least 8 chars"]
// Without --password a strong one is generated and printed once. The password is stored only as a bcrypt hash.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : undefined; };
const email = arg("email")?.trim().toLowerCase();
const name = arg("name")?.trim() || "Super Admin";
const password = arg("password") ?? randomBytes(9).toString("base64url");

async function main() {
  if (!email || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw new Error("Give a valid --email");
  if (password.length < 8) throw new Error("--password needs at least 8 characters");
  const db = new PrismaClient();
  const org = (await db.organization.findFirst()) ?? (await db.organization.create({ data: { name: "TVC Visa Management" } }));
  const passwordHash = await bcrypt.hash(password, 12);
  await db.user.upsert({
    where: { email },
    create: { organizationId: org.id, name, email, passwordHash, role: "ADMIN", active: true },
    update: { name, passwordHash, role: "ADMIN", active: true, mustChangePassword: false },
  });
  await db.$disconnect();
  console.log(`Super Admin ready: ${email}${arg("password") ? "" : `\nPassword (shown once): ${password}`}\nSign in at /login`);
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
