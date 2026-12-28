import fs from "node:fs";
import path from "node:path";
import { actualSeconds } from "./lib/duration.ts";
import { POSTS_DIR, ROOT } from "./lib/post.ts";
import { isStructured, PostSchema, segmentsOf, type Metric, type Post } from "./lib/schema.ts";
import { stripAudioTags } from "./lib/post.ts";
import { loadCorrections, loadSourceIndexes } from "./lib/corrections.ts";
import YAML from "yaml";
import {
  addDays, allPlanItems, approvedAhead, approvedWarning, calendarInRange, EXPERIMENTS_FILE, loadIdeas, today,
} from "./lib/plan.ts";

// Everything /plan needs before proposing: what exists, what performed, what is due.
//   npm run plan:context -- <start-date> <days>

const [start = today(), daysArg = "7"] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const days = Number(daysArg);
const ideas = loadIdeas();
const ideaBySlug = new Map(ideas.filter((i) => i.slug).map((i) => [i.slug!, i]));

// Carousel kind from carousel.json (2026-11-11): historia, lista or cronologia; older carousels are historia.
const carouselStyle = (slug: string) => {
  const f = path.join(POSTS_DIR, slug, "carousel.json");
  return (fs.existsSync(f) && (JSON.parse(fs.readFileSync(f, "utf8")) as { style?: string }).style) || "historia";
};

// Latest collection per network. A post that went out as reel and as carousel (e.g. Cesária) is
// measured by the kind of its own format, so the averages compare like with like.
type Row = { slug: string; post: Post; latest?: Metric; by: Partial<Record<Metric["platform"], Metric>> };
const PLATFORMS = ["instagram", "facebook"] as const;
const posts: Row[] = [];
for (const slug of fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR).sort() : []) {
  const f = path.join(POSTS_DIR, slug, "post.json");
  if (!fs.existsSync(f)) continue;
  const p = PostSchema.safeParse(JSON.parse(fs.readFileSync(f, "utf8")));
  if (!p.success) continue;
  const m = [...(p.data.metrics ?? [])].sort((a, b) => a.collectedAt.localeCompare(b.collectedAt));
  const own = p.data.format === "carousel" ? "carousel" : "reel";
  const by: Row["by"] = {};
  for (const pl of PLATFORMS) {
    const mine = m.filter((x) => x.platform === pl);
    by[pl] = mine.filter((x) => !x.kind || x.kind === own).at(-1) ?? mine.at(-1);
  }
  posts.push({ slug, post: p.data, latest: m.at(-1), by });
}

console.log(`# Contexto para o plano ${start} (+${days} dias) · hoje ${today()}\n`);
const w = approvedWarning();
console.log(w ?? `✓ ${approvedAhead().length} post(s) aprovado(s) a partir de hoje`);

console.log("\n## Posts feitos (não repetir tema nem facto)");
for (const { slug, post, by } of posts) {
  const idea = ideaBySlug.get(slug);
  const fmt = isStructured(post) ? post.format : "antigo";
  const dur = actualSeconds(post);
  const hook = stripAudioTags(segmentsOf(post)[0]?.text ?? "");
  console.log(`- ${slug} · ${idea?.island ?? "?"} · ${idea?.category ?? "?"} · ${idea?.era ?? "?"} · ${fmt}${dur ? ` · ${dur.toFixed(0)} s` : ""}`);
  console.log(`  gancho: ${hook}`);
  for (const f of post.facts) console.log(`  facto: ${f.claim}`);
  for (const l of PLATFORMS.map((pl) => by[pl]).filter((x): x is Metric => !!x)) {
    console.log(
      `  métricas ${l.platform} (${l.collectedAt}): ${l.views} visualizações, ${l.reach ?? "—"} alcance, ${l.retention3s ?? "—"}% aos 3 s, ${l.retention10s === undefined ? "" : `${l.retention10s}% aos 10 s, `}${l.avgWatchTimeSec ?? "—"} s em média, +${l.followersGained ?? "—"} seguidores, ${l.comments ?? "—"} comentários, ${l.shares ?? "—"} partilhas`,
    );
  }
}

// Averages by category, format and island, from the latest collection of each post, per network
// (Instagram and Facebook measure different things: no reach for Facebook reels, no 3 s retention there).
console.log("\n## Desempenho (última recolha de cada post, por rede)");
if (!posts.some((p) => p.latest)) {
  console.log("Sem métricas ainda: recolhe-as com /metrics sync. Até lá, o plano segue só as regras de equilíbrio.");
} else {
  for (const pl of PLATFORMS) {
    const measured = posts.filter((p) => p.by[pl]);
    if (!measured.length) continue;
    console.log(`### ${pl === "instagram" ? "Instagram" : "Facebook"} (${measured.length} posts)`);
    const groups = (key: (r: Row) => string) => {
      const g = new Map<string, Row[]>();
      for (const r of measured) g.set(key(r), [...(g.get(key(r)) ?? []), r]);
      return [...g.entries()].map(([k, rows]) => {
        // Each average uses only the posts that have that number (the API does not give all of them).
        const avg = (f: (m: Metric) => number | undefined) => {
          const v = rows.map((r) => f(r.by[pl]!)).filter((x): x is number => x !== undefined);
          return v.length ? v.reduce((s, x) => s + x, 0) / v.length : undefined;
        };
        return {
          k,
          n: rows.length,
          ret: avg((m) => m.retention3s),
          ret10: avg((m) => m.retention10s),
          watch: avg((m) => m.avgWatchTimeSec),
          perK: avg((m) => (m.reach && m.followersGained !== undefined ? (m.followersGained / m.reach) * 1000 : undefined)),
          views: avg((m) => m.views) ?? 0,
          talk: avg((m) => (m.comments ?? 0) + (m.shares ?? 0)),
          saves: avg((m) => m.saves),
        };
      // On Facebook the 3 s retention is 95–99% for every reel, so the groups are ordered by the 10 s one.
      }).sort((a, b) => (pl === "facebook" ? (b.ret10 ?? -1) - (a.ret10 ?? -1) : (b.ret ?? -1) - (a.ret ?? -1)) || b.views - a.views);
    };
    for (const [label, key] of [
      ["categoria", (r: Row) => ideaBySlug.get(r.slug)?.category ?? "?"],
      ["formato", (r: Row) => (isStructured(r.post) ? (r.post.format ?? "?") : r.post.format === "carousel" ? `carousel (${carouselStyle(r.slug)})` : "antigo")],
      ["ilha", (r: Row) => ideaBySlug.get(r.slug)?.island ?? "?"],
    ] as const) {
      console.log(`por ${label}:`);
      for (const g of groups(key)) {
        console.log(
          `  ${g.k}: ${g.n} post(s) · ${Math.round(g.views)} visualizações · ${g.ret === undefined ? "—" : `${g.ret.toFixed(0)}%`} aos 3 s · ${g.ret10 === undefined ? "" : `${g.ret10.toFixed(0)}% aos 10 s · `}${g.watch === undefined ? "—" : `${g.watch.toFixed(1)} s`} em média · ${g.perK === undefined ? "—" : g.perK.toFixed(1)} seguidores/1000 · ${g.talk === undefined ? "—" : g.talk.toFixed(0)} comentários+partilhas · ${g.saves === undefined ? "—" : g.saves.toFixed(1)} guardados`,
        );
      }
    }
  }
}

console.log("\n## Já planeado (não repetir; os rejeitados mostram o motivo)");
for (const { file, item } of allPlanItems()) {
  console.log(
    `- ${item.date} ${item.id} [${item.status}] ${item.format} · ${item.island} · ${item.category} · ${item.title}` +
      (item.rejectedReason ? `  ✗ rejeitado: ${item.rejectedReason}` : "") +
      `  (${path.relative(ROOT, file)})`,
  );
}

console.log(`\n## Datas do calendário entre ${start} e ${addDays(start, days - 1)}`);
const cal = calendarInRange(start, days);
if (!cal.length) console.log("nenhuma: nessas semanas o post de data dá lugar a um quiz/pergunta");
for (const { date, entry } of cal) {
  console.log(`- ${date} · ${entry.id} · ${entry.title} [${entry.priority}${entry.verified ? "" : ", por confirmar"}]`);
}

// Provisional rules: progress towards confirming or reverting them. The posts that count are the
// first `posts_needed` plan items produced on or after the start date, or the slugs listed in `posts`.
console.log("\n## Regras em teste (content/experiments.yaml)");
type Experiment = { id: string; started: string; status: string; posts_needed: number; rules: string[]; posts?: string[] };
const exps = fs.existsSync(EXPERIMENTS_FILE) ? ((YAML.parse(fs.readFileSync(EXPERIMENTS_FILE, "utf8")) ?? []) as Experiment[]) : [];
if (!exps.some((e) => e.status === "provisional")) console.log("nenhuma");
for (const e of exps.filter((x) => x.status === "provisional")) {
  const slugs = e.posts?.slice(0, e.posts_needed) ?? allPlanItems()
    .map(({ item }) => item)
    .filter((i) => i.slug && i.date >= e.started && (i.status === "produced" || i.status === "published"))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((i) => i.slug!)
    .filter((s, k, all) => all.indexOf(s) === k)
    .slice(0, e.posts_needed);
  const measuredN = slugs.filter((s) => posts.find((p) => p.slug === s)?.latest).length;
  console.log(`- ${e.id} (desde ${e.started}): ${measuredN}/${e.posts_needed} posts com métricas${slugs.length ? ` (${slugs.join(", ")})` : ""}`);
  for (const r of e.rules) console.log(`  · ${r}`);
  if (measuredN >= e.posts_needed) console.log("  ⚠ já há dados suficientes: compara com os posts anteriores e confirma ou reverte estas regras no CLAUDE.md.");
}

console.log("\n## Correções (seguir sempre a versão corrigida)");
const corr = loadCorrections();
if (!corr.length) console.log("nenhuma");
for (const c of corr) {
  console.log(`- ${c.date} · ${c.title} (temas: ${c.topics.join(", ")})`);
  if (c.fields.mudou) console.log(`  → ${c.fields.mudou}`);
}

console.log("\n## Documentos guardados em content/sources/ (procurar aqui primeiro)");
const idx = loadSourceIndexes();
if (!idx.length) console.log("nenhum");
for (const s of idx) {
  const docs = s.documents.map((d) => `${d.title}${d.file ? "" : " (a guardar)"}`).join("; ");
  console.log(`- ${s.folder}: ${s.tema} — ${docs || "vazio"}`);
}

console.log("\n## Ideias em espera (backlog)");
const backlog = ideas.filter((i) => i.status === "idea" || i.status === "researching");
if (!backlog.length) console.log("nenhuma");
for (const i of backlog) console.log(`- ${i.title}${i.from ? ` (de: ${i.from})` : ""}${i.notes ? ` — ${i.notes}` : ""}`);
