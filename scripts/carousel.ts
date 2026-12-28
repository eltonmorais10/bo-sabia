import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildCaption, buildFacebook, INSTAGRAM_CAPTION_LIMIT } from "./lib/caption.ts";
import { loadPost, OUT_DIR, postDir, ROOT, slugArg } from "./lib/post.ts";
import type { Post } from "./lib/schema.ts";
import { allPlanItems, CAROUSEL_STYLES, SAVE_STYLES, type CarouselStyle } from "./lib/plan.ts";
import { CAROUSEL_SLIDES } from "./lib/rules.ts";

// Renders content/posts/<slug>/carousel.json as PNG slides (1080x1350) in out/<slug>.carrossel/,
// plus the Instagram caption and, if the carousel comes from a plan item, the Facebook text.
//   npm run carousel -- <slug>

const slug = slugArg();
const post = loadPost(slug);
const spec = JSON.parse(fs.readFileSync(path.join(postDir(slug), "carousel.json"), "utf8")) as {
  slides: { text: string; kicker: string; image?: string; insets?: string[] }[];
  style?: CarouselStyle; // historia (default), lista or cronologia
  timeline?: { from: number; to: number }; // cronologia: the years at the ends of the line (default: first and last kicker)
  question?: { kea: string; pt: string; en: string };
  planItem?: string;
  theme?: Post["theme"]; // read by video/src/Root.tsx (slides only)
  // Optional overrides when the carousel tells more than the original post:
  descriptions?: Post["descriptions"];
  facebook?: { kea: string; pt: string; en?: string; invite?: { kea: string; pt: string }; keaReviewed?: boolean };
  facts?: Post["facts"];
  sources?: Post["sources"];
};
const n = spec.slides.length;
if (n < CAROUSEL_SLIDES.min || n > CAROUSEL_SLIDES.max) {
  console.error(`✗ o carrossel tem ${n} slides; devem ser ${CAROUSEL_SLIDES.target} a ${CAROUSEL_SLIDES.max}`);
  process.exit(1);
}
if (n < CAROUSEL_SLIDES.target) console.log(`! ${n} slides: os carrosséis novos levam ${CAROUSEL_SLIDES.target} a ${CAROUSEL_SLIDES.max}`);
if (spec.style && !CAROUSEL_STYLES.includes(spec.style)) {
  console.error(`✗ style "${spec.style}" desconhecido (${CAROUSEL_STYLES.join(", ")})`);
  process.exit(1);
}
for (const s of spec.slides) {
  for (const id of [s.image, ...(s.insets ?? [])].filter(Boolean)) {
    if (!post.images.some((i) => i.id === id && i.credit)) {
      console.error(`✗ imagem ${id} não existe ou não foi descarregada`);
      process.exit(1);
    }
  }
}

const dir = path.join(OUT_DIR, `${slug}.carrossel`);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
// --sequence writes one PNG per frame into the given folder.
const frames = path.join(dir, "_frames");
execFileSync(
  "npx",
  ["remotion", "render", "Slide", frames, `--props=${JSON.stringify({ slug })}`, "--sequence", "--image-format=png"],
  { cwd: ROOT, stdio: "inherit" },
);
const files = fs.readdirSync(frames).filter((f) => f.endsWith(".png")).sort();
files.forEach((f, i) => fs.renameSync(path.join(frames, f), path.join(dir, `${String(i + 1).padStart(2, "0")}.png`)));
fs.rmSync(frames, { recursive: true, force: true });

// Caption: same rules as the reels (kea first, sources, credits), with the carousel's own question.
// Only the images on the slides are credited.
const used = new Set(spec.slides.flatMap((s) => [s.image, ...(s.insets ?? [])]).filter(Boolean));
// Extra facts must cite sources that exist (post's or the carousel's own), each at least twice.
const sources = [...post.sources, ...(spec.sources ?? []).filter((x) => !post.sources.some((p) => p.id === x.id))];
for (const f of spec.facts ?? []) {
  const ids = new Set(f.sources);
  const missing = [...ids].filter((id) => !sources.some((x) => x.id === id));
  if (missing.length || ids.size < 2) {
    console.error(`✗ facto "${f.claim.slice(0, 60)}": ${missing.length ? `fontes desconhecidas ${missing.join(", ")}` : "precisa de 2 fontes"}`);
    process.exit(1);
  }
}
const item = spec.planItem ? allPlanItems().find(({ item }) => item.id === spec.planItem)?.item : undefined;
// The carousel's own Facebook text wins (a repurposed reel already has one).
const fbText = spec.facebook ?? post.facebook ?? item?.facebook;
const merged: Post = {
  ...post,
  images: post.images.filter((i) => used.has(i.id)),
  facts: [...post.facts, ...(spec.facts ?? [])],
  sources,
  ...(spec.descriptions && { descriptions: spec.descriptions }),
  ...(spec.question && { question: spec.question }),
  ...(fbText && { facebook: { keaReviewed: false, ...fbText } }),
};
// Reference carousels (lista, cronologia) ask to be saved: saves are what push a carousel beyond the followers.
const SAVE_LINE = "🔖 Guarda este post para consultar mais tarde. / Save this post for later.";
const caption = spec.style && SAVE_STYLES.includes(spec.style) ? withSaveLine(buildCaption(merged)) : buildCaption(merged);
fs.writeFileSync(path.join(dir, "caption.txt"), caption);
const fb = buildFacebook(merged);
if (fb) fs.writeFileSync(path.join(dir, "facebook.txt"), fb);
if (spec.descriptions && !spec.descriptions.kea.reviewed) console.log("! o crioulo da descrição é rascunho: precisa de revisão");

if (caption.length > INSTAGRAM_CAPTION_LIMIT) console.log(`! a descrição tem ${caption.length} caracteres; o Instagram aceita ${INSTAGRAM_CAPTION_LIMIT}`);
console.log(`✓ ${n} slides em ${path.relative(ROOT, dir)}/ · caption.txt (${caption.length} caracteres)${fb ? " · facebook.txt" : ""}`);

// The save line goes right after the question block (💬), before sources and credits.
function withSaveLine(caption: string) {
  const blocks = caption.trimEnd().split("\n\n");
  const q = blocks.findIndex((b) => b.startsWith("💬"));
  blocks.splice(q < 0 ? blocks.length : q + 1, 0, SAVE_LINE);
  return blocks.join("\n\n") + "\n";
}
