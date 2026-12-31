import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { StaffLogin } from "@/components/staff-login";

export const metadata = { title: "Staff sign in · TVC Visa Management" };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; ready?: string; m?: string }> }) {
  const s = await auth();
  // Only skip the form if the account is still there and active. Trusting the cookie alone would
  // bounce between here and the dashboard forever.
  if (s?.user && s.user.role !== "CUSTOMER" && (await db.user.findFirst({ where: { id: s.user.id, active: true }, select: { id: true } }))) {
    redirect("/dashboard");
  }
  const { error, ready, m } = await searchParams;
  return <StaffLogin error={error} ready={ready} minutes={m} />;
}
