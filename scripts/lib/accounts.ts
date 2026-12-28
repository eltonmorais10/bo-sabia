import fs from "node:fs";
import path from "node:path";
import { get, metaEnv, withPageToken, type MetaEnv } from "./meta.ts";
import { POSTS_DIR, ROOT } from "./post.ts";
import { accessToken } from "./youtube.ts";

// Size and growth of the pages themselves (since 2026-12-02): followers of the Facebook Page, the
// Instagram account and the YouTube channel, one snapshot per day, plus the statistics of each
// YouTube Short (Meta numbers per post stay in post.json → metrics[]). Written by npm run
// accounts:sync, which metrics:sync also runs after saving; read by the Gestor ("Páginas").
// The first run also fills the last ~30 days from Meta's daily account insights:
// - Facebook page_follows is the follower count of each day (source "historico");
// - Instagram follower_count is only the NEW followers of each day, so the past counts are
//   today's count minus the later gains (source "derivado": approximate, it ignores unfollows).

export const ACCOUNTS_FILE = path.join(ROOT, "content/metrics/accounts.json");

export type AccountPlatform = "facebook" | "instagram" | "youtube";
export type AccountSnapshot = {
  date: string; // YYYY-MM-DD
  platform: AccountPlatform;
  followers: number; // Facebook followers, Instagram followers, YouTube subscribers
  posts?: number; // Instagram media count, YouTube video count
  views?: number; // YouTube channel views (lifetime)
  source: "api" | "historico" | "derivado";
};
export type VideoSnapshot = { date: string; id: string; slug: string; views: number; likes?: number; comments?: number };
export type AccountsFile = { snapshots: AccountSnapshot[]; videos: VideoSnapshot[] };

export function loadAccounts(): AccountsFile {
  if (!fs.existsSync(ACCOUNTS_FILE)) return { snapshots: [], videos: [] };
  const raw = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  return { snapshots: raw.snapshots ?? [], videos: raw.videos ?? [] };
}

const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : undefined);
const day = (iso: string) => iso.slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const unix = (d: string) => String(Math.floor(Date.parse(`${d}T00:00:00Z`) / 1000));

type Series = { values?: { value: unknown; end_time?: string }[] };

// ---------- Facebook Page ----------
async function facebook(baseEnv: MetaEnv, today: string, notes: string[]) {
  if (!baseEnv.pageId) return [];
  const env = await withPageToken(baseEnv);
  const page = await get<{ followers_count?: number; fan_count?: number }>(env, baseEnv.pageId, { fields: "followers_count,fan_count" });
  const followers = int(page.followers_count) ?? int(page.fan_count);
  if (followers === undefined) throw new Error("a Graph API não deu followers_count da página");
  const out: AccountSnapshot[] = [{ date: today, platform: "facebook", followers, source: "api" }];
  try {
    const r = await get<{ data: (Series & { name: string })[] }>(env, `${baseEnv.pageId}/insights`, {
      metric: "page_follows",
      period: "day",
      since: unix(addDays(today, -30)),
      until: unix(today),
    });
    for (const v of r.data.find((x) => x.name === "page_follows")?.values ?? []) {
      const n = int(v.value);
      // end_time is the end of the day (midnight after it), so the value belongs to the day before.
      if (n !== undefined && v.end_time) out.push({ date: addDays(day(v.end_time), -1), platform: "facebook", followers: n, source: "historico" });
    }
  } catch (e) {
    notes.push(`facebook: sem histórico diário (${(e as Error).message.replace(/^Graph API [^:]+: /, "").slice(0, 90)})`);
  }
  return out;
}

// ---------- Instagram ----------
async function instagram(env: MetaEnv, today: string, notes: string[]) {
  if (!env.igUserId) return [];
  const me = await get<{ followers_count?: number; media_count?: number }>(env, env.igUserId, { fields: "followers_count,media_count" });
  const followers = int(me.followers_count);
  if (followers === undefined) throw new Error("a Graph API não deu followers_count da conta");
  const out: AccountSnapshot[] = [{ date: today, platform: "instagram", followers, posts: int(me.media_count), source: "api" }];
  try {
    const r = await get<{ data: (Series & { name: string })[] }>(env, `${env.igUserId}/insights`, {
      metric: "follower_count",
      period: "day",
      since: unix(addDays(today, -29)),
      until: unix(today),
    });
    const gain = new Map<string, number>();
    for (const v of r.data.find((x) => x.name === "follower_count")?.values ?? []) {
      if (v.end_time) gain.set(addDays(day(v.end_time), -1), int(v.value) ?? 0);
    }
    const days = [...gain.keys()].filter((d) => d < today).sort();
    // Walking back from today: the count at the end of a day = the next day's count minus the next day's gains.
    let count = followers;
    for (let d = addDays(today, -1); days.length && d >= days[0]!; d = addDays(d, -1)) {
      const nextDay = addDays(d, 1);
      if (nextDay < today) count -= gain.get(nextDay) ?? 0;
      out.push({ date: d, platform: "instagram", followers: Math.max(0, count), source: "derivado" });
    }
  } catch (e) {
    notes.push(`instagram: sem histórico diário (${(e as Error).message.replace(/^Graph API [^:]+: /, "").slice(0, 90)})`);
  }
  return out;
}

// ---------- YouTube ----------
function youtubeShorts() {
  const out: { id: string; slug: string }[] = [];
  for (const slug of fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR) : []) {
    const f = path.join(POSTS_DIR, slug, "post.json");
    if (!fs.existsSync(f)) continue;
    const raw = JSON.parse(fs.readFileSync(f, "utf8"));
    for (const p of raw.published ?? []) if (p.platform === "youtube" && p.id) out.push({ id: p.id, slug });
  }
  return out;
}

async function youtube(today: string) {
  const token = await accessToken();
  const yt = async <T>(p: string, params: Record<string, string>) => {
    const url = new URL(`https://www.googleapis.com/youtube/v3/${p}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
    if (!res.ok || body.error) throw new Error(`YouTube ${p}: ${body.error?.message ?? `HTTP ${res.status}`}`);
    return body;
  };
  type Stats = { statistics?: Record<string, string> };
  const ch = await yt<{ items?: Stats[] }>("channels", { part: "statistics", mine: "true" });
  const s = ch.items?.[0]?.statistics;
  if (!s) throw new Error("o YouTube não devolveu o canal (mine=true)");
  const snapshot: AccountSnapshot = { date: today, platform: "youtube", followers: int(s.subscriberCount) ?? 0, posts: int(s.videoCount), views: int(s.viewCount), source: "api" };

  const shorts = youtubeShorts();
  const videos: VideoSnapshot[] = [];
  for (let i = 0; i < shorts.length; i += 50) {
    const batch = shorts.slice(i, i + 50);
    const r = await yt<{ items?: (Stats & { id: string })[] }>("videos", { part: "statistics", id: batch.map((b) => b.id).join(",") });
    for (const it of r.items ?? []) {
      const st = it.statistics ?? {};
      videos.push({ date: today, id: it.id, slug: batch.find((b) => b.id === it.id)!.slug, views: int(st.viewCount) ?? 0, likes: int(st.likeCount), comments: int(st.commentCount) });
    }
  }
  return { snapshot, videos };
}

// Collects everything it can; one network failing does not stop the others.
export async function collectAccounts(today: string) {
  const snapshots: AccountSnapshot[] = [];
  let videos: VideoSnapshot[] = [];
  const notes: string[] = [];
  const errors: string[] = [];
  let env: MetaEnv | undefined;
  try {
    env = metaEnv();
  } catch (e) {
    errors.push(`meta: ${(e as Error).message}`);
  }
  if (env) {
    for (const [name, run] of [
      ["facebook", facebook],
      ["instagram", instagram],
    ] as const) {
      try {
        snapshots.push(...(await run(env, today, notes)));
      } catch (e) {
        errors.push(`${name}: ${(e as Error).message}`);
      }
    }
  }
  try {
    const y = await youtube(today);
    snapshots.push(y.snapshot);
    videos = y.videos;
  } catch (e) {
    errors.push(`youtube: ${(e as Error).message}`);
  }
  return { snapshots, videos, notes, errors };
}

// Merges a collection into the file: an "api" snapshot of a day replaces anything of that day; a
// history value only fills a day that has no snapshot yet. Videos: same day + id replaces.
export function saveAccounts(c: { snapshots: AccountSnapshot[]; videos: VideoSnapshot[] }) {
  const file = loadAccounts();
  const key = (s: AccountSnapshot) => `${s.platform}|${s.date}`;
  const byKey = new Map(file.snapshots.map((s) => [key(s), s]));
  for (const s of c.snapshots) {
    const old = byKey.get(key(s));
    if (s.source === "api" || !old) byKey.set(key(s), s);
  }
  const vkey = (v: VideoSnapshot) => `${v.id}|${v.date}`;
  const vids = new Map(file.videos.map((v) => [vkey(v), v]));
  for (const v of c.videos) vids.set(vkey(v), v);
  const out: AccountsFile = {
    snapshots: [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.platform.localeCompare(b.platform)),
    videos: [...vids.values()].sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug)),
  };
  fs.mkdirSync(path.dirname(ACCOUNTS_FILE), { recursive: true });
  fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(out, null, 2) + "\n");
  return out;
}
