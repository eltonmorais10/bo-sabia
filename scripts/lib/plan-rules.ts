import fs from "node:fs";
import path from "node:path";
import { POSTS_DIR } from "./post.ts";
import { sentences } from "./rules.ts";
import { correctionsFor, sourcesFor } from "./corrections.ts";
import { PostSchema } from "./schema.ts";
import {
  addDays, allPlanItems, AUTO_FORMATS, calendarInRange, century, loadIdeas, norm, SAVE_STYLES,
  type PlanFile, type PlanItem,
} from "./plan.ts";

export type PlanIssue = { level: "error" | "warning"; id?: string; msg: string };

// Images needed per format before a topic can be proposed.
const MIN_IMAGES: Record<PlanItem["format"], number> = { short: 2, story: 3, carousel: 4, date: 1, quiz: 1 };
// Carousels proposed since 2026-11-11 have 8–10 slides, so they need more images (text-only slides are allowed).
const MIN_IMAGES_NEW_CAROUSEL = 6;

const islandsOf = (s: string) => s.split(/\s*,\s*/).map(norm).filter(Boolean);
const overlap = (a: string, b: string) => islandsOf(a).some((x) => islandsOf(b).includes(x));

// Titles and hooks already used: produced posts, the backlog and other plan files.
function usedTopics(plan: PlanFile, exceptFile?: string) {
  // Posts made from this plan are the plan's own topics, not repetitions.
  const own = new Set(plan.items.map((i) => i.slug).filter(Boolean));
  const used: { where: string; title: string; year?: number; island?: string }[] = [];
  for (const slug of fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR) : []) {
    if (own.has(slug)) continue;
    const f = path.join(POSTS_DIR, slug, "post.json");
    if (!fs.existsSync(f)) continue;
    const p = PostSchema.safeParse(JSON.parse(fs.readFileSync(f, "utf8")));
    if (p.success) used.push({ where: `post ${slug}`, title: p.data.title });
  }
  for (const i of loadIdeas()) {
    if (i.status !== "idea" && !(i.slug && own.has(i.slug))) used.push({ where: `ideias ${i.slug ?? i.title}`, title: i.title, year: i.year, island: i.island });
  }
  for (const { file, item } of allPlanItems()) {
    if (file !== exceptFile && item.status !== "rejected") {
      used.push({ where: `plano ${item.id}`, title: item.title, year: item.year, island: item.island });
    }
  }
  return used;
}

export function checkPlan(plan: PlanFile, file?: string): PlanIssue[] {
  const issues: PlanIssue[] = [];
  const err = (msg: string, id?: string) => issues.push({ level: "error", id, msg });
  const warn = (msg: string, id?: string) => issues.push({ level: "warning", id, msg });
  const live = plan.items.filter((i) => i.status !== "rejected").sort((a, b) => a.date.localeCompare(b.date));

  // One post per day, inside the plan's range.
  const end = addDays(plan.start, plan.days - 1);
  const byDate = new Map<string, PlanItem[]>();
  for (const it of live) byDate.set(it.date, [...(byDate.get(it.date) ?? []), it]);
  for (const [date, items] of byDate) if (items.length > 1) err(`${date}: ${items.length} posts no mesmo dia (${items.map((i) => i.id).join(", ")})`);
  // With a lighter rhythm (postsPerWeek < 7) empty days are expected; the weekly count is checked below.
  for (let i = 0; (plan.postsPerWeek ?? 7) >= 7 && i < plan.days; i++) {
    const d = addDays(plan.start, i);
    if (!byDate.has(d)) warn(`${d}: dia sem post`);
  }
  const ids = new Set<string>();
  for (const it of plan.items) {
    if (ids.has(it.id)) err(`id repetido: ${it.id}`);
    ids.add(it.id);
    if (it.date < plan.start || it.date > end) warn(`${it.id}: ${it.date} fora do intervalo do plano (${plan.start} a ${end})`, it.id);
  }

  // Per item: evidence, format and production.
  for (const it of live) {
    if (sentences(it.hook).length !== 1) err("o gancho tem de ser uma frase só, com a surpresa completa", it.id);
    const good = it.sources.filter((s) => /^https?:\/\//.test(s.url) && s.quote.trim());
    if (good.length < 2) err(`só ${good.length} fonte(s) com URL e citação (mínimo 2)`, it.id);
    if (new Set(good.map((s) => new URL(s.url).hostname)).size < 2) warn("as fontes são todas do mesmo site", it.id);
    if (!it.repurposeOf) {
      if (it.images.verdict !== "ok") err("o Commons não tem imagens suficientes do lugar e da época", it.id);
      const min = it.format === "carousel" && it.status === "proposed" ? MIN_IMAGES_NEW_CAROUSEL : MIN_IMAGES[it.format];
      if (it.images.files.length < min) {
        err(`${it.images.files.length} imagem(ns) verificada(s); o formato ${it.format} precisa de ${min}`, it.id);
      }
    }
    const canAuto = AUTO_FORMATS.includes(it.format);
    if (it.production === "auto" && !canAuto) err(`o /produce ainda não faz ${it.format}: tem de ser production: manual`, it.id);
    if (it.production === "manual" && canAuto) warn(`${it.format} pode ser production: auto`, it.id);
    if (!it.facebook.kea.trim() || !it.facebook.pt.trim()) err("falta a nota do Facebook (kea e pt)", it.id);
    // Provisional rules (content/experiments.yaml): human details and the memories invitation.
    const pending = it.status === "proposed" ? err : warn;
    if ((it.format === "short" || it.format === "story") && !it.repurposeOf && (it.details?.length ?? 0) < 2) {
      pending("faltam pelo menos 2 pormenores concretos e humanos verificados (details)", it.id);
    }
    if (!/(lembr|memoria|fotografia|trabalh|familia|recorda|viveu|esteve)/.test(norm(it.facebook.pt.slice(-300)))) {
      pending("a nota do Facebook tem de acabar com o convite a partilhar memórias de família", it.id);
    }
    if (it.format === "carousel" && !it.style && it.status === "proposed") err("falta o style do carrossel (historia, lista ou cronologia)", it.id);
    if (it.style && it.format !== "carousel") err("style só faz sentido num carrossel", it.id);
    if (it.longVersion && it.format !== "story") err("longVersion só faz sentido num item story", it.id);
    if (it.longVersion && !it.repurposeOf && it.images.files.length < 8) warn(`versão longa com ${it.images.files.length} imagem(ns) verificada(s): precisa de 8 a 10`, it.id);
    if (it.facebook.keaReviewed) warn("facebook.keaReviewed só o Elton marca como true", it.id);
  }

  // Balance: never the same island or category two days running; mix eras.
  for (let i = 1; i < live.length; i++) {
    const a = live[i - 1]!;
    const b = live[i]!;
    if (addDays(a.date, 1) !== b.date) continue;
    if (overlap(a.island, b.island)) err(`${a.date} e ${b.date}: mesma ilha (${b.island}) em dias seguidos`, b.id);
    if (norm(a.category) === norm(b.category)) err(`${a.date} e ${b.date}: mesma categoria (${b.category}) em dias seguidos`, b.id);
    const c = live[i - 2];
    if (c && century(a.year) && century(a.year) === century(b.year) && century(b.year) === century(c.year)) {
      warn(`${c.date}–${b.date}: três dias seguidos no século ${century(b.year)}`, b.id);
    }
  }

  // Cadence: at least 48 h between reels (short/story, repurposes included), also across plan files,
  // so a new reel does not compete with the previous one while it is still growing (2026-11-05).
  // Error for items still to produce; warning once a reel is already made (publish it as an image instead).
  const isReel = (i: PlanItem) => (i.format === "short" || i.format === "story") && i.publishAs !== "image";
  const others = allPlanItems().filter(({ file: f, item }) => f !== file && item.status !== "rejected").map(({ item }) => item);
  const reels = [...live, ...others].filter(isReel).sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < reels.length; i++) {
    const a = reels[i - 1]!;
    const b = reels[i]!;
    if (addDays(a.date, 2) <= b.date || b.status === "published") continue;
    if (!live.includes(a) && !live.includes(b)) continue;
    const late = ["proposed", "topic_approved"].includes(b.status) ? err : warn;
    const gap = a.date === b.date ? "no mesmo dia" : "em dias seguidos";
    late(`${a.date} e ${b.date}: reels ${gap} (${a.id}, ${b.id}); deixa pelo menos 48 h entre reels`, b.id);
  }

  // Lighter rhythm (postsPerWeek < 7, decided 2026-12-28): N posts a week, at least 1 reel and
  // 1 carousel/date/quiz/repurpose in a full week; the daily mix below does not apply.
  const perWeek = plan.postsPerWeek ?? 7;
  if (perWeek < 7) {
    for (let w = 0; w * 7 < plan.days; w++) {
      const from = addDays(plan.start, w * 7);
      const week = live.filter((i) => i.date >= from && i.date <= addDays(from, 6));
      const full = plan.days - w * 7 >= 7;
      const report = (msg: string) => (full ? err : warn)(`semana de ${from}: ${msg}`);
      if (week.length > perWeek) report(`${week.length} posts (o ritmo é ${perWeek} por semana)`);
      else if (full && week.length < perWeek) warn(`semana de ${from}: só ${week.length} post(s) (o ritmo é ${perWeek} por semana)`);
      const reelsW = week.filter((i) => (i.format === "short" || i.format === "story") && !i.repurposeOf);
      if (full && reelsW.length === 0) report("nenhum reel novo");
      if (full && week.length > 0 && week.every((i) => (i.format === "short" || i.format === "story") && !i.repurposeOf)) report("só reels (alterna com carrossel, data, quiz ou reaproveitamento)");
      const fresh = week.filter((i) => !i.repurposeOf);
      const wc = fresh.filter((i) => i.format === "carousel");
      if (wc.some((i) => i.status === "proposed") && !wc.some((i) => i.style && SAVE_STYLES.includes(i.style))) {
        warn(`semana de ${from}: nenhum carrossel para guardar (lista ou cronologia)`);
      }
      const hasDate = calendarInRange(from, 7).length > 0;
      if (!hasDate && fresh.some((i) => i.format === "date")) warn(`semana de ${from}: post de data sem data no calendário (usa quiz)`);
    }
  }

  // Weekly mix: 3 reels (mostly story), 2 carousels, 1 date post or quiz, 1 repurpose.
  for (let w = 0; perWeek >= 7 && w * 7 < plan.days; w++) {
    const from = addDays(plan.start, w * 7);
    const to = addDays(from, 6);
    const week = live.filter((i) => i.date >= from && i.date <= to);
    const fresh = week.filter((i) => !i.repurposeOf);
    const reels = fresh.filter((i) => i.format === "short" || i.format === "story");
    const stories = reels.filter((i) => i.format === "story").length;
    const carousels = fresh.filter((i) => i.format === "carousel").length;
    const dates = fresh.filter((i) => i.format === "date" || i.format === "quiz").length;
    const repurposed = week.filter((i) => i.repurposeOf).length;
    const full = plan.days - w * 7 >= 7;
    const report = (msg: string) => (full ? err : warn)(`semana de ${from}: ${msg}`);
    if (reels.length !== 3) report(`${reels.length} reels (devem ser 3)`);
    else if (stories < 2) report(`só ${stories} reel(s) história (a maioria deve ser story; short fica para teasers)`);
    if (carousels !== 2) report(`${carousels} carrossel(éis) (devem ser 2)`);
    // At least one carousel a week people want to save (lista or cronologia); only checked on new proposals.
    const weekCarousels = fresh.filter((i) => i.format === "carousel");
    if (weekCarousels.some((i) => i.status === "proposed") && !weekCarousels.some((i) => i.style && SAVE_STYLES.includes(i.style))) {
      report("nenhum carrossel para guardar (pelo menos 1 por semana com style lista ou cronologia)");
    }
    if (dates !== 1) report(`${dates} post(s) de data/quiz (deve ser 1)`);
    if (repurposed !== 1) report(`${repurposed} dia(s) de reaproveitamento (deve ser 1)`);
    const hasDate = calendarInRange(from, 7).length > 0;
    if (!hasDate && fresh.some((i) => i.format === "date")) warn(`semana de ${from}: post de data sem data no calendário (usa quiz)`);
  }

  // Calendar: high-priority dates get a date post or a related topic on the day.
  // Several dates can share a day (e.g. Heroes' Day and Cabral's death): one linked post covers them.
  const calByDate = new Map<string, ReturnType<typeof calendarInRange>>();
  for (const c of calendarInRange(plan.start, plan.days)) calByDate.set(c.date, [...(calByDate.get(c.date) ?? []), c]);
  for (const [date, entries] of calByDate) {
    const it = byDate.get(date)?.[0];
    const linked = entries.find((c) => c.entry.id === it?.calendar);
    if (!linked) {
      const high = entries.filter((c) => c.entry.priority === "high");
      const list = (high.length ? high : entries).map((c) => `${c.entry.title} (${c.entry.id})`).join(" / ");
      (high.length ? err : warn)(`${date}: ${list} sem post ligado (usa calendar: <id>)`, it?.id);
    } else if (!linked.entry.verified) {
      warn(`${date}: a data "${linked.entry.title}" ainda não foi confirmada pelo Elton (verified: false)`, it!.id);
    }
  }
  for (const it of live) {
    if (it.calendar && !calendarInRange(plan.start, plan.days).some((c) => c.entry.id === it.calendar && c.date === it.date)) {
      err(`calendar "${it.calendar}" não cai em ${it.date}`, it.id);
    }
  }

  // Topics already corrected: follow content/corrections.md; local documents first.
  for (const it of live) {
    const text = `${it.title} ${it.hook}`;
    for (const c of correctionsFor(text, it.repurposeOf)) warn(`tema corrigido em ${c.date} ("${c.title}"): segue a versão corrigida`, it.id);
    for (const s of sourcesFor(text)) warn(`há documentos guardados em content/sources/${s.folder}/: usa-os primeiro`, it.id);
    for (const src of it.sources) if (/wikipedia\.org/i.test(src.url)) err("a Wikipédia não pode ser fonte final", it.id);
  }

  // No repeated topics.
  const used = usedTopics(plan, file);
  for (const it of live.filter((i) => !i.repurposeOf)) {
    const same = used.find((u) => norm(u.title) === norm(it.title));
    if (same) err(`tema repetido: "${it.title}" já existe (${same.where})`, it.id);
    const near = used.find((u) => u.year && u.year === it.year && u.island && overlap(u.island, it.island));
    if (near && !it.repurposeOf) warn(`mesmo ano e ilha que ${near.where} ("${near.title}"): confirma que o facto é outro`, it.id);
  }
  const seen = new Map<string, string>();
  for (const it of live.filter((i) => !i.repurposeOf)) {
    const k = norm(it.title);
    if (seen.has(k)) err(`tema repetido no plano: ${seen.get(k)} e ${it.id}`, it.id);
    seen.set(k, it.id);
  }

  return issues;
}

const pad = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));

export function planTable(items: PlanItem[]) {
  const rows = [...items].sort((a, b) => a.date.localeCompare(b.date));
  const head = `${pad("data", 10)}  ${pad("id", 12)}  ${pad("estado", 14)}  ${pad("formato", 8)}  ${pad("prod.", 6)}  ${pad("ilha", 12)}  ${pad("categoria", 11)}  ${pad("época", 12)}  título`;
  const lines = rows.map(
    (i) =>
      `${pad(i.date, 10)}  ${pad(i.id, 12)}  ${pad(i.status, 14)}  ${pad(i.repurposeOf ? `${i.format}↺` : i.format, 8)}  ${pad(i.production, 6)}  ${pad(i.island, 12)}  ${pad(i.category, 11)}  ${pad(i.era, 12)}  ${i.title}${i.calendar ? `  📅 ${i.calendar}` : ""}${i.collab?.length ? `  🤝 ${i.collab.map((c) => `${c.instagram ?? c.name} (${c.status})`).join(", ")}` : ""}`,
  );
  return [head, "-".repeat(head.length + 20), ...lines].join("\n");
}

export function printIssues(issues: PlanIssue[]) {
  for (const i of issues) console.log(`${i.level === "error" ? "✗" : "!"} ${i.id ? `[${i.id}] ` : ""}${i.msg}`);
  const errors = issues.filter((i) => i.level === "error").length;
  console.log(errors ? `\n${errors} erro(s), ${issues.length - errors} aviso(s)` : `\nOK${issues.length ? ` com ${issues.length} aviso(s)` : ""}`);
  return errors;
}
