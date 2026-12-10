"use client";
import { parseMrzText, type PassportMrz } from "./mrz";

export type ScanStage = "loading" | "locating" | "reading" | "checking";
export type ScanProgress = { stage: ScanStage; progress: number };

type Worker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let workerPromise: Promise<Worker> | null = null;
let onProgress: ((p: number) => void) | null = null;

/** One worker per page, served from /public/ocr: the image never leaves the device. */
function getWorker() {
  workerPromise ??= (async () => {
    const { createWorker, PSM } = await import("tesseract.js");
    const w = await createWorker("eng", 1, {
      workerPath: "/ocr/worker.min.js",
      corePath: "/ocr",
      langPath: "/ocr/lang",
      logger: (m) => { if (m.status === "recognizing text") onProgress?.(m.progress); },
    });
    await w.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<", tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "0" });
    return w;
  })();
  workerPromise.catch(() => { workerPromise = null; });
  return workerPromise;
}

const loadImage = (url: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That file isn't an image we can open.")); i.src = url; });

/** Crops a horizontal band (fractions of height), greyscales and stretches contrast for OCR. */
function band(img: HTMLImageElement, from: number, to: number) {
  // ~1400px wide suits Tesseract; upscaling further splits the "<" glyph into "<K".
  const scale = Math.min(1.2, 1400 / img.naturalWidth);
  const sy = Math.round(img.naturalHeight * from), sh = Math.round(img.naturalHeight * (to - from));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(sh * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, sy, img.naturalWidth, sh, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height), px = d.data;
  let lo = 255, hi = 0;
  const g = new Uint8ClampedArray(px.length / 4);
  for (let i = 0; i < g.length; i++) { const v = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; g[i] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = Math.max(1, hi - lo);
  // Gentle contrast stretch; Tesseract binarises better than a hard threshold here.
  for (let i = 0; i < g.length; i++) { const v = Math.min(255, Math.max(0, ((g[i] - lo) / span - 0.5) * 1.6 * 255 + 128)); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; }
  ctx.putImageData(d, 0, 0);
  return c;
}

/**
 * Reads the passport photo page. Tries the bottom band first (where the MRZ sits),
 * then a wider band, then the whole page.
 */
export async function scanPassport(file: File, report: (p: ScanProgress) => void): Promise<PassportMrz | null> {
  const url = URL.createObjectURL(file);
  try {
    report({ stage: "loading", progress: 0.05 });
    const [img, worker] = await Promise.all([loadImage(url), getWorker()]);
    const attempts: [number, number][] = [[0.62, 1], [0.45, 1], [0, 1]];
    const score = (p: PassportMrz) => [p.passportNo.valid, p.dob.valid, p.expiry.valid, p.allValid].filter(Boolean).length;
    let best: PassportMrz | null = null;
    for (let i = 0; i < attempts.length; i++) {
      report({ stage: "locating", progress: 0.15 + i * 0.05 });
      const canvas = band(img, ...attempts[i]);
      onProgress = (p) => report({ stage: "reading", progress: 0.25 + p * 0.6 });
      const { data } = await worker.recognize(canvas);
      report({ stage: "checking", progress: 0.9 });
      const parsed = parseMrzText(data.text);
      if (parsed && (!best || score(parsed) > score(best))) best = parsed;
      if (best?.allValid) break;
    }
    return best;
  } finally {
    onProgress = null;
    URL.revokeObjectURL(url);
  }
}
