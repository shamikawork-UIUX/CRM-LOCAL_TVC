import { redirect } from "next/navigation";

/** Old address: all staff now sign in at /login. Kept so bookmarks and earlier emails still work. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = new URLSearchParams(await searchParams);
  redirect(`/login${q.size ? `?${q}` : ""}`);
}
