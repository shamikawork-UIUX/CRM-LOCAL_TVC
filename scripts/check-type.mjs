// Fails if a font size outside the design-system type scale is used.
// Allowed: text-display, text-number, text-title, text-heading, text-body-lg, text-body, text-small, text-overline.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const bad = /(?<![\w-])(?:[a-z0-9-]+:)*(text-(?:\[\d[\d.]*(?:px|rem|em)\]|xs|sm|base|lg|[2-9]?xl)|leading-\[\d[\d.]*px\]|tracking-\[-?\d[\d.]*px\]|font-bold|fontSize:\s*\d+|text-(?:slate|gray|zinc|neutral)-\d+|text-\[#(?:667085|475467|101828|172b4d|9d9d9d|828282|7a7a7a|98a2b3|188bf6|0f6fcc|079455)\])(?![\w-])/g;
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|css)$/.test(f)) files.push(p);
  }
})("src");

let n = 0;
for (const f of files) {
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    for (const m of line.matchAll(bad)) {
      n++;
      console.error(`${f}:${i + 1}  ${m[1]}  → use a type-scale class or a colour token (text-ink / text-ink-2 / text-ink-3 / text-brand / text-success / text-danger)`);
    }
  });
}
if (n) { console.error(`\n${n} off-scale typography class(es).`); process.exit(1); }
console.log("Typography: all sizes on the scale.");
