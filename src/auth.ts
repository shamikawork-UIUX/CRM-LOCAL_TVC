import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { redeemCustomerLink } from "@/lib/customer-link";
import { clearFailures, lockedFor, recordFailure } from "@/lib/login-guard";

export type SessionKind = "ADMIN" | "SALES" | "CUSTOMER";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: SessionKind; organizationId: string } & DefaultSession["user"];
  }
  interface User {
    role?: SessionKind;
    organizationId?: string;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // SHOWCASE BUILD: runs without a .env file. Only sample data, so a fixed fallback secret is fine.
  secret: process.env.AUTH_SECRET ?? "tvc-showcase-only-not-for-real-data",
  trustHost: true,
  session: { strategy: "jwt", maxAge: 30 * 864e2 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      id: "staff",
      credentials: { email: {}, password: {} },
      async authorize(c) {
        const email = String(c?.email ?? "").toLowerCase().trim();
        if (await lockedFor("staff", email)) return null;
        const user = await db.user.findUnique({ where: { email } });
        if (!user || !user.active || !(await bcrypt.compare(String(c?.password ?? ""), user.passwordHash))) {
          await recordFailure("staff", email);
          return null;
        }
        await clearFailures("staff", email);
        return { id: user.id, name: user.name, email: user.email, role: user.role, organizationId: user.organizationId };
      },
    }),
    Credentials({
      id: "customer",
      credentials: { username: {}, password: {} },
      async authorize(c) {
        const username = String(c?.username ?? "").toLowerCase().trim();
        if (!username || (await lockedFor("customer", username))) return null;
        const cu = await db.customer.findUnique({ where: { username } });
        if (!cu?.passwordHash || !(await bcrypt.compare(String(c?.password ?? ""), cu.passwordHash))) {
          await recordFailure("customer", username);
          return null;
        }
        await clearFailures("customer", username);
        return { id: cu.id, name: cu.fullName, email: cu.email, role: "CUSTOMER", organizationId: cu.organizationId };
      },
    }),
    Credentials({
      // one-time link a staff member shares (see lib/customer-link.ts)
      id: "customer-link",
      credentials: { token: {} },
      async authorize(c) {
        const token = String(c?.token ?? "");
        const cu = token ? await redeemCustomerLink(token) : null;
        if (!cu) return null;
        return { id: cu.id, name: cu.fullName, email: cu.email, role: "CUSTOMER", organizationId: cu.organizationId };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.role = user.role;
        token.org = user.organizationId;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid as string;
      session.user.role = token.role as SessionKind;
      session.user.organizationId = token.org as string;
      return session;
    },
  },
});
