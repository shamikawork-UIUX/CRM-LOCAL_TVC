import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { applicationAccess, autoAdvance } from "@/lib/documents";
import { logActivity } from "@/lib/activity";
import { newKey, putObject, validateFile } from "@/lib/storage";
import { notifyStaff } from "@/lib/notify";
import { appRef } from "@/lib/refs";
import { documentFileName } from "@/lib/file-names";

const CUSTOMER_CAN_UPLOAD = ["REQUESTED", "REJECTED", "UPLOADED", "NOT_REQUESTED"];

export async function POST(req: Request) {
  const fd = await req.formData();
  const documentId = String(fd.get("documentId") ?? "");
  const file = fd.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });

  const doc = await db.applicationDocument.findUnique({ where: { id: documentId }, include: { files: { orderBy: { version: "desc" }, take: 1 } } });
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const access = await applicationAccess(doc.applicationId);
  if (!access) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!access.isStaff && !CUSTOMER_CAN_UPLOAD.includes(doc.status)) return NextResponse.json({ error: "This document is already approved." }, { status: 400 });

  const mime = file.type || "application/octet-stream";
  const err = validateFile(mime, file.size);
  if (err) return NextResponse.json({ error: err }, { status: 400 });

  const key = newKey(doc.applicationId, file.name);
  await putObject(key, Buffer.from(await file.arrayBuffer()), mime);

  const version = (doc.files[0]?.version ?? 0) + 1;
  const fileName = documentFileName(appRef(access.app.ref), doc.name, file.name, mime, version);
  await db.$transaction(async (tx) => {
    await tx.documentFile.create({
      data: {
        applicationDocumentId: doc.id, storageKey: key, fileName, mime, size: file.size,
        uploadedBy: access.isStaff ? "STAFF" : "CUSTOMER", version,
        source: access.isStaff ? String(fd.get("source") ?? "") || null : null,
      },
    });
    // staff uploading on the customer's behalf counts as checked; customer uploads go to review
    await tx.applicationDocument.update({ where: { id: doc.id }, data: { status: access.isStaff ? "APPROVED" : "UPLOADED", rejectionNote: null, reviewedAt: access.isStaff ? new Date() : null } });
    await logActivity(tx, access.app.organizationId, "APPLICATION", doc.applicationId, access.actor, "doc_uploaded", { document: doc.name, source: access.isStaff ? String(fd.get("source") ?? "") || undefined : undefined });
    await autoAdvance(tx, doc.applicationId);
  });
  if (!access.isStaff && access.app.assignedToId) {
    await notifyStaff(access.app.assignedToId, `${access.actor.type === "CUSTOMER" ? access.actor.name : "Customer"} uploaded ${doc.name} (${appRef(access.app.ref)})`, `/applications/${access.app.id}?tab=documents`);
  }
  return NextResponse.json({ ok: true });
}
