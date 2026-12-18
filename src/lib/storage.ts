import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { contentDisposition } from "./file-names";

export const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/heif"];
export const MAX_BYTES = 15 * 1024 * 1024;

const bucket = process.env.S3_BUCKET;
const s3 = bucket
  ? new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID!,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
      },
    })
  : null;

// SHOWCASE BUILD: without S3, files are kept in memory (lost when the app stops, like the data).
const g = globalThis as unknown as { showcaseFiles?: Map<string, Buffer> };
const memory = (g.showcaseFiles ??= new Map<string, Buffer>());

/** A one-page PDF shown for the sample data's documents, which have no real file behind them. */
function samplePdf() {
  const content = "BT /F1 20 Tf 72 760 Td (Sample document - showcase data) Tj ET";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

export function validateFile(mime: string, size: number): string | null {
  if (!ALLOWED_MIME.includes(mime)) return "Only PDF, JPG, PNG or HEIC files are allowed.";
  if (size > MAX_BYTES) return "File is larger than 15 MB.";
  return null;
}

export function newKey(applicationId: string, fileName: string) {
  const ext = path.extname(fileName).toLowerCase().replace(/[^.a-z0-9]/g, "");
  return `applications/${applicationId}/${randomUUID()}${ext}`;
}

/** Stores a file. Uses S3/R2 when configured, else memory (showcase). */
export async function putObject(key: string, body: Buffer, mime: string) {
  if (s3) {
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: mime }));
    return;
  }
  memory.set(key, body);
}

/** Returns a short-lived URL for S3, or null for local storage (served via the download route). */
export async function signedDownloadUrl(key: string, fileName: string) {
  if (!s3) return null;
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: contentDisposition(fileName) }),
    { expiresIn: 300 },
  );
}

export async function readLocal(key: string) {
  const file = memory.get(key);
  if (file) return file;
  if (key.startsWith("demo/")) return samplePdf();
  throw new Error("File not found");
}
