import { categoryFiles, isFreeLicense, search, type CommonsInfo } from "./lib/commons.ts";

// Quick check for /plan: how many free-licence images Commons has for a topic, with dates and size,
// so Claude can judge whether enough show the right place and period.
//   npm run images:count -- --category="Category:Cidade Velha" --search="Boazio Santiago" [--from=1550 --to=1620] [--min-height=1500]

const flags = (n: string) => process.argv.filter((a) => a.startsWith(`--${n}=`)).map((a) => a.slice(n.length + 3));
const num = (n: string) => (flags(n)[0] ? Number(flags(n)[0]) : undefined);
const from = num("from");
const to = num("to");
const minHeight = num("min-height") ?? 0;

const found = new Map<string, CommonsInfo>();
for (const c of flags("category")) for (const f of await categoryFiles(c)) found.set(f.title, f);
for (const q of flags("search")) for (const f of await search(q, 30)) found.set(f.title, f);
if (!flags("category").length && !flags("search").length) {
  console.error('Uso: npm run images:count -- --category="Category:..." --search="..." [--from=ano --to=ano]');
  process.exit(1);
}

const year = (f: CommonsInfo) => Number(f.date?.match(/\b(1[0-9]{3}|20[0-9]{2})\b/)?.[1]) || undefined;
const rows = [...found.values()]
  .filter((f) => isFreeLicense(f.license))
  .filter((f) => f.height >= minHeight)
  .map((f) => ({ f, y: year(f) }));
const inPeriod = rows.filter(({ y }) => (from === undefined || (y !== undefined && y >= from)) && (to === undefined || (y !== undefined && y <= to)));

console.log(`${found.size} ficheiros encontrados · ${rows.length} com licença livre${minHeight ? ` e ≥${minHeight}px` : ""}` +
  (from || to ? ` · ${inPeriod.length} com data entre ${from ?? "…"} e ${to ?? "…"}` : ""));
for (const { f, y } of (from || to ? inPeriod : rows).slice(0, 25)) {
  console.log(`- ${f.title}\n  ${f.width}x${f.height} · ${y ?? "sem data"} · ${f.license} · ${f.author.slice(0, 60)}`);
}
console.log("\nO número não chega: confirma a olho que mostram o lugar e a época certos (CLAUDE.md, regras 10–12).");
