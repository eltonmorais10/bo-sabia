import fs from "node:fs";
import path from "node:path";
import { actualSeconds, formatOf } from "./lib/duration.ts";
import { loadPost, postDir, ROOT, slugArg } from "./lib/post.ts";
import { isStructured, MetricSchema, type Metric } from "./lib/schema.ts";

// Appends one Insights collection to post.json → metrics[] (history, oldest first).
//   npm run metrics -- <slug> --views=1234 --reach=900 --avg=6.5 --retention3s=31 --followers=4 [--date=YYYY-MM-DD] [--platform=instagram] [--notes="..."]
//   --skip=69 (Instagram "taxa de perdas") can replace --retention3s: retention3s = 100 − skip.
//   Optional: --likes= --comments= --saves= --shares=
//   npm run metrics -- <slug> --list
// Only the metrics field is written: the rest of post.json is left exactly as it was.

const slug = slugArg();
const post = loadPost(slug); // validates the file
const file = path.join(postDir(slug), "post.json");
const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown> & { metrics?: Metric[] };

const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const num = (name: string) => {
  const v = flag(name);
  if (v === undefined) return undefined;
  const n = Number(v.replace(",", ".").replace("%", ""));
  if (!Number.isFinite(n)) {
    console.error(`✗ --${name}: "${v}" não é um número`);
    process.exit(1);
  }
  return n;
};

const duration = actualSeconds(post); // null when the post has no alignment.json

function show(history: Metric[]) {
  if (!history.length) return console.log("(sem métricas)");
  for (const m of history) {
    const watched = duration && m.avgWatchTimeSec !== undefined ? ` · ${Math.round((m.avgWatchTimeSec / duration) * 100)}% do vídeo` : "";
    const perK = m.reach && m.followersGained !== undefined ? ` · ${((m.followersGained / m.reach) * 1000).toFixed(1)} seguidores/1000 alcançados` : "";
    console.log(
      `${m.collectedAt} ${m.platform}: ${m.views} visualizações, ${m.reach ?? "—"} visualizadores, ` +
        `${m.avgWatchTimeSec ?? "—"} s em média${watched}, ${m.retention3s ?? "—"}% aos 3 s, +${m.followersGained ?? "—"} seguidores${perK}` +
        (m.likes !== undefined ? ` · ${m.likes} gostos, ${m.comments ?? 0} comentários, ${m.saves ?? 0} guardados` : "") +
        (m.source ? ` [${m.source}]` : "") +
        (m.notes ? ` (${m.notes})` : ""),
    );
  }
}

const format = isStructured(post) ? formatOf(post) : "antigo";
console.log(`${slug} · formato ${format}${duration ? ` · ${duration.toFixed(1)} s` : ""}`);

if (process.argv.includes("--list")) {
  show(raw.metrics ?? []);
  process.exit(0);
}

const parsed = MetricSchema.safeParse({
  collectedAt: flag("date") ?? new Date().toISOString().slice(0, 10),
  platform: flag("platform") ?? "instagram",
  views: num("views"),
  reach: num("reach"),
  avgWatchTimeSec: num("avg"),
  retention3s: num("retention3s") ?? (num("skip") !== undefined ? Math.round((100 - num("skip")!) * 10) / 10 : undefined),
  followersGained: num("followers"),
  ...(num("skip") !== undefined && { skipRate: num("skip") }),
  ...(num("likes") !== undefined && { likes: num("likes") }),
  ...(num("comments") !== undefined && { comments: num("comments") }),
  ...(num("saves") !== undefined && { saves: num("saves") }),
  ...(num("shares") !== undefined && { shares: num("shares") }),
  ...(flag("notes") ? { notes: flag("notes") } : {}),
});
if (!parsed.success) {
  console.error("✗ valores em falta ou inválidos:");
  for (const i of parsed.error.issues) console.error(`  ${i.path.join(".")}: ${i.message}`);
  console.error("Uso: npm run metrics -- <slug> --views= --reach= --avg= --retention3s= --followers= [--date=] [--platform=]");
  process.exit(1);
}
const m = parsed.data;
// Typed by hand: the numbers are on the screen, so the old required fields stay required here.
const missing = (["reach", "avgWatchTimeSec", "retention3s", "followersGained"] as const).filter((k) => m[k] === undefined);
if (missing.length) {
  console.error(`✗ valores em falta: ${missing.join(", ")} (--avg, --retention3s ou --skip, --followers)`);
  process.exit(1);
}
m.source = "manual";
if (!/^\d{4}-\d{2}-\d{2}$/.test(m.collectedAt)) {
  console.error(`✗ --date: "${m.collectedAt}" não é YYYY-MM-DD`);
  process.exit(1);
}
if (m.reach !== undefined && m.reach > m.views) console.warn("! há mais visualizadores do que visualizações: confirma os números");
if (duration && m.avgWatchTimeSec !== undefined && m.avgWatchTimeSec > duration * 1.5) console.warn(`! tempo médio (${m.avgWatchTimeSec} s) muito acima da duração do vídeo (${duration.toFixed(1)} s)`);

raw.metrics = [...(raw.metrics ?? []), m].sort((a, b) => a.collectedAt.localeCompare(b.collectedAt));
fs.writeFileSync(file, JSON.stringify(raw, null, 2) + "\n");
console.log(`✓ gravado em ${path.relative(ROOT, file)} (${raw.metrics.length} recolha(s))`);
show(raw.metrics);
