import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { buildCaption, buildFacebook, INSTAGRAM_CAPTION_LIMIT } from "../../scripts/lib/caption.ts";
import { CORRECTIONS_FILE, loadCorrections, loadSourceIndexes, SOURCES_DIR } from "../../scripts/lib/corrections.ts";
import { actualSeconds, estimateSeconds, measuredRate, wordCount } from "../../scripts/lib/duration.ts";
import {
  addDays, allPlanItems, approvedAhead, approvedWarning, CALENDAR_FILE, CATEGORIES, EXPERIMENTS_FILE, ISLANDS,
  loadCalendar, loadIdeas, loadPlan, MIN_APPROVED_AHEAD, PLAN_FORMATS, planFiles, savePlan, today, type PlanItem,
} from "../../scripts/lib/plan.ts";
import { checkPlan } from "../../scripts/lib/plan-rules.ts";
import { OUT_DIR, POSTS_DIR, postDir, ROOT } from "../../scripts/lib/post.ts";
import { checkPost } from "../../scripts/lib/rules.ts";
import { FORMATS, PostSchema, SOURCE_TYPES, TRANSITIONS, type Post } from "../../scripts/lib/schema.ts";

// Read models for the Gestor screens, and the few edits that are not npm scripts
// (saving post.json / carousel.json, Kriolu review, calendar check, corrections, uploads).

const rel = (f: string) => path.relative(ROOT, f);
const readJson = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));
const exists = (f: string) => fs.existsSync(f);

export function postSlugs() {
  return exists(POSTS_DIR)
    ? fs.readdirSync(POSTS_DIR).filter((s) => exists(path.join(POSTS_DIR, s, "post.json"))).sort()
    : [];
}

function loadRaw(slug: string): { post?: Post; error?: string; raw?: unknown } {
  try {
    const raw = readJson(path.join(postDir(slug), "post.json"));
    const r = PostSchema.safeParse(raw);
    return r.success ? { post: r.data, raw } : { raw, error: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n") };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

// The current files to publish (no older versions or narration takes), with clear names for downloading.
export function publishFiles(slug: string) {
  const carDir = path.join(OUT_DIR, `${slug}.carrossel`);
  const files: { file: string; name: string }[] = [];
  const add = (file: string, name: string) => exists(file) && files.push({ file, name });
  // Long test (format "long"): the long video goes to Facebook; the v1 story stays for Instagram,
  // with the caption it was made with (the long one credits more images and passes 2200 characters).
  const long = exists(path.join(postDir(slug), "post.json")) && JSON.parse(fs.readFileSync(path.join(postDir(slug), "post.json"), "utf8")).format === "long";
  add(path.join(OUT_DIR, `${slug}.mp4`), long ? `${slug}-facebook-longo.mp4` : `${slug}.mp4`);
  if (long) {
    add(path.join(OUT_DIR, `${slug}.v1.mp4`), `${slug}-instagram-curto.mp4`);
    add(path.join(OUT_DIR, `${slug}.v1.cover.png`), `${slug}-instagram-curto-capa.png`);
    add(path.join(OUT_DIR, `${slug}.v1.caption.txt`), `${slug}-instagram-curto.txt`);
  }
  add(path.join(OUT_DIR, `${slug}.cover.png`), `${slug}-capa.png`);
  // Cover at 4:5 for a post published as an image (plan item publishAs: image): the feed crops 9:16.
  add(path.join(OUT_DIR, `${slug}.feed.png`), `${slug}-imagem-4x5.png`);
  // Its own texts: the image is a repurpose and can say something other than the reel (e.g. another week's theme).
  add(path.join(OUT_DIR, `${slug}.feed.caption.txt`), `${slug}-imagem-instagram.txt`);
  add(path.join(OUT_DIR, `${slug}.feed.facebook.txt`), `${slug}-imagem-facebook.txt`);
  if (exists(carDir)) {
    for (const f of fs.readdirSync(carDir).filter((f) => f.endsWith(".png")).sort()) add(path.join(carDir, f), `${slug}-slide-${f}`);
  }
  // A post can have both a reel and a carousel (e.g. Cesária): keep both sets of texts, named apart.
  const reelText = exists(path.join(OUT_DIR, `${slug}.caption.txt`)) || exists(path.join(OUT_DIR, `${slug}.facebook.txt`));
  const carPrefix = reelText ? `${slug}-carrossel` : slug;
  for (const [src, name] of [["caption", "instagram"], ["facebook", "facebook"]]) {
    // Long test: Instagram gets the v1 caption (above), not the long one.
    if (!(long && src === "caption")) add(path.join(OUT_DIR, `${slug}.${src}.txt`), `${slug}-${name}.txt`);
    add(path.join(carDir, `${src}.txt`), `${carPrefix}-${name}.txt`);
  }
  return files;
}

// Files produced for a post (video, cover, carousel slides and texts), as /media URLs.
export function outputs(slug: string) {
  const url = (f: string) => `/media/${rel(f)}`;
  const reel = path.join(OUT_DIR, `${slug}.mp4`);
  const cover = path.join(OUT_DIR, `${slug}.cover.png`);
  const carDir = path.join(OUT_DIR, `${slug}.carrossel`);
  const slides = exists(carDir) ? fs.readdirSync(carDir).filter((f) => f.endsWith(".png")).sort().map((f) => url(path.join(carDir, f))) : [];
  const text = (...cands: string[]) => {
    const f = cands.find(exists);
    return f ? fs.readFileSync(f, "utf8") : null;
  };
  const versions = exists(OUT_DIR) ? fs.readdirSync(OUT_DIR).filter((f) => f.startsWith(`${slug}.v`) && f.endsWith(".mp4")).map((f) => url(path.join(OUT_DIR, f))) : [];
  const downloads = publishFiles(slug).map(({ file, name }) => ({ url: url(file), name }));
  // A reel repurposed as an image (plan item publishAs: image, not yet published): show and copy the image's
  // own cover and texts (out/<slug>.feed.*), not the reel's, which may belong to another week's theme.
  const feed = (ext: string) => path.join(OUT_DIR, `${slug}.feed.${ext}`);
  const asImage = exists(feed("png")) && allPlanItems().some(({ item }) => item.slug === slug && item.publishAs === "image" && item.status !== "published");
  const coverFile = asImage ? feed("png") : cover;
  return {
    downloads,
    asImage,
    video: exists(reel) ? url(reel) : null,
    videoMtime: exists(coverFile) ? fs.statSync(coverFile).mtime.toISOString() : exists(reel) ? fs.statSync(reel).mtime.toISOString() : null,
    cover: exists(coverFile) ? url(coverFile) : null,
    slides,
    versions,
    caption: text(...(asImage ? [feed("caption.txt")] : []), path.join(carDir, "caption.txt"), path.join(OUT_DIR, `${slug}.caption.txt`)),
    facebook: text(...(asImage ? [feed("facebook.txt")] : []), path.join(carDir, "facebook.txt"), path.join(OUT_DIR, `${slug}.facebook.txt`)),
  };
}

const ideaFor = (slug: string) => loadIdeas().find((i) => i.slug === slug);

export function postSummary(slug: string) {
  const { post, error } = loadRaw(slug);
  const idea = ideaFor(slug);
  const plan = allPlanItems().find(({ item }) => item.slug === slug)?.item;
  const out = outputs(slug);
  if (!post) return { slug, title: slug, error, idea, plan, outputs: out };
  const issues = safeCheck(post);
  const latest = (p: "instagram" | "facebook") => [...(post.metrics ?? [])].reverse().find((m) => m.platform === p);
  return {
    slug,
    title: post.title,
    format: post.format ?? "antigo",
    status: idea?.status ?? post.status,
    year: idea?.year,
    island: idea?.island,
    category: idea?.category,
    date: plan?.date,
    planId: plan?.id,
    keaReviewed: post.descriptions.kea.reviewed,
    fbKeaReviewed: post.facebook ? post.facebook.keaReviewed : null,
    errors: issues.filter((i) => i.level === "error").length,
    warnings: issues.filter((i) => i.level === "warning").length,
    seconds: actualSeconds(post),
    metrics: { instagram: latest("instagram") ?? null, facebook: latest("facebook") ?? null, count: post.metrics?.length ?? 0 },
    thumb: out.cover ?? out.slides[0] ?? firstImage(post),
    outputs: { video: !!out.video, cover: !!out.cover, slides: out.slides.length, caption: !!out.caption, facebook: !!out.facebook },
  };
}

function firstImage(post: Post) {
  const img = post.images.find((i) => i.credit?.file);
  return img ? `/media/content/posts/${post.slug}/assets/${img.credit!.file}` : null;
}

function safeCheck(post: Post) {
  try {
    return checkPost(post);
  } catch (e) {
    return [{ level: "error" as const, msg: `o validador falhou: ${(e as Error).message}` }];
  }
}

export function postDetail(slug: string) {
  const { post, error, raw } = loadRaw(slug);
  const carFile = path.join(postDir(slug), "carousel.json");
  const carousel = exists(carFile) ? readJson(carFile) : null;
  const assets = path.join(postDir(slug), "assets");
  const files = exists(assets) ? fs.readdirSync(assets).filter((f) => !f.startsWith(".")) : [];
  if (!post) return { slug, error, raw, carousel, files, outputs: outputs(slug) };
  let caption = "";
  let facebook: string | null = null;
  try {
    caption = buildCaption(post);
    facebook = buildFacebook(post);
  } catch {
    /* shown as validator errors */
  }
  const estimate = post.script ? estimateSeconds(post) : null;
  return {
    slug,
    post: raw, // the file as written (key order and extra fields kept); validated above
    carousel,
    files,
    issues: safeCheck(post),
    estimate,
    actual: actualSeconds(post),
    words: post.script ? wordCount(post) : 0,
    rate: measuredRate(),
    caption,
    captionLimit: INSTAGRAM_CAPTION_LIMIT,
    facebook,
    outputs: outputs(slug),
    plan: allPlanItems().find(({ item }) => item.slug === slug)?.item ?? null,
    idea: ideaFor(slug) ?? null,
    hasNarration: exists(path.join(assets, "narration.mp3")),
  };
}

export function savePostJson(slug: string, body: unknown) {
  const r = PostSchema.safeParse(body);
  if (!r.success) throw new Error(r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"));
  if (r.data.slug !== slug) throw new Error("o slug não pode mudar");
  fs.writeFileSync(path.join(postDir(slug), "post.json"), JSON.stringify(body, null, 2) + "\n");
}

export function saveCarouselJson(slug: string, body: unknown) {
  const c = body as { slides?: unknown[] };
  if (!Array.isArray(c?.slides)) throw new Error("carousel.json precisa de slides[]");
  fs.writeFileSync(path.join(postDir(slug), "carousel.json"), JSON.stringify(body, null, 2) + "\n");
}

// Keeps the current version before redoing a post: content/posts/<slug>/v<N>/ and out/<slug>.v<N>.mp4.
export function snapshotPost(slug: string) {
  const dir = postDir(slug);
  let n = 1;
  while (exists(path.join(dir, `v${n}`))) n++;
  const target = path.join(dir, `v${n}`);
  fs.mkdirSync(target);
  for (const f of ["post.json", "carousel.json"]) if (exists(path.join(dir, f))) fs.copyFileSync(path.join(dir, f), path.join(target, f));
  const video = path.join(OUT_DIR, `${slug}.mp4`);
  if (exists(video)) fs.copyFileSync(video, path.join(OUT_DIR, `${slug}.v${n}.mp4`));
  return { dir: rel(target) };
}

// New empty post (the content is written in the editor or by Claude).
export function createPost(slug: string, format: "story" | "short" | "carousel", title: string) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("o slug só pode ter letras minúsculas, números e hífenes");
  if (exists(postDir(slug))) throw new Error(`content/posts/${slug} já existe`);
  fs.mkdirSync(path.join(postDir(slug), "assets"), { recursive: true });
  const post: Record<string, unknown> = {
    slug, title, status: "draft", format, event: { date: "", place: "" },
    ...(format !== "carousel" && {
      narration: { model: "eleven_v3", voiceId: "A26KfvFuSKaMzhhYkSlQ", language: "pt", stability: 0.5, tempo: 1.15, maxPause: 0.3 },
      script: { hook: { id: "hook", image: "", text: "" }, body: [], cta: { text: "" } },
    }),
    descriptions: { kea: { text: "", reviewed: false }, pt: { text: "" }, en: { text: "" } },
    question: { kea: "", pt: "", en: "" },
    hashtags: ["CaboVerde", "KabuVerdi", "BoSabia"],
    facts: [], sources: [], images: [],
    facebook: { kea: "", pt: "", keaReviewed: false },
  };
  fs.writeFileSync(path.join(postDir(slug), "post.json"), JSON.stringify(post, null, 2) + "\n");
  if (format === "carousel") fs.writeFileSync(path.join(postDir(slug), "carousel.json"), JSON.stringify({ slides: [] }, null, 2) + "\n");
}

// ---------- plan

export function planOverview() {
  const items = allPlanItems().map(({ file, item }) => ({ ...item, file: rel(file) }));
  const checks = planFiles().map((f) => {
    try {
      return { file: rel(f), issues: checkPlan(loadPlan(f), f) };
    } catch (e) {
      return { file: rel(f), issues: [{ level: "error" as const, msg: (e as Error).message }] };
    }
  });
  return { items, checks, approvedAhead: approvedAhead().length, minApproved: MIN_APPROVED_AHEAD, warning: approvedWarning() };
}

// Only the Kriolu of the Facebook note can be edited here; the rest of a plan item comes from /plan.
export function savePlanFacebook(id: string, fb: { kea?: string; pt?: string; keaReviewed?: boolean }) {
  const hit = allPlanItems().find(({ item }) => item.id === id);
  if (!hit) throw new Error(`não existe o item ${id}`);
  const plan = loadPlan(hit.file);
  const item = plan.items.find((i) => i.id === id) as PlanItem;
  Object.assign(item.facebook, Object.fromEntries(Object.entries(fb).filter(([, v]) => v !== undefined)));
  savePlan(hit.file, plan);
}

// ---------- Kriolu review queue (everything with kea still marked as draft)

export function keaQueue() {
  const out: { key: string; kind: string; where: string; slug?: string; planId?: string; kea: string; pt: string; extra?: { kea: string; pt: string } }[] = [];
  for (const slug of postSlugs()) {
    const { post } = loadRaw(slug);
    if (!post) continue;
    if (!post.descriptions.kea.reviewed) {
      out.push({ key: `post:${slug}:descriptions`, kind: "Descrição", where: post.title, slug, kea: post.descriptions.kea.text, pt: post.descriptions.pt.text, extra: { kea: post.question.kea, pt: post.question.pt } });
    }
    if (post.facebook && !post.facebook.keaReviewed) {
      out.push({ key: `post:${slug}:facebook`, kind: "Facebook", where: post.title, slug, kea: post.facebook.kea, pt: post.facebook.pt, extra: post.facebook.invite ? { kea: post.facebook.invite.kea, pt: post.facebook.invite.pt } : undefined });
    }
  }
  for (const { item } of allPlanItems()) {
    if (item.facebook.keaReviewed || item.slug || ["rejected", "published", "produced"].includes(item.status)) continue;
    out.push({ key: `plan:${item.id}`, kind: "Nota do plano", where: `${item.date} · ${item.title}`, planId: item.id, kea: item.facebook.kea, pt: item.facebook.pt });
  }
  return out;
}

// Saves an edited Kriolu text; `reviewed` is only ever set by Elton's click in the Gestor.
export function saveKea(key: string, body: { kea: string; extraKea?: string; reviewed: boolean }) {
  const [kind, id, part] = key.split(":");
  if (kind === "plan") return savePlanFacebook(id!, { kea: body.kea, keaReviewed: body.reviewed });
  const file = path.join(postDir(id!), "post.json");
  const raw = readJson(file);
  if (part === "descriptions") {
    raw.descriptions.kea = { ...raw.descriptions.kea, text: body.kea, reviewed: body.reviewed };
    if (body.extraKea !== undefined) raw.question.kea = body.extraKea;
  } else {
    raw.facebook.kea = body.kea;
    raw.facebook.keaReviewed = body.reviewed;
    if (body.extraKea !== undefined && raw.facebook.invite) raw.facebook.invite.kea = body.extraKea;
  }
  savePostJson(id!, raw);
}

// ---------- metrics and experiments

export function metricsOverview() {
  const rows = postSlugs().flatMap((slug) => {
    const { post } = loadRaw(slug);
    if (!post) return [];
    const idea = ideaFor(slug);
    return [{ slug, title: post.title, format: post.format ?? "antigo", category: idea?.category, island: idea?.island, status: idea?.status, seconds: actualSeconds(post), metrics: post.metrics ?? [] }];
  });
  type Exp = { id: string; started: string; status: string; posts_needed: number; rules: string[]; why?: string; measure?: string };
  const exps = exists(EXPERIMENTS_FILE) ? ((YAML.parse(fs.readFileSync(EXPERIMENTS_FILE, "utf8")) ?? []) as Exp[]) : [];
  const experiments = exps.map((e) => {
    const slugs = allPlanItems()
      .map(({ item }) => item)
      .filter((i) => i.slug && i.date >= e.started && (i.status === "produced" || i.status === "published"))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((i) => i.slug!)
      .filter((s, k, all) => all.indexOf(s) === k)
      .slice(0, e.posts_needed);
    const measured = slugs.filter((s) => rows.find((r) => r.slug === s)?.metrics.length);
    return { ...e, slugs, measured };
  });
  return { rows, experiments };
}

// ---------- calendar, corrections, sources

export function calendarOverview() {
  const t = today();
  return loadCalendar()
    .map((e) => {
      let next = `${t.slice(0, 4)}-${e.mmdd}`;
      if (next < t) next = `${Number(t.slice(0, 4)) + 1}-${e.mmdd}`;
      const days = Math.round((Date.parse(next) - Date.parse(t)) / 86400000);
      return { ...e, next, days };
    })
    .sort((a, b) => a.days - b.days);
}

export function verifyCalendar(id: string) {
  const doc = YAML.parseDocument(fs.readFileSync(CALENDAR_FILE, "utf8"));
  const dates = doc.get("dates") as YAML.YAMLSeq<YAML.YAMLMap>;
  const hit = dates.items.find((m) => m.get("id") === id);
  if (!hit) throw new Error(`data ${id} não encontrada`);
  hit.set("verified", true);
  fs.writeFileSync(CALENDAR_FILE, doc.toString({ lineWidth: 0 }));
}

export function correctionsOverview() {
  return { list: loadCorrections(), raw: exists(CORRECTIONS_FILE) ? fs.readFileSync(CORRECTIONS_FILE, "utf8") : "" };
}

// Appends one entry to corrections.md and, for each post, a note in corrections[] (rule 19).
export function addCorrection(c: { date: string; title: string; posts: string; temas: string; errado: string; causa: string; fonte: string; mudou: string }) {
  for (const k of ["date", "title", "posts", "errado", "causa", "fonte", "mudou"] as const) if (!c[k]?.trim()) throw new Error(`falta o campo ${k}`);
  const block = `\n## ${c.date} · ${c.title}\n- posts: ${c.posts}\n- temas: ${c.temas}\n- errado: ${c.errado}\n- causa: ${c.causa}\n- fonte: ${c.fonte}\n- mudou: ${c.mudou}\n`;
  fs.appendFileSync(CORRECTIONS_FILE, block);
  for (const slug of c.posts.split(",").map((s) => s.trim()).filter(Boolean)) {
    const f = path.join(postDir(slug), "post.json");
    if (!exists(f)) continue;
    const raw = readJson(f);
    raw.corrections = [...(raw.corrections ?? []), { date: c.date, note: c.title }];
    fs.writeFileSync(f, JSON.stringify(raw, null, 2) + "\n");
  }
}

export function sourcesOverview() {
  const indexes = loadSourceIndexes().map((s) => ({
    ...s,
    files: fs.readdirSync(path.join(SOURCES_DIR, s.folder)).filter((f) => f !== "index.yaml" && !f.startsWith(".")),
  }));
  const used = postSlugs().flatMap((slug) => {
    const { post } = loadRaw(slug);
    return post ? post.sources.map((s) => ({ ...s, slug, facts: post.facts.filter((f) => f.sources.includes(s.id)).length })) : [];
  });
  return { indexes, used };
}

// Saves an uploaded document under content/sources/<folder>/ and records it in index.yaml.
export function saveSourceFile(folder: string, name: string, data: Buffer, meta: { title?: string; tema?: string; pages?: string; type?: string }) {
  if (!/^[a-z0-9-]+$/.test(folder)) throw new Error("pasta inválida (letras minúsculas, números e hífenes)");
  const safe = path.basename(name).replace(/[^\p{L}\p{N}._ -]/gu, "_");
  const dir = path.join(SOURCES_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, safe), data);
  const idx = path.join(dir, "index.yaml");
  const doc = YAML.parseDocument(exists(idx) ? fs.readFileSync(idx, "utf8") : `tema: ${meta.tema ?? folder}\nkeywords: []\ndocuments: []\n`);
  if (!doc.has("documents")) doc.set("documents", doc.createNode([]));
  const docs = doc.get("documents") as YAML.YAMLSeq<YAML.YAMLMap>;
  const match = meta.title ? docs.items.find((m) => m.get("title") === meta.title) : undefined;
  if (match) {
    const prev = match.get("file");
    match.set("file", prev ? `${prev}, ${safe}` : safe);
    match.set("status", "guardado");
    if (meta.pages) match.set("pages", meta.pages);
  } else {
    docs.add(doc.createNode({ title: meta.title || safe, file: safe, ...(meta.pages && { pages: meta.pages }), ...(meta.type && { type: meta.type }), status: "guardado" }));
  }
  fs.writeFileSync(idx, doc.toString({ lineWidth: 0 }));
  return safe;
}

// ---------- the "today" screen

export function todayOverview() {
  const t = today();
  const plan = allPlanItems().map(({ item }) => item);
  const summaries = postSlugs().map(postSummary);
  const queue = keaQueue();
  const published = summaries.filter((s) => s.status === "published");
  const noMetrics = published.filter((s) => "metrics" in s && s.metrics && s.metrics.count === 0);
  const week = plan.filter((i) => i.date >= t && i.date < addDays(t, 7)).sort((a, b) => a.date.localeCompare(b.date));
  const calendar = calendarOverview().filter((c) => c.days <= 14);
  const { experiments } = metricsOverview();
  const todays = plan.filter((i) => i.date === t);
  // Produced posts not yet in the plan for today (e.g. the thank-you post) also show up.
  const extra = summaries.filter((s) => s.status === "produced" && !plan.some((i) => i.slug === s.slug));
  return {
    today: t,
    todays: todays.map((i) => ({ item: i, post: i.slug ? summaries.find((s) => s.slug === i.slug) ?? null : null })),
    extra,
    week,
    keaPending: queue.length,
    noMetrics: noMetrics.map((s) => ({ slug: s.slug, title: s.title })),
    approvedAhead: approvedAhead().length,
    minApproved: MIN_APPROVED_AHEAD,
    approvedWarning: approvedWarning(),
    calendar,
    experiments,
    toProduce: plan.filter((i) => i.status === "topic_approved").sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export const constants = () => ({
  islands: ISLANDS, categories: CATEGORIES, planFormats: PLAN_FORMATS, sourceTypes: SOURCE_TYPES, transitions: TRANSITIONS,
  formats: FORMATS, overlayTypes: ["badge", "counter", "pin", "icon", "route", "planes"], icons: ["plane", "star", "fuel", "wave", "cross", "check", "fire"],
  today: today(),
});
