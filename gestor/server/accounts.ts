import fs from "node:fs";
import path from "node:path";
import { loadAccounts, type AccountPlatform } from "../../scripts/lib/accounts.ts";
import { POSTS_DIR } from "../../scripts/lib/post.ts";

// "Páginas": size and growth of the Facebook Page, Instagram account and YouTube channel.
// Followers come from content/metrics/accounts.json (npm run accounts:sync); likes, comments, shares,
// saves and views are the sums of what each post gained in the period, from post.json → metrics[]
// (Meta) and accounts.json → videos (YouTube Shorts). Every post collection is cumulative, so what a
// post gained in a period = its latest value − its value on the day the period started.

const PLATFORMS: AccountPlatform[] = ["facebook", "instagram", "youtube"];
const FIELDS = ["views", "likes", "comments", "shares", "saves", "followersGained"] as const;
type Field = (typeof FIELDS)[number];
type Totals = Record<Field, number>;
type Series = { slug: string; title: string; platform: AccountPlatform; points: { date: string; v: Partial<Totals> }[] };

const zero = (): Totals => ({ views: 0, likes: 0, comments: 0, shares: 0, saves: 0, followersGained: 0 });
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

function postSeries(): { series: Series[]; published: { slug: string; platform: AccountPlatform; date: string }[] } {
  const series: Series[] = [];
  const published: { slug: string; platform: AccountPlatform; date: string }[] = [];
  const titles = new Map<string, string>();
  for (const slug of fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR) : []) {
    const f = path.join(POSTS_DIR, slug, "post.json");
    if (!fs.existsSync(f)) continue;
    let raw: any;
    try {
      raw = JSON.parse(fs.readFileSync(f, "utf8"));
    } catch {
      continue;
    }
    titles.set(slug, raw.title ?? slug);
    for (const p of raw.published ?? []) published.push({ slug, platform: p.platform, date: String(p.publishedAt).slice(0, 10) });
    // One series per publication (a post can go out as a reel and as a carousel on the same network).
    const by = new Map<string, Series>();
    for (const m of raw.metrics ?? []) {
      const key = `${m.platform}|${m.mediaId ?? m.kind ?? ""}`;
      const s: Series = by.get(key) ?? { slug, title: raw.title ?? slug, platform: m.platform, points: [] };
      s.points.push({ date: m.collectedAt, v: m });
      by.set(key, s);
    }
    series.push(...by.values());
  }
  for (const v of loadAccounts().videos) {
    let s = series.find((x) => x.platform === "youtube" && x.slug === v.slug && (x as any).id === v.id);
    if (!s) {
      s = Object.assign({ slug: v.slug, title: titles.get(v.slug) ?? v.slug, platform: "youtube" as const, points: [] }, { id: v.id });
      series.push(s);
    }
    s.points.push({ date: v.date, v: { views: v.views, likes: v.likes, comments: v.comments } });
  }
  for (const s of series) s.points.sort((a, b) => a.date.localeCompare(b.date));
  return { series, published };
}

// Value of a field on a day: the last collection on or before it (0 before the first collection).
const at = (s: Series, f: Field, day: string) => {
  let v = 0;
  for (const p of s.points) {
    if (p.date > day) break;
    if (p.v[f] !== undefined) v = p.v[f]!;
  }
  return v;
};

export function accountsOverview() {
  const file = loadAccounts();
  const { series, published } = postSeries();
  const today = [...file.snapshots.map((s) => s.date), ...series.flatMap((s) => s.points.map((p) => p.date))].sort().at(-1) ?? new Date().toISOString().slice(0, 10);
  const firstCollection = series.flatMap((s) => s.points.map((p) => p.date)).sort()[0] ?? today;

  const followersOn = (p: AccountPlatform, day: string) => [...file.snapshots].reverse().find((s) => s.platform === p && s.date <= day);
  const latest = (p: AccountPlatform) => [...file.snapshots].reverse().find((s) => s.platform === p && s.source === "api");

  const period = (days: number | null) => {
    const start = days === null ? null : addDays(today, -days);
    const gained = (from: string | null, to: string) => {
      const out = Object.fromEntries(PLATFORMS.map((p) => [p, zero()])) as Record<AccountPlatform, Totals>;
      const perPost = new Map<string, { slug: string; title: string } & Totals>();
      for (const s of series) {
        const row = perPost.get(s.slug) ?? { slug: s.slug, title: s.title, ...zero() };
        // A post already out before the period but first collected inside it: what it had before is
        // unknown, so its first collection is the baseline (undercounts a little, never inflates).
        const pub = published.filter((x) => x.slug === s.slug && x.platform === s.platform).map((x) => x.date).sort()[0] ?? s.points[0]?.date ?? "";
        const first = s.points[0]?.date ?? "";
        const base = from && pub < from && first > from ? first : from;
        for (const f of FIELDS) {
          const d = Math.max(0, at(s, f, to) - (base ? at(s, f, base) : 0));
          out[s.platform][f] += d;
          row[f] += d;
        }
        perPost.set(s.slug, row);
      }
      return { out, perPost };
    };
    const now = gained(start, today);
    // The previous period is shown only when there are collections from before it started.
    const prev = start && days && firstCollection <= addDays(start, -days) ? gained(addDays(start, -days), start).out : null;
    const platforms = PLATFORMS.map((p) => {
      const cur = latest(p);
      const before = start ? followersOn(p, start) : file.snapshots.find((s) => s.platform === p);
      return {
        platform: p,
        followers: cur?.followers ?? null,
        followersDelta: cur && before ? cur.followers - before.followers : null,
        followersSince: before?.date ?? null,
        posts: published.filter((x) => x.platform === p && (!start || x.date > start)).length,
        totals: now.out[p],
        prevViews: prev ? prev[p].views : null,
        channelViews: p === "youtube" ? cur?.views ?? null : undefined,
      };
    });
    const top = [...now.perPost.values()].filter((r) => r.views > 0).sort((a, b) => b.views - a.views).slice(0, 8);
    return { days, start, platforms, top };
  };

  return {
    today,
    collectedAt: Object.fromEntries(PLATFORMS.map((p) => [p, latest(p)?.date ?? null])),
    history: file.snapshots.map(({ date, platform, followers, source }) => ({ date, platform, followers, source })),
    periods: { "7": period(7), "28": period(28), all: period(null) },
  };
}
