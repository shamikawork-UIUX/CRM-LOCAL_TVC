import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { applicationAccess } from "@/lib/documents";
import { logActivity } from "@/lib/activity";
import { readLocal, signedDownloadUrl } from "@/lib/storage";
import { contentDisposition } from "@/lib/file-names";

/** Streams or redirects to a document file after an access check; every view is audit-logged. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const file = await db.documentFile.findUnique({ where: { id }, include: { document: true } });
  if (!file) return new NextResponse("Not found", { status: 404 });
  const access = await applicationAccess(file.document.applicationId);
  if (!access) return new NextResponse("Forbidden", { status: 403 });
  await logActivity(db, access.app.organizationId, "APPLICATION", access.app.id, access.actor, "doc_viewed", { document: file.document.name, fileId: file.id });

  const url = await signedDownloadUrl(file.storageKey, file.fileName);
  if (url) return NextResponse.redirect(url);
  const body = await readLocal(file.storageKey);
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": contentDisposition(file.fileName),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
