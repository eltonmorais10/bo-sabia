import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { buildCaption, buildFacebook } from "./lib/caption.ts";
import { actualSeconds } from "./lib/duration.ts";
import { facebookPublications, instagramPublications, metaEnv, type Kind, type Platform, type Publication } from "./lib/meta.ts";
import { readMetricsCsv } from "./lib/metrics-csv.ts";
import { allPlanItems } from "./lib/plan.ts";
import { loadPost, OUT_DIR, POSTS_DIR, ROOT } from "./lib/post.ts";
import { MetricSchema, type Metric, type Post } from "./lib/schema.ts";
import { runAccounts } from "./accounts-sync.ts";

// Fills metrics[] of every published post from Meta, without typing numbers by hand.
//   npm run metrics:sync -- [--dry-run] [--date=YYYY-MM-DD] [--since=YYYY-MM-DD] [--only=instagram|facebook]
//   npm run metrics:sync -- --csv=<export do Business Suite>.csv [--platform=instagram|facebook] [--dry-run]
//   --link=<slug>=<ID ou link da publicação> (repetível): associa à mão uma publicação que não se associa
//   sozinha (ex.: um post refeito depois de publicado); depois disso o ID fica em published[].
// Each publication is matched to a post by its ID (saved in post.json → published[] after the first
// match), else by the start of its caption (the Kriolu hook), else by the plan date and the kind of
// post (reel or carousel). Anything that does not match exactly one post is listed and left alone.
// Only metrics[] and published[] are written; a second sync on the same day replaces that day's numbers.

const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = process.argv.includes("--dry-run");
const localDate = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const collectedAt = flag("date") ?? localDate();
if (!/^\d{4}-\d{2}-\d{2}$/.test(collectedAt)) fail(`--date: "${collectedAt}" não é YYYY-MM-DD`);

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

// ---------- What we know about each post ----------

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const FINGERPRINT = 40; // characters of the caption's start (the Kriolu hook) that must be equal
const fingerprint = (s: string) => norm(s).slice(0, FINGERPRINT);
const REEL_FORMATS = ["story", "short", "long"];

type Known = { slug: string; post: Post; raw: Record<string, any>; texts: { fp: string; kind: "reel" | "carousel" }[]; dates: { date: string; kind: "reel" | "carousel" }[] };

const known: Known[] = [];
for (const slug of fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR).sort() : []) {
  const file = path.join(POSTS_DIR, slug, "post.json");
  if (!fs.existsSync(file)) continue;
  let post: Post;
  try {
    post = loadPost(slug);
  } catch {
    continue; // an invalid post.json is reported by npm run validate, not here
  }
  const read = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
  const car = path.join(OUT_DIR, `${slug}.carrossel`);
  const reelKind: "reel" | "carousel" = post.format === "carousel" ? "carousel" : "reel";
  const texts = [
    { t: read(path.join(OUT_DIR, `${slug}.caption.txt`)), kind: "reel" as const },
    { t: read(path.join(OUT_DIR, `${slug}.facebook.txt`)), kind: "reel" as const },
    { t: read(path.join(car, "caption.txt")), kind: "carousel" as const },
    { t: read(path.join(car, "facebook.txt")), kind: "carousel" as const },
    { t: buildCaption(post), kind: reelKind },
    { t: buildFacebook(post) ?? "", kind: reelKind },
  ]
    .filter((x) => norm(x.t).length >= FINGERPRINT)
    .map((x) => ({ fp: fingerprint(x.t), kind: x.kind }));
  // Plan items name their post by slug (set by /produce) or, in older items, only by the same title.
  const dates = allPlanItems()
    .filter(({ item }) => item.status === "published" && (item.slug ? item.slug === slug : norm(item.title) === norm(post.title)))
    .map(({ item }) => ({ date: item.date, kind: REEL_FORMATS.includes(item.format) ? ("reel" as const) : ("carousel" as const) }));
  known.push({ slug, post, raw: JSON.parse(fs.readFileSync(file, "utf8")), texts, dates });
}

// Reels and videos match reels (the Page only posts videos as reels); carousels and images match carousels.
const family = (k: Kind) => (k === "reel" || k === "video" ? "reel" : "carousel");

// --link=<slug>=<id or permalink>: the slug has no "=", so the first one separates them.
const links = process.argv
  .filter((a) => a.startsWith("--link="))
  .map((a) => {
    const v = a.slice("--link=".length);
    const i = v.indexOf("=");
    return { slug: v.slice(0, i), ref: v.slice(i + 1).trim() };
  });
for (const l of links) if (!l.ref || !fs.existsSync(path.join(POSTS_DIR, l.slug, "post.json"))) fail(`--link: "${l.slug}=${l.ref}" não tem um post e uma publicação válidos`);
const sameLink = (a?: string, b?: string) => !!a && !!b && a.replace(/[?#].*$/, "").replace(/\/$/, "") === b.replace(/[?#].*$/, "").replace(/\/$/, "");

function match(pub: Publication): { slug: string; by: string } | { candidates: string[]; why: string } {
  const linked = links.find((l) => l.ref === pub.id || sameLink(l.ref, pub.permalink));
  if (linked) return { slug: linked.slug, by: "--link" };

  const byId = known.filter((k) => (k.post.published ?? []).some((p) => p.platform === pub.platform && p.id === pub.id));
  if (byId.length === 1) return { slug: byId[0]!.slug, by: "ID" };

  const fp = fingerprint(pub.caption);
  if (fp.length >= 20) {
    const byText = known.filter((k) => k.texts.some((t) => t.fp.startsWith(fp) || fp.startsWith(t.fp)));
    if (byText.length === 1) return { slug: byText[0]!.slug, by: "descrição" };
    if (byText.length > 1) {
      const sameKind = byText.filter((k) => k.texts.some((t) => (t.fp.startsWith(fp) || fp.startsWith(t.fp)) && t.kind === family(pub.kind)));
      if (sameKind.length === 1) return { slug: sameKind[0]!.slug, by: "descrição + tipo" };
      return { candidates: byText.map((k) => k.slug), why: "a descrição começa como a de vários posts" };
    }
  }

  const day = localDate(new Date(pub.publishedAt));
  const byDate = known.filter((k) => k.dates.some((d) => d.date === day && d.kind === family(pub.kind)));
  if (byDate.length === 1) {
    // The caption was there but did not match: probably edited before posting, maybe another publication.
    return { slug: byDate[0]!.slug, by: fp.length >= 20 ? "data do plano + tipo (descrição diferente: confirma)" : "data do plano + tipo" };
  }
  if (byDate.length > 1) return { candidates: byDate.map((k) => k.slug), why: `vários posts publicados a ${day}` };
  return { candidates: [], why: `nenhum post com esta descrição nem publicado a ${day} (${family(pub.kind)})` };
}

// ---------- Collect ----------

let publications: Publication[] = [];
let source: "api" | "csv";
const csv = flag("csv");
if (csv) {
  source = "csv";
  const file = path.resolve(process.cwd(), csv);
  if (!fs.existsSync(file)) fail(`não encontrei ${file}`);
  const platform = flag("platform") as Platform | undefined;
  if (platform && !["instagram", "facebook"].includes(platform)) fail("--platform tem de ser instagram ou facebook");
  try {
    publications = readMetricsCsv(file, platform).publications;
  } catch (e) {
    fail((e as Error).message);
  }
} else {
  source = "api";
  const firstPlan = allPlanItems().filter(({ item }) => item.status === "published").map(({ item }) => item.date).sort()[0];
  const since = flag("since") ?? (firstPlan ? firstPlan.replace(/-\d{2}$/, "-01") : "2026-01-01");
  const only = flag("only");
  let env: ReturnType<typeof metaEnv>;
  try {
    env = metaEnv();
  } catch (e) {
    fail((e as Error).message);
  }
  // One network failing (token, permissions) does not stop the other.
  const failed: string[] = [];
  for (const [name, run] of [
    ["instagram", instagramPublications],
    ["facebook", facebookPublications],
  ] as const) {
    if (only && only !== name) continue;
    try {
      publications.push(...(await run(env, since)));
    } catch (e) {
      failed.push(name);
      console.error(`✗ ${name}: ${(e as Error).message}`);
    }
  }
  if (failed.length && !publications.length) process.exit(1);
  console.log(`Graph API · publicações desde ${since}: ${publications.length}${failed.length ? ` (sem ${failed.join(" e ")})` : ""}`);
}

// ---------- Match and write ----------

const matched: { pub: Publication; k: Known; by: string; metric: Metric; warn?: string }[] = [];
const unmatched: { pub: Publication; why: string; candidates: string[] }[] = [];
for (const pub of publications) {
  const m = match(pub);
  if ("candidates" in m) {
    unmatched.push({ pub, why: m.why, candidates: m.candidates });
    continue;
  }
  const k = known.find((x) => x.slug === m.slug)!;
  const refused = pub.notes.filter((n) => /indisponível/.test(n));
  const metric = MetricSchema.parse({
    collectedAt,
    platform: pub.platform,
    source,
    mediaId: pub.id.startsWith("csv:") ? undefined : pub.id,
    kind: pub.kind,
    ...pub.metrics,
    ...(refused.length ? { notes: refused.join("; ") } : {}),
  });
  const dur = pub.kind === "reel" ? actualSeconds(k.post) : null;
  const warn = m.by.includes("confirma")
    ? `associado só pela data: a descrição "${pub.caption.split("\n")[0]!.slice(0, 50)}" não é a de ${k.slug}`
    : dur && metric.avgWatchTimeSec !== undefined && metric.avgWatchTimeSec > dur * 1.5
      ? `tempo médio ${metric.avgWatchTimeSec} s acima da duração do vídeo (${dur.toFixed(0)} s): confirma a unidade`
      : metric.reach !== undefined && metric.reach > metric.views && metric.views > 0
        ? "mais alcance do que visualizações: confirma os números"
        : undefined;
  matched.push({ pub, k, by: m.by, metric, warn });
}

const pad = (s: string | number | undefined, n: number) => String(s ?? "—").padEnd(n).slice(0, n);
console.log(`\nRecolha de ${collectedAt} (${source}${dryRun ? ", simulação: nada é gravado" : ""})\n`);
console.log(`${pad("post", 28)} ${pad("rede", 9)} ${pad("tipo", 8)} ${pad("publicado", 10)} ${pad("vis.", 7)} ${pad("alc.", 7)} ${pad("gostos", 6)} ${pad("coment.", 7)} ${pad("partil.", 7)} ${pad("guard.", 6)} ${pad("t.méd", 6)} ${pad("3 s", 5)} ${pad("10 s", 5)} associado por`);
for (const { pub, k, by, metric: m, warn } of matched.sort((a, b) => a.pub.publishedAt.localeCompare(b.pub.publishedAt))) {
  console.log(
    `${pad(k.slug, 28)} ${pad(pub.platform, 9)} ${pad(pub.kind, 8)} ${pad(pub.publishedAt.slice(0, 10), 10)} ${pad(m.views, 7)} ${pad(m.reach, 7)} ${pad(m.likes, 6)} ${pad(m.comments, 7)} ${pad(m.shares, 7)} ${pad(m.saves, 6)} ${pad(m.avgWatchTimeSec === undefined ? undefined : `${m.avgWatchTimeSec}s`, 6)} ${pad(m.retention3s === undefined ? undefined : `${m.retention3s}%`, 5)} ${pad(m.retention10s === undefined ? undefined : `${m.retention10s}%`, 5)} ${by}` +
      (warn ? `\n  ! ${warn}` : "") +
      (m.notes ? `\n  · ${m.notes}` : ""),
  );
}
if (unmatched.length) {
  console.log(`\nSem post associado (${unmatched.length}), ficam de fora:`);
  for (const u of unmatched) {
    console.log(`- ${u.pub.platform} ${u.pub.kind} ${u.pub.publishedAt.slice(0, 10)} ${u.pub.permalink ?? u.pub.id}: ${u.why}${u.candidates.length ? ` (${u.candidates.join(", ")})` : ""}`);
    console.log(`  "${u.pub.caption.split("\n")[0]!.slice(0, 80)}"`);
  }
}
const always = [...new Set(publications.flatMap((p) => p.notes.filter((n) => !/indisponível/.test(n))))];
if (always.length) console.log(`\nNão disponível nesta fonte: ${always.join("; ")}.`);

// Page size and growth (followers, YouTube) go with every API sync; a failure there is only reported.
if (source === "api" && !flag("only")) await runAccounts(collectedAt, dryRun).catch((e) => console.error(`✗ páginas: ${(e as Error).message}`));

if (dryRun) {
  console.log(`\nSimulação: ${matched.length} recolha(s) por gravar. Corre sem --dry-run para gravar.`);
  process.exit(0);
}

const touched = new Set<string>();
for (const { pub, k, metric } of matched) {
  const raw = k.raw;
  // Same day, same network, same publication: the new numbers replace the old ones.
  const same = (x: Metric) =>
    x.collectedAt === metric.collectedAt && x.platform === metric.platform && (x.mediaId ?? x.kind ?? "") === (metric.mediaId ?? metric.kind ?? "") && x.source === metric.source;
  raw.metrics = [...((raw.metrics as Metric[] | undefined) ?? []).filter((x) => !same(x)), metric].sort((a, b) => a.collectedAt.localeCompare(b.collectedAt));
  if (!pub.id.startsWith("csv:")) {
    const pubs = ((raw.published as unknown[] | undefined) ?? []).filter((p: any) => !(p.platform === pub.platform && p.id === pub.id));
    raw.published = [...pubs, { platform: pub.platform, kind: pub.kind, id: pub.id, ...(pub.permalink ? { permalink: pub.permalink } : {}), publishedAt: pub.publishedAt }];
  }
  touched.add(k.slug);
}
for (const slug of touched) {
  const k = known.find((x) => x.slug === slug)!;
  fs.writeFileSync(path.join(POSTS_DIR, slug, "post.json"), JSON.stringify(k.raw, null, 2) + "\n");
}
console.log(`\n✓ ${matched.length} recolha(s) gravada(s) em ${touched.size} post(s): ${[...touched].map((s) => path.relative(ROOT, path.join(POSTS_DIR, s))).join(", ") || "—"}`);
