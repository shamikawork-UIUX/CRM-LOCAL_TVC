// One-off: give already-uploaded files the "APP-3060 - Passport bio page.pdf" name. Safe to run again.
import { PrismaClient } from "@prisma/client";
import { documentFileName } from "../src/lib/file-names";
import { appRef } from "../src/lib/refs";

const db = new PrismaClient();

async function main() {
  const files = await db.documentFile.findMany({ include: { document: { include: { application: { select: { ref: true } } } } } });
  let n = 0;
  for (const f of files) {
    const name = documentFileName(appRef(f.document.application.ref), f.document.name, f.fileName, f.mime, f.version);
    if (name !== f.fileName) { await db.documentFile.update({ where: { id: f.id }, data: { fileName: name } }); n++; }
  }
  console.log(`renamed ${n} of ${files.length}`);
  const sample = await db.documentFile.findMany({ where: { document: { applicationId: "cmxfnxplg0005x6nswrlj7f9n" } }, select: { fileName: true } });
  console.log(sample.map((s) => s.fileName).join("\n"));
  await db.$disconnect();
}
main();
