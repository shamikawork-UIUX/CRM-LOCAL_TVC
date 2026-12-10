import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { StaffLogin } from "@/components/staff-login";

export const metadata = { title: "Staff sign in · TVC Visa Management" };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; ready?: string; m?: string }> }) {
  const s = await auth();
  if (s?.user && s.user.role !== "CUSTOMER") redirect("/dashboard");
  const { error, ready, m } = await searchParams;
  return <StaffLogin error={error} ready={ready} minutes={m} />;
}
