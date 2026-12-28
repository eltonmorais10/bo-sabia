import fs from "node:fs";
import path from "node:path";
import { assetsDir, stripAudioTags } from "./post.ts";
import { ROUTES } from "../../video/src/route.ts";
import { normWord } from "../../video/src/timing.ts";
import { isFreeLicense } from "./commons.ts";
import { correctionsFor, SOURCES_DIR } from "./corrections.ts";
import { loadIdeas } from "./plan.ts";
import { buildCaption, INSTAGRAM_CAPTION_LIMIT } from "./caption.ts";
import { actualSeconds, estimateSeconds, formatOf, wordsOff } from "./duration.ts";
import { CTA_VERBS, FORMATS, isCarousel, isStructured, LOCAL_LANGUAGES, LOCAL_TEXT_MAX, MIN_DETAILS, segmentsOf, type Post } from "./schema.ts";

const MAX_HASHTAGS = 5; // Instagram limit

export type Issue = { level: "error" | "warning"; msg: string };

// Upper-case markers only: "todo" is a Portuguese word ("em todo o Portugal").
const PLACEHOLDER = /\b(TODO|TBD|FIXME|XXX)\b|\b[Pp]laceholder\b|[Ll]orem ipsum|\?\?\?/;

const isUrl = (s: string) => /^https?:\/\/\S+$/.test(s);

// Sentences in narrated text ("?!" ends one sentence).
export const sentences = (text: string) =>
  stripAudioTags(text)
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));

// A hook must open on the surprise, never on a date or a year (CLAUDE.md, "Regras de reels").
const OPENS_WITH_DATE = /^(\S+\s+){0,3}?(\d{3,4}\b|mil\b)/i;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export function checkPost(post: Post, opts: { publish?: boolean } = {}): Issue[] {
  const issues: Issue[] = [];
  const err = (msg: string) => issues.push({ level: "error", msg });
  const warn = (msg: string) => issues.push({ level: "warning", msg });
  const script = segmentsOf(post);
  const structured = isStructured(post);

  const allText: [string, string][] = [
    ["title", post.title],
    ...script.map((s): [string, string] => [`script.${s.id}`, s.text]),
    ["descriptions.kea", post.descriptions.kea.text],
    ["descriptions.pt", post.descriptions.pt.text],
    ["descriptions.en", post.descriptions.en.text],
    ["question.kea", post.question.kea],
    ["question.pt", post.question.pt],
    ["question.en", post.question.en],
  ];
  for (const [where, text] of allText) {
    if (!text.trim()) err(`${where} está vazio`);
    else if (PLACEHOLDER.test(text)) err(`${where} tem texto de exemplo: "${text.match(PLACEHOLDER)?.[0]}"`);
  }

  const carousel = isCarousel(post);
  if (carousel) checkCarousel(post, err, warn);
  else if (script.length === 0) err("o guião (script[]) está vazio");
  if (structured) checkReelRules(post, err, warn);

  // Descriptions: kea first line is the hook.
  const keaFirst = post.descriptions.kea.text.trim().split("\n")[0]?.trim() ?? "";
  if (post.descriptions.kea.text.trim() && keaFirst.length < 10) {
    err("a primeira linha do crioulo (gancho) é demasiado curta");
  }
  if (!post.descriptions.kea.reviewed) {
    (opts.publish ? err : warn)("crioulo ainda é rascunho: falta a revisão do Elton (descriptions.kea.reviewed)");
  }

  // Diaspora posts: a short local-language text nobody can review, and the week's visual theme.
  const local = post.descriptions.local;
  for (const [where, text] of [["descriptions.local", local?.text], ["facebook.local", post.facebook?.local]] as const) {
    if (text && text.length > LOCAL_TEXT_MAX) err(`${where} tem ${text.length} caracteres: o texto em ${local ? LOCAL_LANGUAGES[local.lang] : "língua local"} fica curto (máx. ${LOCAL_TEXT_MAX}), porque ninguém o revê`);
  }
  if (post.facebook?.local && !local) err("facebook.local sem descriptions.local: diz a língua em descriptions.local.lang");
  if (local && !local.reviewed) warn(`texto em ${LOCAL_LANGUAGES[local.lang]} sem revisão: frases simples, só factos do post, sem expressões idiomáticas`);
  if (post.theme?.to && !ROUTES["diaspora-2026"]!.some((s) => s.id === post.theme!.to)) {
    err(`theme.to "${post.theme.to}" não é uma paragem da rota diaspora-2026 (video/src/route.ts)`);
  }

  // Sources.
  const sourceIds = new Set<string>();
  for (const s of post.sources) {
    if (sourceIds.has(s.id)) err(`fonte duplicada: ${s.id}`);
    sourceIds.add(s.id);
    if (!s.title.trim()) err(`fonte ${s.id}: sem título`);
    if (s.file) {
      if (!fs.existsSync(path.join(SOURCES_DIR, s.file))) err(`fonte ${s.id}: documento ${s.file} não existe em content/sources/`);
      if (s.url && !isUrl(s.url)) err(`fonte ${s.id}: URL inválido`);
    } else if (!isUrl(s.url)) err(`fonte ${s.id}: URL inválido ou em falta`);
    if (!isDate(s.accessed)) err(`fonte ${s.id}: falta a data de consulta (YYYY-MM-DD)`);
  }
  if (post.sources.length < 2) err("o post precisa de pelo menos duas fontes");

  // Facts: >= 2 distinct, existing sources each.
  if (post.facts.length === 0) err("não há factos registados em facts[]");
  post.facts.forEach((f, i) => {
    const label = `facto ${i + 1} ("${f.claim.slice(0, 50)}")`;
    if (!f.claim.trim()) err(`facto ${i + 1}: sem texto`);
    const ids = [...new Set(f.sources)];
    for (const id of ids) if (!sourceIds.has(id)) err(`${label}: fonte desconhecida "${id}"`);
    if (ids.length < 2) err(`${label}: precisa de pelo menos duas fontes`);
  });

  // Images.
  const imageIds = new Set(post.images.map((i) => i.id));
  for (const img of post.images) {
    if (img.credit?.site) {
      if (!/^https?:\/\//.test(img.commons)) err(`imagem ${img.id}: vem de ${img.credit.site}, por isso "commons" tem de ser o URL da página da foto`);
      if (!isFreeLicense(img.credit.license) && !img.credit.permission) {
        err(`imagem ${img.id}: licença não aceite ("${img.credit.license}") e sem autorização registada em credit.permission`);
      }
    } else if (!img.commons.startsWith("File:")) err(`imagem ${img.id}: "commons" tem de começar por "File:"`);
    if (!img.depicts.trim() || !img.place.trim() || !img.date.trim()) {
      err(`imagem ${img.id}: falta o que mostra, o lugar ou a data`);
    }
    const c = img.credit;
    if (!c) {
      err(`imagem ${img.id}: ainda não descarregada (npm run images)`);
      continue;
    }
    if (!c.author.trim()) err(`imagem ${img.id}: sem autor`);
    if (!isFreeLicense(c.license) && !c.permission) {
      err(`imagem ${img.id}: licença não aceite (${c.license})`);
    }
    // Since 2026-12-03 the page earns Facebook Stars: a permission must cover a monetised page.
    if (!isFreeLicense(c.license) && c.permission && !/monetiza|comercial|estrelas/i.test(c.permission)) {
      warn(`imagem ${img.id}: usada com autorização; confirma que cobre uma página monetizada (Estrelas) e regista-o em credit.permission`);
    }
    if (!fs.existsSync(path.join(assetsDir(post.slug), c.file))) err(`imagem ${img.id}: ficheiro ${c.file} em falta`);
  }
  for (const s of script) {
    if (s.cta) continue;
    if (!s.image || !imageIds.has(s.image)) err(`script.${s.id}: imagem desconhecida "${s.image ?? ""}"`);
  }
  for (const s of script) {
    const spoken = stripAudioTags(s.text).split(/\s+/).map(normWord);
    for (const o of s.overlays ?? []) {
      if (!spoken.some((w) => w.startsWith(normWord(o.at)))) {
        err(`script.${s.id}: overlay ${o.type} espera a palavra "${o.at}", que não está no texto`);
      }
      if (o.type === "route") {
        const stops = ROUTES[o.route];
        if (!stops) err(`script.${s.id}: rota desconhecida "${o.route}"`);
        for (const id of [o.to, o.from].filter(Boolean)) {
          if (stops && !stops.some((st) => st.id === id)) err(`script.${s.id}: paragem desconhecida "${id}" na rota ${o.route}`);
        }
      }
      const texts = [o.type === "badge" ? o.text : "", o.type === "pin" ? o.label : "", o.type === "icon" ? (o.label ?? "") : ""];
      for (const t of texts) if (t && PLACEHOLDER.test(t)) err(`script.${s.id}: overlay com texto de exemplo "${t}"`);
    }
  }
  const ctas = script.filter((s) => s.cta);
  if (!structured && !carousel && (ctas.length !== 1 || !script.at(-1)?.cta)) {
    err('o último segmento do guião tem de ser o pedido para seguir a página ("cta": true), e só esse');
  }
  const slides = carousel ? carouselSlides(post) : [];
  const unused = post.images.filter((i) => !script.some((s) => s.image === i.id) && !slides.some((s) => s.image === i.id || s.insets?.includes(i.id)));
  for (const i of unused) warn(`imagem ${i.id} não é usada no guião`);

  // Narration (reels only).
  const alignment = path.join(assetsDir(post.slug), "alignment.json");
  if (!carousel && (!fs.existsSync(path.join(assetsDir(post.slug), "narration.mp3")) || !fs.existsSync(alignment))) {
    err("falta a narração (npm run narrate)");
  }

  checkSourceRules(post, script.map((s) => [s.text, s.screenText ?? ""].join(" ")).join(" "), err, warn);
  checkAudienceRules(post, err, warn);

  if (post.hashtags.length > MAX_HASHTAGS) {
    err(`${post.hashtags.length} hashtags: o Instagram só aceita ${MAX_HASHTAGS}`);
  }

  const caption = buildCaption(post);
  if (caption.length > INSTAGRAM_CAPTION_LIMIT) {
    warn(`a descrição tem ${caption.length} caracteres; o Instagram aceita ${INSTAGRAM_CAPTION_LIMIT}`);
  }

  return issues;
}

// Rules for structured reels (CLAUDE.md, "Regras de reels"). Old posts with a flat script skip them.
function checkReelRules(post: Post, err: (m: string) => void, warn: (m: string) => void) {
  if (!post.script || Array.isArray(post.script)) return;
  const { hook, body, cta } = post.script;
  const fmt = formatOf(post);
  const { min, max } = FORMATS[fmt];
  if (!post.format) err('falta "format" ("short", "story" ou "long")');

  const hookSentences = sentences(hook.text);
  if (hookSentences.length !== 1) {
    err(`o gancho tem de ser 1 frase com a surpresa completa (tem ${hookSentences.length})`);
  }
  if (OPENS_WITH_DATE.test(stripAudioTags(hook.text))) {
    err("o gancho começa com uma data: abre com a surpresa e deixa a data para depois");
  }
  const screen = hook.screenText ?? stripAudioTags(hook.text);
  if (screen.length > 90) warn(`o texto do gancho no ecrã tem ${screen.length} caracteres: fica difícil de ler (ideal ≤ 70)`);
  checkCover(post, hook.image, err, warn);

  const bodySentences = body.flatMap((b) => sentences(b.text)).length;
  const [minS, maxS] = FORMATS[fmt].bodySentences;
  if (bodySentences < minS || bodySentences > maxS) {
    err(`no formato ${fmt} o corpo tem de ter ${minS} a ${maxS} frases (tem ${bodySentences})`);
  }
  if (body.length === 0) err("o guião não tem facto (script.body vazio)");

  const ctaOk = CTA_VERBS.some((v) => normWord(stripAudioTags(cta.text)).startsWith(normWord(v)));
  if (!ctaOk) err(`o pedido de ação tem de começar por ${CTA_VERBS.map((v) => `"${v}"`).join(" ou ")}`);
  if (sentences(cta.text).length !== 1) err("o pedido de ação tem de ser uma frase só");

  // No blurred bands: every image covers the 9:16 frame, and should not be blown up too much.
  const used = new Set([hook.image, ...body.map((b) => b.image)]);
  for (const img of post.images.filter((i) => used.has(i.id))) {
    if (img.fit === "blur") err(`imagem ${img.id}: "fit": "blur" deixa faixas escuras; os reels novos usam só imagens a ecrã inteiro`);
    const c = img.credit;
    if (c?.width && c.height) {
      const zoom = Math.max(1080 / c.width, 1920 / c.height);
      if (zoom > 1.6) warn(`imagem ${img.id}: ${c.width}x${c.height} fica ampliada ${zoom.toFixed(1)}x e vai parecer desfocada`);
    }
  }

  const real = actualSeconds(post);
  const est = estimateSeconds(post);
  if (real !== null) {
    if (real > max + 0.3) err(`o vídeo tem ${real.toFixed(1)} s: o formato ${fmt} vai até ${max} s`);
    else if (real < min - 0.3) warn(`o vídeo tem ${real.toFixed(1)} s: o formato ${fmt} começa nos ${min} s`);
  } else {
    const off = wordsOff(post, est);
    if (off > 0) err(`duração estimada ${est.toFixed(1)} s, acima dos ${max} s do formato ${fmt}: corta cerca de ${off} palavras`);
    if (off < 0) warn(`duração estimada ${est.toFixed(1)} s, abaixo dos ${min} s do formato ${fmt}`);
  }
}

// Slides per carousel: new ones 8–10; down to 4 still accepted for the older ones.
export const CAROUSEL_SLIDES = { min: 4, target: 8, max: 10 } as const;
type Slide = { image?: string; insets?: string[]; text: string; kicker: string; question?: string; big?: boolean };
function carouselSlides(post: Post): Slide[] {
  const f = path.join(assetsDir(post.slug), "..", "carousel.json");
  if (!fs.existsSync(f)) return [];
  return (JSON.parse(fs.readFileSync(f, "utf8")) as { slides?: Slide[] }).slides ?? [];
}

// Carousel-only posts: 8–10 slides since 2026-11-11 (4–7 still pass, with a warning, so older carousels stay valid),
// every slide image downloaded, no example text, a second hook on slide 2 and a question at the end.
// Covers (2026-11-14): a period photo or portrait, ideally with people, looks like a documentary; a sunny
// current photo looks like tourism (Roterdão). A current photo only when it is a strong landscape.
function checkCover(post: Post, hookImage: string | undefined, err: (m: string) => void, warn: (m: string) => void) {
  const id = post.cover?.image ?? hookImage;
  const img = post.images.find((i) => i.id === id);
  if (post.cover?.image && !img) return err(`cover.image "${post.cover.image}" não está em images[]`);
  const old = post.images.filter((i) => i.kind !== "modern");
  if (img?.kind === "modern" && old.length) {
    warn(`a capa usa uma foto atual (${img.id}) e há ${old.length} imagem(ns) de época (${old.map((i) => i.id).join(", ")}): só fica se for uma paisagem forte; senão escolhe uma de época em cover.image`);
  }
}

function checkCarousel(post: Post, err: (m: string) => void, warn: (m: string) => void) {
  const slides = carouselSlides(post);
  if (!slides.length) return err("falta content/posts/<slug>/carousel.json com os slides");
  if (slides.length < CAROUSEL_SLIDES.min || slides.length > CAROUSEL_SLIDES.max) {
    err(`o carrossel tem ${slides.length} slides (devem ser ${CAROUSEL_SLIDES.target} a ${CAROUSEL_SLIDES.max})`);
  } else if (slides.length < CAROUSEL_SLIDES.target) {
    warn(`o carrossel tem ${slides.length} slides: os novos levam ${CAROUSEL_SLIDES.target} a ${CAROUSEL_SLIDES.max} (o Instagram volta a mostrá-lo a partir do 2.º)`);
  } else if (!slides[1]?.big) {
    warn("o 2.º slide deve ser um segundo gancho (big: true): é por ele que o Instagram volta a mostrar o carrossel");
  }
  slides.forEach((s, i) => {
    if (s.image && !post.images.some((im) => im.id === s.image)) err(`slide ${i + 1}: imagem desconhecida "${s.image}"`);
    for (const id of s.insets ?? []) if (!post.images.some((im) => im.id === id)) err(`slide ${i + 1}: imagem desconhecida em insets "${id}"`);
    for (const t of [s.text, s.kicker, s.question ?? ""]) if (t && PLACEHOLDER.test(t)) err(`slide ${i + 1}: texto de exemplo`);
  });
  if (!slides.at(-1)?.question) err("o último slide tem de ter uma pergunta (question) para os comentários");
}

// CLAUDE.md, "Regras de fontes e correções". Posts already published only get warnings.
const PRESENT_LINK = /\b(hoje (e|em dia)|o atual|a atual|os atuais|as atuais|ainda hoje|onde hoje|atualmente)\b/;
const SENSITIVE = /(colonia|coloniz|salazar|mussolini|ditadura|fascis|escrav|estado novo|independencia|independente)/;
const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function checkSourceRules(post: Post, scriptText: string, err: (m: string) => void, warn: (m: string) => void) {
  const published = loadIdeas().some((i) => i.slug === post.slug && i.status === "published");
  const isNew = !!post.format;
  const strict = isNew && !published ? err : warn;

  for (const s of post.sources) {
    if (/wikipedia\.org/i.test(s.url)) strict(`fonte ${s.id}: a Wikipédia é só ponto de partida, nunca fonte final`);
    if (!s.type) (isNew ? strict : warn)(`fonte ${s.id}: falta "type" (institucional-cv, institucional, académica, imprensa ou geral)`);
  }
  const byId = new Map(post.sources.map((s) => [s.id, s]));
  for (const f of post.facts) {
    const types = f.sources.map((id) => byId.get(id)?.type).filter(Boolean);
    if (types.length && types.every((t) => t === "imprensa" || t === "geral")) {
      warn(`facto "${f.claim.slice(0, 50)}": só tem imprensa/sites gerais; procura uma fonte institucional cabo-verdiana ou académica (npm run sources)`);
    }
  }

  const slides = isCarousel(post) ? carouselSlides(post) : [];
  const onScreen = [scriptText, ...slides.flatMap((s) => [s.kicker, s.text, s.question ?? ""])].join(" ");
  if (PRESENT_LINK.test(plain(onScreen)) && !post.facts.some((f) => f.presentLink)) {
    strict('o texto liga algo atual à sua origem ("hoje é", "o atual"…): falta um facto com presentLink: true, verificado à parte com 2 fontes');
  }
  for (const f of post.facts.filter((x) => x.presentLink)) {
    if (new Set(f.sources).size < 2) strict(`facto presentLink "${f.claim.slice(0, 50)}": precisa de 2 fontes próprias`);
  }

  const allText = [onScreen, post.descriptions.pt.text, post.title].join(" ");
  if (SENSITIVE.test(plain(allText)) && !post.framing) {
    strict("o post toca em período colonial ou figuras políticas: falta \"framing\" (frase de enquadramento em kea, pt e en)");
  }

  for (const c of correctionsFor(allText, post.slug)) {
    const done = post.corrections?.some((x) => x.date === c.date);
    if (c.posts.includes(post.slug)) {
      if (!done) warn(`há uma correção de ${c.date} para este post ("${c.title}"): regista-a em corrections[] do post.json`);
    } else {
      warn(`tema já corrigido em ${c.date}: "${c.title}" — segue a versão corrigida (content/corrections.md)`);
    }
  }
}

// Provisional rules (content/experiments.yaml): concrete details, a longer Facebook text, and an
// explicit invitation to share family memories at the end of every post.
const MEMORY_INVITE = /(lembr|memoria|fotografia|trabalh|familia|recorda|viveu|esteve)/;

function checkAudienceRules(post: Post, err: (m: string) => void, warn: (m: string) => void) {
  if (!post.format) return; // old posts
  const published = loadIdeas().some((i) => i.slug === post.slug && i.status === "published");
  const strict = published ? warn : err;

  if (isStructured(post)) {
    const details = post.facts.filter((f) => f.detail);
    if (details.length < MIN_DETAILS) {
      strict(`o guião precisa de pelo menos ${MIN_DETAILS} pormenores concretos e humanos (factos com detail: true); tem ${details.length}`);
    }
    for (const d of details) if (new Set(d.sources).size < 2) strict(`pormenor "${d.claim.slice(0, 50)}": precisa de 2 fontes`);
  }

  const slides = isCarousel(post) ? carouselSlides(post) : [];
  const closing = [post.question.pt, slides.at(-1)?.question ?? ""].join(" ");
  if (!MEMORY_INVITE.test(plain(closing))) {
    strict('a pergunta final tem de convidar a partilhar memórias de família ("quem lá trabalhou, quem se lembra, quem tem fotografias")');
  }
  if (!post.facebook) {
    strict("falta o texto do Facebook (facebook: kea, pt), mais longo do que a descrição do Instagram");
  } else {
    if (post.facebook.invite && !MEMORY_INVITE.test(plain(post.facebook.invite.pt))) {
      strict("o convite do Facebook (facebook.invite) tem de pedir memórias de família");
    }
    if (post.facebook.pt.length <= post.descriptions.pt.text.length) warn("o texto do Facebook devia ser mais longo e detalhado do que a descrição do Instagram");
    if (!post.facebook.keaReviewed) warn("crioulo do texto do Facebook ainda é rascunho (facebook.keaReviewed)");
  }
}
