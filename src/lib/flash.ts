import { cookies } from "next/headers";

/** Undo payloads the toast can send back to `undoLast` (see app/(staff)/undo.ts). */
export type Undo = { kind: "doc_status"; docId: string; status: string } | { kind: "booking_cancel"; bookingId: string };
export type Flash = { id: string; message: string; undo?: Undo; sticky?: boolean };

/** Queues a one-time toast for the next render (call from server actions). */
export async function flash(message: string, undo?: Undo, sticky = false) {
  const value: Flash = { id: Math.random().toString(36).slice(2), message, undo, sticky };
  (await cookies()).set("flash", encodeURIComponent(JSON.stringify(value)), { path: "/", maxAge: 60, sameSite: "lax" });
}

export async function readFlash(): Promise<Flash | null> {
  const raw = (await cookies()).get("flash")?.value;
  if (!raw) return null;
  try {
    return JSON.parse(decodeURIComponent(raw)) as Flash;
  } catch {
    return null;
  }
}
