import { randomUUID } from "node:crypto";
import { putObject } from "./storage";
import { UserError } from "./safe-action";

const MAX = 400 * 1024;

/**
 * Saves a profile photo sent as a data URL. The browser already cropped and shrank it to a
 * small square JPEG, so it's tiny and loads fast everywhere. Returns the storage key.
 */
export async function savePhoto(userId: string, dataUrl: string) {
  const m = dataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new UserError("That photo couldn't be read. Try a JPG or PNG.");
  const body = Buffer.from(m[2], "base64");
  if (body.length > MAX) throw new UserError("That photo is too large. Try a smaller one.");
  const ext = m[1] === "jpeg" ? "jpg" : m[1];
  const key = `staff/${userId}/${randomUUID()}.${ext}`;
  await putObject(key, body, `image/${m[1]}`);
  return key;
}

export { photoUrl } from "./photo-url";
