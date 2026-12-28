import { z } from "zod";

// Shape only. Empty strings are allowed so a post can be drafted bit by bit;
// the editorial rules (CLAUDE.md) are enforced in rules.ts.

// Source priority (CLAUDE.md, "Regras de fontes e correções"): Cabo Verdean institutions first,
// then academic work, then press and general sites. Wikipedia is never a final source.
export const SOURCE_TYPES = ["institucional-cv", "institucional", "académica", "imprensa", "geral"] as const; // institucional: museus, arquivos e organismos fora de Cabo Verde

export const SourceSchema = z.object({
  id: z.string(),
  author: z.string(),
  title: z.string(),
  publisher: z.string().optional(),
  year: z.union([z.number(), z.string()]).optional(),
  type: z.enum(SOURCE_TYPES).optional(), // required on new posts
  url: z.string(), // may be "" when the source is a local document (file)
  file: z.string().optional(), // document saved in content/sources/, e.g. "aeroporto-sal/asa-25-anos-p12.pdf"
  pages: z.string().optional(),
  accessed: z.string(), // YYYY-MM-DD, the day the URL was opened and checked
  notes: z.string().optional(),
  cite: z.string().optional(), // short form for the caption, e.g. "FitzRoy, Narrative (1839)"
});

export const FactSchema = z.object({
  claim: z.string(),
  sources: z.array(z.string()), // ids from sources[]
  notes: z.string().optional(), // caveats, e.g. a source that disagrees
  // Ties something that exists today to its historical origin ("o aeroporto atual é…"): checked on its own.
  presentLink: z.boolean().optional(),
  // A concrete, human detail used in the script (a name, a number, an object, an expression of the time).
  detail: z.boolean().optional(),
});

export const CreditSchema = z.object({
  file: z.string(), // file name inside assets/
  author: z.string(),
  license: z.string(),
  licenseUrl: z.string().optional(),
  sourceUrl: z.string(), // Commons file page (or the photo page on `site`)
  // Where the file comes from when it is not Wikimedia Commons (e.g. "Flickr"): filled by hand, since
  // fetch-images only reads Commons. The image's `commons` then holds that page's URL.
  site: z.string().optional(),
  // Written permission from the holder, for photos without a free licence (e.g. "Museu Virtual, Messenger, 2026-11-24").
  // The credit is then shown exactly as `author` (the holder's wording), with no licence.
  permission: z.string().optional(),
  originalDate: z.string().optional(),
  fetchedAt: z.string(),
  width: z.number().optional(), // pixels of the saved file (after crop)
  height: z.number().optional(),
});

export const ImageSchema = z.object({
  id: z.string(),
  commons: z.string(), // "File:...."
  kind: z.enum(["period", "portrait", "modern"]),
  depicts: z.string(), // what it shows, in pt
  place: z.string(),
  date: z.string(), // when it was made, e.g. "1832" or "c. 1840"
  // Crop applied at download, in % of the original (e.g. to keep only the plate of a scanned book page).
  crop: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional(),
  focus: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).optional(), // % for object-position
  creditAs: z.string().optional(), // short author name for the caption when Commons lists several
  fit: z.enum(["cover", "blur"]).optional(), // "blur": whole image over a blurred copy, for small/wide photos
  credit: CreditSchema.optional(), // filled by fetch-images
});

// Animated elements that pop in when the narrator says the word in `at`
// (first word of the segment that starts with it, ignoring case, accents and punctuation).
export const OverlaySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("badge"), at: z.string(), text: z.string() }), // e.g. "1922"
  z.object({ type: z.literal("counter"), at: z.string(), to: z.number(), suffix: z.string().optional() }),
  z.object({ type: z.literal("pin"), at: z.string(), label: z.string() }),
  z.object({
    type: z.literal("icon"),
    at: z.string(),
    name: z.enum(["plane", "star", "fuel", "wave", "cross", "check", "fire"]),
    label: z.string().optional(),
  }),
  // Map card drawing the flight path; route and stop ids from video/src/route.ts. Animates from `from` to `to`.
  z.object({ type: z.literal("route"), at: z.string(), route: z.string(), to: z.string(), from: z.string().optional() }),
  z.object({ type: z.literal("planes"), at: z.string(), lost: z.number() }), // row of planes, first `lost` crossed out
]);

export const TRANSITIONS = ["fade", "slide", "zoom", "whip", "flash"] as const;

export const SegmentSchema = z.object({
  id: z.string(),
  text: z.string(), // narrated text (pt); ElevenLabs v3 tags like [pause] allowed
  image: z.string().optional(), // id from images[]; not used by the closing "follow" segment
  cta: z.boolean().optional(), // closing "Segue o Bô Sabia" line: shows content/brand/follow.png
  transition: z.enum(TRANSITIONS).optional(), // how this segment's image enters (default fade)
  overlays: z.array(OverlaySchema).optional(),
  en: z.string().optional(), // English subtitle line for this sentence (collab posts with an English-speaking partner)
});

// Fixed reel structure (CLAUDE.md, "Regras de reels"): one-sentence hook shown in big text from
// frame 0, a fact of 2–4 sentences, and a call to action over the follow card.
export const HookSchema = SegmentSchema.omit({ cta: true, transition: true }).extend({
  image: z.string(),
  screenText: z.string().optional(), // big on-screen text; defaults to the narrated sentence without audio tags
  textAt: z.enum(["top", "bottom"]).optional(), // where the big text sits (default bottom, so faces stay visible)
});
export const CtaSchema = z.object({ id: z.string().optional(), text: z.string(), en: z.string().optional() });
export const StructuredScriptSchema = z.object({
  hook: HookSchema,
  body: z.array(SegmentSchema),
  cta: CtaSchema,
});

// Provisional since 2026-10-25 (content/experiments.yaml): "story" is the main format, "short" is
// an Instagram teaser. Body sentences grow with the length.
export const FORMATS = {
  story: { min: 30, max: 45, bodySentences: [4, 8] }, // default
  short: { min: 10, max: 15, bodySentences: [2, 4] },
  // Test since 2026-11-06 (Roma, Facebook): a longer story when the facts and images allow it.
  long: { min: 75, max: 95, bodySentences: [10, 16] },
} as const;
export const MIN_DETAILS = 2; // concrete, human details per reel (names, numbers, objects, period expressions)
export type Format = keyof typeof FORMATS;

// The closing line asks for an action: it starts with one of these verbs
// (e.g. "Comenta se já conhecias!", "Partilha com quem já visitou a Cidade Velha!").
export const CTA_VERBS = ["Comenta", "Partilha"];

// One collection of Instagram/Facebook Insights for a published post. Appended by `npm run metrics`
// (by hand) or `npm run metrics:sync` (Graph API or a Meta Business Suite CSV). The API does not give
// every number for every kind of post (e.g. no 3-second retention, no followers per Instagram reel,
// no watch time for carousels), so those fields are optional: missing means "not available", never 0.
export const MetricSchema = z.object({
  collectedAt: z.string(), // YYYY-MM-DD
  platform: z.enum(["instagram", "facebook"]),
  source: z.enum(["manual", "api", "csv"]).optional(), // absent on the collections typed by hand before 2026-11-05
  mediaId: z.string().optional(), // Instagram/Facebook ID of the publication (a post can go out as reel and carousel)
  kind: z.enum(["reel", "carousel", "image", "video", "other"]).optional(),
  views: z.number().int().nonnegative(), // visualizações
  reach: z.number().int().nonnegative().optional(), // visualizadores (contas alcançadas); the API has none for Facebook reels
  avgWatchTimeSec: z.number().nonnegative().optional(), // tempo médio de visualização (reels)
  retention3s: z.number().min(0).max(100).optional(), // % que ainda vê aos 3 segundos: Instagram = 100 − skipRate; Facebook = curva de retenção no segundo 3 (desde 2026-11-24)
  retention10s: z.number().min(0).max(100).optional(), // só Facebook (desde 2026-11-24): curva de retenção no segundo 10, que distingue os reels melhor do que os 3 s
  followersGained: z.number().int().optional(), // seguidores ganhos
  likes: z.number().int().nonnegative().optional(),
  comments: z.number().int().nonnegative().optional(),
  saves: z.number().int().nonnegative().optional(),
  shares: z.number().int().nonnegative().optional(),
  skipRate: z.number().min(0).max(100).optional(), // Instagram "taxa de perdas": % que saiu nos primeiros 3 s
  notes: z.string().optional(),
});

// Where a post went out, so later syncs match by ID instead of by date. Written by metrics:sync
// (Meta) and by npm run youtube (YouTube Shorts, since 2026-11-17).
export const META_PLATFORMS = ["instagram", "facebook"] as const;
export const PublicationSchema = z.object({
  platform: z.enum([...META_PLATFORMS, "youtube"]),
  kind: z.enum(["reel", "carousel", "image", "video", "other"]),
  id: z.string(),
  permalink: z.string().optional(),
  publishedAt: z.string(), // ISO date-time
});

// Languages used for the local text of diaspora posts (the safest choice for each place, 2026-11-03).
export const LOCAL_LANGUAGES = { it: "italiano", es: "castelhano", nl: "neerlandês", fr: "francês" } as const;
export const LOCAL_TEXT_MAX = 450; // characters: the hook and two or three simple sentences
export const LocalTextSchema = z.object({
  lang: z.enum(Object.keys(LOCAL_LANGUAGES) as [keyof typeof LOCAL_LANGUAGES]),
  text: z.string(),
  reviewed: z.boolean(),
});
export const THEMES = ["diaspora"] as const;
export const ThemeSchema = z.object({ name: z.enum(THEMES), to: z.string().optional() });

export const PostSchema = z.object({
  slug: z.string(),
  title: z.string(),
  status: z.enum(["draft", "review", "approved", "published"]),
  event: z.object({ date: z.string(), place: z.string() }),
  // Reels have narration and a script; carousel-only posts (format "carousel") have neither,
  // their slides live in carousel.json.
  narration: z.object({
    model: z.string(),
    voiceId: z.string(),
    language: z.string(),
    stability: z.number().optional(), // eleven_v3: 0 = creative (most expressive), 0.5 = natural, 1 = robust
    tempo: z.number().optional(), // playback speed applied in the video (pitch kept), e.g. 1.1
    maxPause: z.number().optional(), // seconds; longer silences are cut down to this in narration.mp3
    // How a written form is said, e.g. { "B.Léza": "Bêléza" }: the voice reads the spoken form and
    // the captions keep the written one. The key must sit inside one written word ("B.Léza": "Bê Léza" is fine).
    say: z.record(z.string(), z.string()).optional(),
  }).optional(),
  // Posts made before the reel rules keep a flat list of segments; new posts use the fixed structure.
  script: z.union([z.array(SegmentSchema), StructuredScriptSchema]).optional(),
  format: z.enum(["short", "story", "long", "carousel"]).optional(), // set on every new post; absent on old posts
  descriptions: z.object({
    kea: z.object({ text: z.string(), reviewed: z.boolean() }),
    // Short text in the language of the place (diaspora posts), right after the Kriolu. Nobody reviews
    // these, so they stay short and simple; `reviewed` is true only if Elton gets someone to read it.
    local: LocalTextSchema.optional(),
    pt: z.object({ text: z.string() }),
    en: z.object({ text: z.string() }),
  }),
  // Visual variant over the same colours and type: "diaspora" adds the week's tag and a
  // Cabo Verde → destination route (`to` is a stop id in video/src/route.ts, diaspora-2026).
  theme: ThemeSchema.optional(),
  question: z.object({ kea: z.string(), pt: z.string(), en: z.string() }),
  hashtags: z.array(z.string()),
  facts: z.array(FactSchema),
  sources: z.array(SourceSchema),
  images: z.array(ImageSchema),
  metrics: z.array(MetricSchema).optional(),
  published: z.array(PublicationSchema).optional(),
  // YouTube Shorts: a title other than post.title (max. 100 characters with " | Bô Sabia? CV").
  youtube: z.object({ title: z.string().optional() }).optional(),
  // Longer Facebook text (Kriolu and Portuguese first; English optional). Ends with the memories invitation.
  facebook: z
    .object({
      kea: z.string(),
      pt: z.string(),
      en: z.string().optional(),
      local: z.string().optional(), // same language as descriptions.local, just as short
      // Longer closing invitation for Facebook; defaults to `question`. Always about family memories.
      invite: z.object({ kea: z.string(), pt: z.string(), en: z.string().optional() }).optional(),
      keaReviewed: z.boolean(),
    })
    .optional(),
  // Framing sentence added to each description when the post touches colonial periods or political figures.
  framing: z.object({ kea: z.string(), pt: z.string(), en: z.string() }).optional(),
  // Cover image/text when they should differ from the hook frame (2026-11-14: covers are period photos,
  // ideally with people; a current photo only for a strong landscape). Instagram takes the cover apart from the video.
  cover: z.object({ image: z.string().optional(), text: z.string().optional(), en: z.string().optional(), textAt: z.enum(["top", "bottom"]).optional() }).optional(),
  // Corrections made after publishing (details in content/corrections.md).
  corrections: z.array(z.object({ date: z.string(), note: z.string() })).optional(),
});

export type Post = z.infer<typeof PostSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type PostImage = z.infer<typeof ImageSchema>;
export type Segment = z.infer<typeof SegmentSchema>;
export type Overlay = z.infer<typeof OverlaySchema>;
export type Metric = z.infer<typeof MetricSchema>;

export type Role = "hook" | "body" | "cta" | "legacy";
export type ScriptSegment = Segment & { role: Role; screenText?: string; textAt?: "top" | "bottom" };

// Every post as one ordered list of segments, whichever script shape it uses.
export function segmentsOf(post: Pick<Post, "script">): ScriptSegment[] {
  const s = post.script;
  if (!s) return [];
  if (Array.isArray(s)) return s.map((x) => ({ ...x, role: "legacy" as const }));
  return [
    { ...s.hook, role: "hook" },
    ...s.body.map((b) => ({ ...b, role: "body" as const })),
    { id: s.cta.id ?? "cta", text: s.cta.text, en: s.cta.en, cta: true, role: "cta" },
  ];
}

// Structured reels (hook/body/cta). Old reels have a flat list; carousel-only posts have no script.
export const isStructured = (post: Pick<Post, "script">) => !!post.script && !Array.isArray(post.script);
export const isCarousel = (post: Pick<Post, "format">) => post.format === "carousel";

export type Word = { text: string; start: number; end: number };
export type Alignment = {
  textHash: string;
  duration: number;
  words: Word[];
  segments: { id: string; start: number; end: number }[];
};
