import fs from "node:fs";
import path from "node:path";
import { correctionsFor, loadSourceIndexes, sourcesFor, SOURCES_DIR } from "./lib/corrections.ts";
import { ROOT } from "./lib/post.ts";

// Local reference documents and corrections for a topic (search here before the web).
//   npm run sources -- aeroporto do sal
//   npm run sources            (lists every topic folder)

const q = process.argv.slice(2).join(" ").trim();
const list = q ? sourcesFor(q) : loadSourceIndexes();
if (!list.length) console.log(q ? `Sem documentos guardados para "${q}".` : "content/sources/ ainda não tem pastas com index.yaml.");
for (const s of list) {
  console.log(`📁 content/sources/${s.folder}/ · ${s.tema} (${s.keywords.join(", ")})`);
  for (const d of s.documents) {
    const file = d.file ? path.join(SOURCES_DIR, s.folder, d.file) : undefined;
    const state = !file ? "⏳ ainda não guardado" : fs.existsSync(file) ? "✓" : "✗ ficheiro em falta";
    console.log(`  ${state} ${d.title}${d.publisher ? ` · ${d.publisher}` : ""}${d.year ? ` (${d.year})` : ""}${d.pages ? ` · p. ${d.pages}` : ""}`);
    if (d.supports) console.log(`     sustenta: ${d.supports}`);
    if (file && fs.existsSync(file)) console.log(`     ${path.relative(ROOT, file)}`);
  }
}
if (q) {
  for (const c of correctionsFor(q)) {
    console.log(`\n⚠ correção ${c.date} · ${c.title}: ${c.fields.errado ?? ""}\n  → ${c.fields.mudou ?? ""}`);
  }
}
