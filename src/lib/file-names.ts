/** File-name helpers for uploaded documents. */

const EXT = /\.([a-z0-9]{1,5})$/i;

/** Extension of an uploaded file, from its name or (when missing) its type. */
export function extFor(original: string, mime: string) {
  const m = original.match(EXT);
  if (m) return `.${m[1].toLowerCase()}`;
  return ({ "application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png", "image/heic": ".heic", "image/heif": ".heif" } as Record<string, string>)[mime] ?? "";
}

/** "APP-3060 - Passport bio page.pdf" ("… v2.pdf" for a re-upload). */
export function documentFileName(ref: string, docName: string, original: string, mime: string, version = 1) {
  const clean = docName.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150) || "Document";
  return `${ref} - ${clean}${version > 1 ? ` v${version}` : ""}${extFor(original, mime)}`;
}

/**
 * Content-Disposition that works for any name. Headers only allow plain ASCII, so names with
 * "—", "é" or Sinhala/Tamil letters get an ASCII fallback plus the real name in filename*.
 */
export function contentDisposition(name: string, kind: "inline" | "attachment" = "inline") {
  const ascii = name.normalize("NFKD").replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "").trim() || "document";
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
