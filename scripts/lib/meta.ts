import type { Metric } from "./schema.ts";

// Meta Graph API (Instagram + Facebook Page) for npm run metrics:sync. Metric names checked in
// Meta's docs on 2026-11-05 (Instagram Media Insights v27.0, Video Insights, Page/Post Insights):
// - Instagram plays, clips_replays_count, ig_reels_aggregated_all_plays_count, video_views and
//   impressions are gone (April 2025): `views` replaces them.
// - Facebook post_impressions (Nov 2025) and post_impressions_unique (June 2025) are gone:
//   post_media_view and post_total_media_view_unique replace them.
// - No API gives "3-second retention": Instagram has `reels_skip_rate` (estimated, in development),
//   so retention3s = 100 − skip rate. Facebook has only a retention curve (post_video_retention_graph):
//   since 2026-11-24 retention3s is read from that curve at second 3 (see retentionAt below). The two
//   are measured differently by each network, so they are not directly comparable.
// The token goes in the Authorization header, never in a URL, and never appears in messages.

export type Platform = Metric["platform"];
export type Kind = "reel" | "carousel" | "image" | "video" | "other";
export type Publication = {
  platform: Platform;
  kind: Kind;
  id: string;
  permalink?: string;
  publishedAt: string; // ISO date-time
  caption: string;
  metrics: Omit<Metric, "collectedAt" | "platform" | "source">;
  notes: string[]; // metrics that were not available for this publication
};

export type MetaEnv = { token: string; pageId?: string; igUserId?: string; version: string; base: string };

export function metaEnv(): MetaEnv {
  const token = process.env.META_PAGE_TOKEN;
  if (!token) throw new Error("Falta META_PAGE_TOKEN no .env (ver README, \"Métricas automáticas\")");
  const pageId = process.env.META_PAGE_ID;
  const igUserId = process.env.META_IG_USER_ID;
  if (!pageId && !igUserId) throw new Error("Falta META_PAGE_ID e/ou META_IG_USER_ID no .env");
  return {
    token,
    pageId,
    igUserId,
    version: process.env.META_GRAPH_VERSION ?? "v27.0",
    base: process.env.META_GRAPH_BASE ?? "https://graph.facebook.com", // overridable only for tests
  };
}

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number } };

export async function get<T>(env: MetaEnv, pathOrUrl: string, params: Record<string, string> = {}): Promise<T> {
  const url = pathOrUrl.startsWith("http") ? new URL(pathOrUrl) : new URL(`${env.base}/${env.version}/${pathOrUrl}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.delete("access_token"); // paging links may carry one; the header is enough
  const res = await fetch(url, { headers: { Authorization: `Bearer ${env.token}` } });
  const body = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok || body.error) {
    const e = body.error ?? {};
    const msg = (e.message ?? `HTTP ${res.status}`).split(env.token).join("<token>");
    throw Object.assign(new Error(`Graph API ${url.pathname}: ${msg}`), { code: e.code, status: res.status });
  }
  return body;
}

// POST with form parameters (only used to publish an approved reply: npm run comments:reply).
async function send<T>(env: MetaEnv, path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${env.base}/${env.version}/${path}`);
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.token}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  const body = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok || body.error) {
    const e = body.error ?? {};
    const msg = (e.message ?? `HTTP ${res.status}`).split(env.token).join("<token>");
    throw Object.assign(new Error(`Graph API ${url.pathname}: ${msg}`), { code: e.code, status: res.status });
  }
  return body;
}

// Follows paging.next until the items are older than `since` (or the pages end).
async function list<T extends { timestamp?: string; created_time?: string }>(env: MetaEnv, path: string, fields: string, since: string) {
  const out: T[] = [];
  let next: string | undefined = path;
  let params: Record<string, string> = { fields, limit: "50" };
  while (next) {
    const page: { data: T[]; paging?: { next?: string } } = await get(env, next, params);
    params = {};
    for (const item of page.data) {
      const when = item.timestamp ?? item.created_time ?? "";
      if (when && when.slice(0, 10) < since) return out;
      out.push(item);
    }
    next = page.paging?.next;
  }
  return out;
}

type InsightRow = { name: string; values?: { value: unknown }[]; total_value?: { value: unknown } };

// Asks for all metrics at once; if Meta refuses one (in development, not for this media type),
// asks one by one so the others still come back, and lists the refused ones in notes.
async function insights(env: MetaEnv, path: string, metrics: string[], notes: string[]) {
  const values = new Map<string, unknown>();
  const read = (rows: InsightRow[]) => {
    // Some post metrics come back twice (e.g. post_total_media_view_unique: lifetime, then a 0 row): keep the first.
    for (const r of rows) if (!values.has(r.name)) values.set(r.name, r.total_value?.value ?? r.values?.[0]?.value);
  };
  try {
    read((await get<{ data: InsightRow[] }>(env, path, { metric: metrics.join(",") })).data);
  } catch {
    for (const m of metrics) {
      try {
        read((await get<{ data: InsightRow[] }>(env, path, { metric: m })).data);
      } catch (e) {
        notes.push(`${m} indisponível (${(e as Error).message.replace(/^Graph API [^:]+: /, "").slice(0, 80)})`);
      }
    }
  }
  return values;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const int = (v: unknown) => (num(v) === undefined ? undefined : Math.round(num(v)!));
const round1 = (n: number) => Math.round(n * 10) / 10;
// Drops undefined so a missing number stays missing in post.json (never written as 0).
const compact = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

// ---------- Instagram ----------

type IgMedia = { id: string; caption?: string; media_type: string; media_product_type?: string; timestamp: string; permalink?: string };

const IG_REEL = ["views", "reach", "likes", "comments", "shares", "saved", "ig_reels_avg_watch_time", "reels_skip_rate"];
const IG_FEED = ["views", "reach", "likes", "comments", "shares", "saved", "follows"];

export async function instagramPublications(env: MetaEnv, since: string): Promise<Publication[]> {
  if (!env.igUserId) return [];
  const media = await list<IgMedia>(env, `${env.igUserId}/media`, "id,caption,media_type,media_product_type,timestamp,permalink", since);
  const out: Publication[] = [];
  for (const m of media) {
    const reel = m.media_product_type === "REELS";
    const kind: Kind = reel ? "reel" : m.media_type === "CAROUSEL_ALBUM" ? "carousel" : m.media_type === "IMAGE" ? "image" : m.media_type === "VIDEO" ? "video" : "other";
    const notes: string[] = [];
    const v = await insights(env, `${m.id}/insights`, reel ? IG_REEL : IG_FEED, notes);
    // Meta's page does not state the unit of ig_reels_avg_watch_time; read as milliseconds (like the
    // Facebook video metrics). metrics:sync warns when the result does not fit the reel's length.
    const avgMs = num(v.get("ig_reels_avg_watch_time"));
    const skip = num(v.get("reels_skip_rate"));
    if (reel) notes.push("seguidores por reel: o Instagram não dá este número pela API");
    out.push({
      platform: "instagram",
      kind,
      id: m.id,
      permalink: m.permalink,
      publishedAt: m.timestamp,
      caption: m.caption ?? "",
      notes,
      metrics: compact({
        views: int(v.get("views")) ?? 0,
        reach: int(v.get("reach")),
        likes: int(v.get("likes")),
        comments: int(v.get("comments")),
        shares: int(v.get("shares")),
        saves: int(v.get("saved")),
        avgWatchTimeSec: avgMs === undefined ? undefined : round1(avgMs / 1000),
        skipRate: skip === undefined ? undefined : round1(skip),
        retention3s: skip === undefined ? undefined : round1(100 - skip),
        followersGained: reel ? undefined : int(v.get("follows")),
      }),
    });
  }
  return out;
}

// ---------- Facebook ----------

type FbReel = { id: string; description?: string; created_time: string; permalink_url?: string; length?: number };
type FbPost = {
  id: string;
  message?: string;
  created_time: string;
  permalink_url?: string;
  attachments?: { data: { media_type?: string; type?: string }[] };
  shares?: { count: number };
  comments?: { summary?: { total_count: number } };
};

// Checked against the live API on 2026-11-05: Facebook reels have no reach metric any more
// (post_impressions_unique and post_video_views_unique are refused), so reach stays empty.
// fb_reels_total_plays counts replays too, like Instagram's `views` (blue_reels_play_count does not).
const FB_REEL = ["fb_reels_total_plays", "post_video_avg_time_watched", "post_video_followers", "post_video_social_actions", "post_video_likes_by_reaction_type", "post_video_retention_graph"];

// post_video_retention_graph comes as { "0": 0.99, …, "40": 0.14 }: the share of plays still watching
// at each of 41 points spread evenly over the video (checked against the live API on 2026-11-24: 41
// points for 43–44 s reels). Point i is at i/40 of the length, so second `sec` is point sec/40·length,
// read by linear interpolation between the two nearest points. Returns a percentage (0–100).
export function retentionAt(curve: unknown, lengthSec: number | undefined, sec: number): number | undefined {
  if (!curve || typeof curve !== "object" || !lengthSec || lengthSec <= 0) return undefined;
  const pts = Object.entries(curve as Record<string, unknown>)
    .map(([k, v]) => [Number(k), num(v)] as const)
    .filter((p): p is readonly [number, number] => Number.isInteger(p[0]) && p[1] !== undefined)
    .sort((a, b) => a[0] - b[0]);
  if (pts.length < 2) return undefined;
  const last = pts[pts.length - 1]![0];
  const x = Math.min((sec / lengthSec) * last, last);
  const i = pts.findIndex(([k]) => k >= x);
  if (i <= 0) return Math.min(100, round1(pts[0]![1] * 100));
  const [x0, y0] = pts[i - 1]!;
  const [x1, y1] = pts[i]!;
  const y = x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  return Math.min(100, round1(y * 100));
}
const FB_POST = ["post_media_view", "post_total_media_view_unique", "post_reactions_by_type_total"];

// post_video_social_actions and post_reactions_by_type_total come as { TYPE: count } objects.
const sumOf = (v: unknown) => (v && typeof v === "object" ? Object.values(v as Record<string, unknown>).reduce<number>((s, x) => s + (num(x) ?? 0), 0) : num(v));
const pick = (v: unknown, re: RegExp) =>
  v && typeof v === "object"
    ? Object.entries(v as Record<string, unknown>).filter(([k]) => re.test(k)).reduce<number | undefined>((s, [, x]) => (s ?? 0) + (num(x) ?? 0), undefined)
    : undefined;

// Page endpoints (video_reels, published_posts, insights) want the Page's own token. If .env has the
// user token instead, ask Meta for the Page token with it (kept in memory only, never printed).
export async function withPageToken(env: MetaEnv): Promise<MetaEnv> {
  try {
    const { access_token } = await get<{ access_token?: string }>(env, env.pageId!, { fields: "access_token" });
    return access_token ? { ...env, token: access_token } : env;
  } catch {
    return env;
  }
}

export async function facebookPublications(baseEnv: MetaEnv, since: string): Promise<Publication[]> {
  if (!baseEnv.pageId) return [];
  const env = await withPageToken(baseEnv);
  const out: Publication[] = [];

  const reels = await list<FbReel>(env, `${env.pageId}/video_reels`, "id,description,created_time,permalink_url,length", since);
  for (const r of reels) {
    const notes: string[] = ["alcance dos reels do Facebook: a API já não o dá"];
    const v = await insights(env, `${r.id}/video_insights`, FB_REEL, notes);
    const social = v.get("post_video_social_actions");
    const avgMs = num(v.get("post_video_avg_time_watched")); // milliseconds (Video Insights reference)
    out.push({
      platform: "facebook",
      kind: "reel",
      id: r.id,
      permalink: r.permalink_url ? new URL(r.permalink_url, "https://www.facebook.com").href : undefined,
      publishedAt: r.created_time,
      caption: r.description ?? "",
      notes,
      metrics: compact({
        views: int(v.get("fb_reels_total_plays")) ?? 0,
        avgWatchTimeSec: avgMs === undefined ? undefined : round1(avgMs / 1000),
        retention3s: retentionAt(v.get("post_video_retention_graph"), r.length, 3),
        retention10s: retentionAt(v.get("post_video_retention_graph"), r.length, 10),
        followersGained: int(v.get("post_video_followers")),
        likes: int(sumOf(v.get("post_video_likes_by_reaction_type"))) ?? pick(social, /reaction|like/i),
        comments: pick(social, /comment/i),
        shares: pick(social, /share/i),
      }),
    });
  }

  // Photo and multi-photo posts. Reels also show up here as video posts: those are skipped.
  const posts = await list<FbPost>(
    env,
    `${env.pageId}/published_posts`,
    "id,message,created_time,permalink_url,attachments{media_type,type},shares,comments.summary(true).limit(0)",
    since,
  );
  for (const p of posts) {
    const att = p.attachments?.data?.[0];
    const type = `${att?.media_type ?? ""} ${att?.type ?? ""}`.toLowerCase();
    if (/video|reel/.test(type)) continue;
    const kind: Kind = /album/.test(type) ? "carousel" : /photo/.test(type) ? "image" : "other";
    const notes: string[] = ["guardados: o Facebook não dá este número pela API"];
    const v = await insights(env, `${p.id}/insights`, FB_POST, notes);
    out.push({
      platform: "facebook",
      kind,
      id: p.id,
      permalink: p.permalink_url,
      publishedAt: p.created_time,
      caption: p.message ?? "",
      notes,
      metrics: compact({
        views: int(v.get("post_media_view")) ?? 0,
        reach: int(v.get("post_total_media_view_unique")),
        likes: int(sumOf(v.get("post_reactions_by_type_total"))),
        comments: p.comments?.summary?.total_count,
        shares: p.shares?.count ?? 0,
      }),
    });
  }
  return out;
}

// ---------- Comments (npm run comments) ----------

export type PublicationComment = {
  id: string;
  parent: string | null; // id of the comment this one answers, null for a top-level comment
  author: string | null; // null when Meta does not give it (see notes)
  fromPage?: boolean; // written by the Page / Instagram account itself (undefined when Meta does not say)
  time: string; // ISO date-time
  likes?: number;
  text: string;
};

// Follows paging.next to the end (comments have no date cut-off, unlike list()).
async function allPages<T>(env: MetaEnv, path: string, params: Record<string, string>) {
  const out: T[] = [];
  let next: string | undefined = path;
  let p = params;
  while (next) {
    const page: { data: T[]; paging?: { next?: string } } = await get(env, next, p);
    p = {};
    out.push(...page.data);
    next = page.paging?.next;
  }
  return out;
}

type FbComment = { id: string; message?: string; created_time: string; from?: { id?: string; name?: string }; parent?: { id: string }; like_count?: number };
type IgComment = { id: string; text?: string; username?: string; user?: { id: string }; timestamp: string; like_count?: number; replies?: { data: IgComment[] } };

// All comments and replies of one publication, oldest first, as a flat list with parent ids.
// Checked against the live API on 2026-11-09: the text comes back with pages_read_engagement, but
// Facebook leaves out the author's name unless the token also has pages_read_user_content, and
// Instagram leaves out username for other people's comments. Missing authors stay null.
export async function publicationComments(baseEnv: MetaEnv, platform: Platform, id: string) {
  const notes: string[] = [];
  let comments: PublicationComment[] = [];
  if (platform === "facebook") {
    const env = baseEnv.pageId ? await withPageToken(baseEnv) : baseEnv;
    const base = { filter: "stream", order: "chronological", limit: "100" };
    // Without pages_read_user_content Meta refuses from{name}; from{id} may still come, which is
    // enough to tell the Page's own replies apart.
    let rows: FbComment[] = [];
    let authors = true;
    for (const from of ["from{id,name},", "from{id},", ""]) {
      try {
        rows = await allPages<FbComment>(env, `${id}/comments`, { ...base, fields: `id,message,created_time,${from}parent{id},like_count` });
        authors = from.includes("name");
        break;
      } catch (e) {
        if (!from) throw e;
      }
    }
    if (!authors) notes.push("autores do Facebook recusados pela API");
    comments = rows.map((c) => ({
      id: c.id,
      parent: c.parent?.id ?? null,
      author: c.from?.name ?? null,
      fromPage: c.from?.id ? c.from.id === env.pageId : undefined,
      time: c.created_time,
      likes: c.like_count,
      text: c.message ?? "",
    }));
  } else {
    const own = baseEnv.igUserId ? await igUsername(baseEnv) : undefined;
    const rows = await allPages<IgComment>(baseEnv, `${id}/comments`, { limit: "100", fields: "id,text,username,user,timestamp,like_count,replies{id,text,username,user,timestamp,like_count}" });
    // Checked on 2026-11-10: Instagram gives `user` only on the account's own comments (and no username
    // on them), so `user` is how the Page's replies are told apart; the username check stays as a fallback.
    const mine = (c: IgComment) => c.user?.id === baseEnv.igUserId || (own && c.username ? c.username === own : false);
    for (const c of rows) {
      comments.push({ id: c.id, parent: null, author: c.username ?? null, fromPage: mine(c), time: c.timestamp, likes: c.like_count, text: c.text ?? "" });
      for (const r of c.replies?.data ?? [])
        comments.push({ id: r.id, parent: c.id, author: r.username ?? null, fromPage: mine(r), time: r.timestamp, likes: r.like_count, text: r.text ?? "" });
    }
    comments.sort((a, b) => a.time.localeCompare(b.time));
  }
  if (comments.length && comments.every((c) => c.author === null)) {
    notes.push(
      platform === "facebook"
        ? "sem nomes dos autores: o token precisa de pages_read_user_content (README, \"Comentários\")"
        : "sem nomes dos autores: o Instagram não os deu",
    );
  }
  return { comments, notes };
}

let ownIgUsername: Promise<string | undefined> | undefined;
function igUsername(env: MetaEnv) {
  ownIgUsername ??= get<{ username?: string }>(env, env.igUserId!, { fields: "username" })
    .then((r) => r.username)
    .catch(() => undefined);
  return ownIgUsername;
}

// Publishes one reply under a comment, as the Page (Facebook) or the account (Instagram). Only
// npm run comments:reply calls this, and only for a reply Elton approved.
// Facebook: POST /{comment}/comments (pages_manage_engagement). Instagram: POST /{comment}/replies
// (instagram_manage_comments), and only under a top-level comment, so `commentId` is always the
// top of the thread.
export async function replyToComment(baseEnv: MetaEnv, platform: Platform, commentId: string, message: string) {
  if (!message.trim()) throw new Error("resposta vazia");
  if (platform === "facebook") {
    const env = baseEnv.pageId ? await withPageToken(baseEnv) : baseEnv;
    return send<{ id: string }>(env, `${commentId}/comments`, { message });
  }
  return send<{ id: string }>(baseEnv, `${commentId}/replies`, { message });
}
