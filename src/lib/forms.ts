/** Small helpers for reading FormData in server actions. */
export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};
export const reqStr = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (!v) throw new Error(`${k} is required`);
  return v;
};
export const date = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
};
export const int = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v === null ? null : Number.parseInt(v, 10);
};
