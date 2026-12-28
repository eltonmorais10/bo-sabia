import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";
import { ROOT } from "./post.ts";
import { LOCAL_LANGUAGES, ThemeSchema } from "./schema.ts";

// Editorial planning: content/plans/<start>.yaml (one item per day), content/calendar.yaml
// (Cabo Verde dates) and content/ideas.yaml (backlog + index of produced posts).

export const PLANS_DIR = path.join(ROOT, "content/plans");
export const CALENDAR_FILE = path.join(ROOT, "content/calendar.yaml");
export const IDEAS_FILE = path.join(ROOT, "content/ideas.yaml");

export const ISLANDS = [
  "Santo Antão", "São Vicente", "Santa Luzia", "São Nicolau", "Sal", "Boa Vista",
  "Maio", "Santiago", "Fogo", "Brava", "Cabo Verde", "Diáspora",
] as const;

// Suggested categories; others are allowed but the list keeps the balance check meaningful.
export const CATEGORIES = [
  "política", "cultura", "diáspora", "ciência", "pirataria", "aviação", "música",
  "literatura", "religião", "economia", "natureza", "desporto", "escravatura", "navegação",
] as const;

export const PLAN_FORMATS = ["short", "story", "carousel", "date", "quiz"] as const;
export type PlanFormat = (typeof PLAN_FORMATS)[number];
// Carousel kinds (2026-11-11): "lista" and "cronologia" are reference posts people save; "historia" tells one story.
export const CAROUSEL_STYLES = ["historia", "lista", "cronologia"] as const;
export type CarouselStyle = (typeof CAROUSEL_STYLES)[number];
export const SAVE_STYLES: CarouselStyle[] = ["lista", "cronologia"];
// What /produce can make today. Everything else is produced by hand.
export const AUTO_FORMATS: PlanFormat[] = ["short", "story"];
export const EXPERIMENTS_FILE = path.join(ROOT, "content/experiments.yaml");

export const STATUSES = ["proposed", "topic_approved", "rejected", "produced", "published"] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data YYYY-MM-DD");

export const PlanSourceSchema = z.object({
  title: z.string(),
  publisher: z.string().optional(),
  url: z.string(),
  quote: z.string(), // copied from the page, which was actually opened
  accessed: isoDate,
});

export const PlanImageSchema = z.object({
  commons: z.string(), // "File:..."
  depicts: z.string(),
  date: z.string(), // when it was made
  license: z.string(),
});

export const CollabSchema = z.object({
  name: z.string(),
  instagram: z.string().optional(), // @handle to add as collaborator when publishing
  facebook: z.string().optional(), // page to tag (facebook.com/<this>)
  invitedAt: isoDate.optional(),
  via: z.string().optional(), // e.g. "Instagram DM"
  status: z.enum(["to_invite", "invited", "accepted", "declined", "no_answer", "tag_only"]), // tag_only: no invite, just tag the page
  note: z.string().optional(),
});

export const PlanItemSchema = z.object({
  id: z.string(),
  date: isoDate,
  status: z.enum(STATUSES),
  title: z.string(),
  hook: z.string(), // one sentence with the full surprise
  island: z.string(),
  category: z.string(),
  era: z.string(), // e.g. "século XVI"
  year: z.number().optional(),
  format: z.enum(PLAN_FORMATS),
  style: z.enum(CAROUSEL_STYLES).optional(), // carousels only (required on new proposals)
  production: z.enum(["auto", "manual"]),
  repurposeOf: z.string().optional(), // slug of the post this item reuses in another format
  calendar: z.string().optional(), // id in calendar.yaml when the item marks that date
  chain: z.string().optional(), // id or slug of the related post it follows
  sources: z.array(PlanSourceSchema),
  images: z.object({
    checkedAt: isoDate,
    verdict: z.enum(["ok", "insufficient"]),
    files: z.array(PlanImageSchema),
  }),
  // Longer Facebook version: Kriolu first, then Portuguese (English optional, last).
  facebook: z.object({ kea: z.string(), pt: z.string(), en: z.string().optional(), keaReviewed: z.boolean() }),
  why: z.string(), // why this topic/format, e.g. the metrics behind it
  details: z.array(z.string()).optional(), // concrete, human details (each backed by the sources above)
  rejectedReason: z.string().optional(),
  replaces: z.string().optional(), // id of the rejected item this one replaces
  slug: z.string().optional(), // set by /produce
  // A produced reel that goes out as an image (the cover at 4:5, out/<slug>.feed.png), e.g. to keep 48 h between reels.
  publishAs: z.literal("image").optional(),
  // Story that also gets a long (75–95 s) Facebook version: the story stays as v1 for Instagram (CLAUDE.md, format "long").
  longVersion: z.boolean().optional(),
  theme: ThemeSchema.optional(), // visual variant the /produce copies into post.json (e.g. the diaspora week)
  localLanguage: z.enum(Object.keys(LOCAL_LANGUAGES) as [keyof typeof LOCAL_LANGUAGES]).optional(), // short local text in the descriptions
  // Partner pages invited to this post (Instagram Collab / Facebook tag). Elton sends the invites; this only records them.
  collab: z.array(CollabSchema).optional(),
});
export type PlanItem = z.infer<typeof PlanItemSchema>;

export const PlanFileSchema = z.object({
  start: isoDate,
  days: z.number().int().positive(),
  createdAt: isoDate,
  // Posts per week. 7 (default) = one a day with the full weekly mix; 3 = the lighter rhythm
  // agreed with Elton on 2026-12-28 (and with Kriolish from mid-January 2027).
  postsPerWeek: z.number().int().min(1).max(7).optional(),
  items: z.array(PlanItemSchema),
});
export type PlanFile = z.infer<typeof PlanFileSchema>;

const CalendarSourceSchema = z.object({
  title: z.string(),
  publisher: z.string().optional(),
  url: z.string(),
  quote: z.string(),
  accessed: isoDate,
});

export const CalendarEntrySchema = z.object({
  id: z.string(),
  mmdd: z.string().regex(/^\d{2}-\d{2}$/),
  year: z.number().optional(),
  title: z.string(),
  type: z.enum(["national", "municipal", "birth", "death", "international", "unesco"]),
  priority: z.enum(["high", "normal"]), // high: /plan must place a date post or related topic
  island: z.string().optional(),
  person: z.string().optional(),
  source: CalendarSourceSchema,
  secondSource: CalendarSourceSchema.optional(), // when available, or when sources disagree
  note: z.string().optional(), // disagreements between sources, caveats
  verified: z.boolean(), // false until Elton confirms it
});
export type CalendarEntry = z.infer<typeof CalendarEntrySchema>;

export const IdeaSchema = z.object({
  slug: z.string().optional(),
  title: z.string(),
  year: z.number().optional(),
  island: z.string().optional(),
  category: z.string().optional(),
  era: z.string().optional(),
  status: z.enum(["idea", "researching", "scripted", "produced", "published"]),
  notes: z.string().optional(),
  from: z.string().optional(), // e.g. "comentário no Instagram"
  addedAt: z.string().optional(),
});
export type Idea = z.infer<typeof IdeaSchema>;

export const today = () => new Date().toISOString().slice(0, 10);

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function parseOrDie<T>(schema: z.ZodType<T>, data: unknown, file: string): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    const msg = r.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`${path.relative(ROOT, file)} inválido:\n${msg}`);
  }
  return r.data;
}

export function planFiles(): string[] {
  if (!fs.existsSync(PLANS_DIR)) return [];
  return fs
    .readdirSync(PLANS_DIR)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => path.join(PLANS_DIR, f));
}

export function loadPlan(file: string): PlanFile {
  return parseOrDie(PlanFileSchema, YAML.parse(fs.readFileSync(file, "utf8")), file);
}

export function savePlan(file: string, plan: PlanFile) {
  plan.items.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, YAML.stringify(plan, { lineWidth: 0 }));
}

// Every plan item with the file it lives in.
export function allPlanItems(): { file: string; item: PlanItem }[] {
  return planFiles().flatMap((file) => loadPlan(file).items.map((item) => ({ file, item })));
}

export function loadCalendar(): CalendarEntry[] {
  if (!fs.existsSync(CALENDAR_FILE)) return [];
  const data = YAML.parse(fs.readFileSync(CALENDAR_FILE, "utf8")) as { dates?: unknown[] };
  return parseOrDie(z.array(CalendarEntrySchema), data?.dates ?? [], CALENDAR_FILE);
}

export function loadIdeas(): Idea[] {
  if (!fs.existsSync(IDEAS_FILE)) return [];
  return parseOrDie(z.array(IdeaSchema), YAML.parse(fs.readFileSync(IDEAS_FILE, "utf8")) ?? [], IDEAS_FILE);
}

// Appends to ideas.yaml keeping its comments.
export function appendIdea(idea: Idea) {
  const doc = YAML.parseDocument(fs.existsSync(IDEAS_FILE) ? fs.readFileSync(IDEAS_FILE, "utf8") : "[]");
  const list = doc.contents as YAML.YAMLSeq;
  list.add(doc.createNode(idea));
  fs.writeFileSync(IDEAS_FILE, doc.toString({ lineWidth: 0 }));
}

// Changes the status of a produced post in ideas.yaml, keeping its comments. False if the slug isn't there.
export function setIdeaStatus(slug: string, status: Idea["status"]) {
  if (!fs.existsSync(IDEAS_FILE)) return false;
  const doc = YAML.parseDocument(fs.readFileSync(IDEAS_FILE, "utf8"));
  const list = doc.contents as YAML.YAMLSeq<YAML.YAMLMap>;
  const hit = list.items.find((m) => m.get("slug") === slug);
  if (!hit) return false;
  hit.set("status", status);
  fs.writeFileSync(IDEAS_FILE, doc.toString({ lineWidth: 0 }));
  return true;
}

// Calendar entries falling on [start, start + days).
export function calendarInRange(start: string, days: number) {
  const cal = loadCalendar();
  const out: { date: string; entry: CalendarEntry }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    for (const entry of cal) if (date.slice(5) === entry.mmdd) out.push({ date, entry });
  }
  return out;
}

// Approved items still to come (today included), and the warning when fewer than 5.
export const MIN_APPROVED_AHEAD = 5;
export function approvedAhead() {
  const t = today();
  return allPlanItems()
    .filter(({ item }) => item.status === "topic_approved" && item.date >= t)
    .sort((a, b) => a.item.date.localeCompare(b.item.date));
}
export function approvedWarning(): string | null {
  const n = approvedAhead().length;
  return n < MIN_APPROVED_AHEAD
    ? `⚠ só ${n} post(s) aprovado(s) a partir de hoje (mínimo ${MIN_APPROVED_AHEAD}): corre /plan ou aprova propostas.`
    : null;
}

export const norm = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export const century = (year?: number) => (year ? Math.floor((year - 1) / 100) + 1 : undefined);
