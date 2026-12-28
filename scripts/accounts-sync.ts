import "dotenv/config";
import { ACCOUNTS_FILE, collectAccounts, saveAccounts } from "./lib/accounts.ts";
import { ROOT } from "./lib/post.ts";
import path from "node:path";

// Followers of the Facebook Page, Instagram account and YouTube channel, plus each Short's statistics,
// saved in content/metrics/accounts.json (see scripts/lib/accounts.ts). metrics:sync runs this too.
//   npm run accounts:sync -- [--dry-run] [--date=YYYY-MM-DD] [--verbose]

const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = process.argv.includes("--dry-run");
const localDate = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export async function runAccounts(date: string, dry: boolean) {
  const c = await collectAccounts(date);
  console.log(`\nPáginas (${date}${dry ? ", simulação" : ""})`);
  for (const s of c.snapshots.filter((x) => x.source === "api")) {
    console.log(`- ${s.platform.padEnd(9)} ${String(s.followers).padStart(7)} ${s.platform === "youtube" ? "subscritores" : "seguidores"}${s.posts !== undefined ? ` · ${s.posts} publicações` : ""}${s.views !== undefined ? ` · ${s.views} visualizações` : ""}`);
  }
  const hist = c.snapshots.filter((x) => x.source !== "api");
  if (hist.length) console.log(`  histórico: ${hist.length} dia(s) (${[...new Set(hist.map((h) => `${h.platform} ${h.source}`))].join(", ")})`);
  if (process.argv.includes("--verbose")) {
    for (const p of ["facebook", "instagram"]) {
      const row = hist.filter((h) => h.platform === p).sort((a, b) => a.date.localeCompare(b.date));
      if (row.length) console.log(`    ${p}: ${row.map((h) => `${h.date.slice(5)} ${h.followers}`).join(" · ")}`);
    }
  }
  if (c.videos.length) console.log(`  YouTube: ${c.videos.length} Short(s), ${c.videos.reduce((s, v) => s + v.views, 0)} visualizações`);
  for (const n of c.notes) console.log(`  · ${n}`);
  for (const e of c.errors) console.error(`✗ ${e}`);
  if (!dry && (c.snapshots.length || c.videos.length)) {
    saveAccounts(c);
    console.log(`✓ gravado em ${path.relative(ROOT, ACCOUNTS_FILE)}`);
  }
  return c;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const c = await runAccounts(flag("date") ?? localDate(), dryRun);
  if (!c.snapshots.length && c.errors.length) process.exit(1);
}
