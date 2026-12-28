import { search } from "./lib/commons.ts";

const query = process.argv.slice(2).filter((a) => !a.startsWith("--")).join(" ");
if (!query) {
  console.error('Uso: npm run images:search -- "Porto Praya"');
  process.exit(1);
}

for (const r of await search(query)) {
  console.log(`${r.title}`);
  console.log(`  ${r.width}x${r.height} · ${r.date ?? "sem data"} · ${r.license || "sem licença"} · ${r.author || "sem autor"}`);
  if (r.description) console.log(`  ${r.description.slice(0, 160)}`);
  console.log(`  ${r.pageUrl}\n`);
}
