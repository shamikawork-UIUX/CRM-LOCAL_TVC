import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { readLocal, signedDownloadUrl } from "@/lib/storage";

/** Staff profile photo, for anyone signed in to the same business (staff or their customers). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await auth();
  if (!s?.user) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  const u = await db.user.findUnique({ where: { id }, select: { photoKey: true, organizationId: true } });
  if (!u?.photoKey || u.organizationId !== s.user.organizationId) return new NextResponse("Not found", { status: 404 });
  const url = await signedDownloadUrl(u.photoKey, "photo.jpg");
  if (url) return NextResponse.redirect(url);
  const body = await readLocal(u.photoKey);
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": u.photoKey.endsWith(".png") ? "image/png" : u.photoKey.endsWith(".webp") ? "image/webp" : "image/jpeg",
      // the URL changes with the photo (?v=), so it can be cached for a long time
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
