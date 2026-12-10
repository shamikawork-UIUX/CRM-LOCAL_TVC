import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, writeFile, readFile } from "node:fs/promises";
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

const LOCAL_DIR = path.join(process.cwd(), "uploads");

export function validateFile(mime: string, size: number): string | null {
  if (!ALLOWED_MIME.includes(mime)) return "Only PDF, JPG, PNG or HEIC files are allowed.";
  if (size > MAX_BYTES) return "File is larger than 15 MB.";
  return null;
}

export function newKey(applicationId: string, fileName: string) {
  const ext = path.extname(fileName).toLowerCase().replace(/[^.a-z0-9]/g, "");
  return `applications/${applicationId}/${randomUUID()}${ext}`;
}

/** Stores a file. Uses S3/R2 when configured, else ./uploads (dev). */
export async function putObject(key: string, body: Buffer, mime: string) {
  if (s3) {
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: mime }));
    return;
  }
  // Hosts like Vercel have no lasting disk: files saved there would disappear.
  if (process.env.VERCEL) throw new Error("File storage isn't set up yet. Add the S3_* settings (Cloudflare R2 or S3) in the hosting environment.");
  const full = path.join(LOCAL_DIR, key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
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
  const full = path.join(LOCAL_DIR, key);
  if (!full.startsWith(LOCAL_DIR + path.sep)) throw new Error("bad key");
  return readFile(full);
}
