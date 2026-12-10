// Copies the on-device OCR engine into /public/ocr so passports are read without any third-party request.
import { copyFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
const out = "public/ocr";
mkdirSync(`${out}/lang`, { recursive: true });
copyFileSync("node_modules/tesseract.js/dist/worker.min.js", `${out}/worker.min.js`);
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"]) copyFileSync(`node_modules/tesseract.js-core/${f}`, `${out}/${f}`);
const lang = `${out}/lang/eng.traineddata.gz`;
if (!existsSync(lang)) {
  const res = await fetch("https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz");
  if (!res.ok) throw new Error(`Could not download the OCR model (${res.status})`);
  writeFileSync(lang, Buffer.from(await res.arrayBuffer()));
}
console.log("OCR assets ready in", out);
