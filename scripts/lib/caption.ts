import type { Post } from "./schema.ts";
import { creditName } from "./credit.ts";

// Short citations (full URLs live in post.json) and image credits, for both captions.
function sourcesAndCredits(post: Post) {
  const cited = new Set(post.facts.flatMap((f) => f.sources));
  const sources = [
    ...new Set(
      post.sources
        .filter((s) => cited.has(s.id))
        .map((s) => s.cite ?? `${[s.author, s.title].filter(Boolean).join(", ")}${s.year ? ` (${s.year})` : ""}`),
    ),
  ];

  const credits = post.images.map((img) => {
    const c = img.credit;
    if (!c) return `${img.depicts}: crédito em falta`;
    const modern = img.kind === "modern" ? ", foto atual" : "";
    const license = /public domain/i.test(c.license) ? "domínio público" : c.license;
    if (c.permission) return `${creditName(img)} (com autorização)`;
    return `${creditName(img)} (${img.date}${modern}, ${license}${c.site ? `, ${c.site}` : ""})`;
  });
  return { sources, credits };
}

// Instagram. Order fixed by CLAUDE.md: kea (first line = hook), local language (diaspora posts),
// pt, en, question x3, sources, image credits.
export function buildCaption(post: Post): string {
  const { kea, local, pt, en } = post.descriptions;
  const q = post.question;
  const { sources, credits } = sourcesAndCredits(post);

  // The framing sentence closes each language block (colonial periods, political figures).
  // The short local text has no framing of its own: it stays as short as possible.
  const f = post.framing;
  const blocks = [
    [kea.text.trim(), f?.kea].filter(Boolean).join("\n"),
    ...(local?.text.trim() ? [local.text.trim()] : []),
    [pt.text.trim(), f?.pt].filter(Boolean).join("\n"),
    [en.text.trim(), f?.en].filter(Boolean).join("\n"),
    `💬 ${[q.kea, q.pt, q.en].map((s) => s.trim()).join(" / ")}`,
    ...tailBlocks(post, sources, credits),
  ];
  return blocks.join("\n\n") + "\n";
}

// Sources, image credits and hashtags: the same at the end of Instagram and Facebook texts.
function tailBlocks(post: Post, sources: string[], credits: string[]) {
  // Posts with no facts or images (e.g. a thank-you post) have no sources or credits to list.
  const out: string[] = [];
  if (sources.length) out.push(`📚 Fontes / Sources: ${sources.join("; ")}.`);
  // "Wikimedia Commons" in the heading only when every credited image comes from there.
  const allCommons = post.images.every((i) => !i.credit?.site && !i.credit?.permission);
  if (credits.length) out.push(`📷 Imagens / Images${allCommons ? ", Wikimedia Commons" : ""}: ${[...new Set(credits)].join("; ")}.`);
  if (post.hashtags.length) out.push(post.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" "));
  return out;
}

export const INSTAGRAM_CAPTION_LIMIT = 2200;

// Facebook: the longer text, Kriolu, the short local text (diaspora posts), Portuguese, English (optional). Each language ends with
// the framing sentence and then the invitation to share family memories; sources and credits follow.
export function buildFacebook(post: Post): string | null {
  const fb = post.facebook;
  if (!fb) return null;
  const f = post.framing;
  const inv = fb.invite ?? post.question;
  const lang = (body: string, framing?: string, invite?: string) => [body.trim(), framing, invite?.trim()].filter(Boolean).join("\n");
  const { sources, credits } = sourcesAndCredits(post);
  const blocks = [
    lang(fb.kea, f?.kea, inv.kea),
    ...(fb.local?.trim() ? [fb.local.trim()] : []),
    lang(fb.pt, f?.pt, inv.pt),
    ...(fb.en ? [lang(fb.en, f?.en, inv.en ?? post.question.en)] : []),
    ...tailBlocks(post, sources, credits),
  ];
  return blocks.join("\n\n") + "\n";
}
