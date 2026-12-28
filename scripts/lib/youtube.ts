import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./post.ts";
import type { Post } from "./schema.ts";
import { creditName } from "./credit.ts";

// YouTube Shorts (since 2026-11-17): title, description and tags built from post.json, and the
// OAuth/upload helpers used by youtube-auth.ts and youtube-upload.ts. Keys live in .env:
// YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET (OAuth client "Desktop app") and YOUTUBE_REFRESH_TOKEN
// (written by npm run youtube:auth). Never printed.

export const YT_TITLE_MAX = 100;
export const YT_DESCRIPTION_MAX = 5000;
export const YT_TAGS_MAX = 500; // characters, all tags together
export const YT_CATEGORY_EDUCATION = "27";
export const YT_SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"];

// YouTube rejects < and > in titles and descriptions.
const clean = (s: string) => s.replace(/[<>]/g, "").trim();

export type YoutubeMeta = { title: string; description: string; tags: string[] };

// Portuguese first (YouTube is found by search, and pt reaches the most people), then Kriolu and
// English, each closed by the framing sentence; the question, sources with links, image credits and
// hashtags (the first three show above the title).
export function buildYoutube(post: Post): YoutubeMeta {
  const brand = " | Bô Sabia? CV";
  const base = clean(post.youtube?.title ?? post.title);
  const title = base.length + brand.length <= YT_TITLE_MAX ? base + brand : base.slice(0, YT_TITLE_MAX).trim();

  const f = post.framing;
  const { kea, pt, en } = post.descriptions;
  // The Instagram texts carry their own flag emojis; here each language gets one flag header.
  const strip = (s: string) => s.replace(/\p{Regional_Indicator}{2}/gu, "").replace(/[ \t]+\n/g, "\n").replace(/\n{2,}/g, "\n").trim();
  const cited = new Set(post.facts.flatMap((x) => x.sources));
  const sources = [...new Map(post.sources.filter((s) => cited.has(s.id)).map((s) => [s.id, s])).values()].map((s) => {
    const name = s.cite ?? `${[s.author, s.title].filter(Boolean).join(", ")}${s.year ? ` (${s.year})` : ""}`;
    return s.url ? `• ${name}: ${s.url}` : `• ${name}`;
  });
  const credits = [
    ...new Set(
      post.images.map((img) => {
        const c = img.credit;
        if (!c) return `• ${img.depicts}: crédito em falta`;
        const license = /public domain/i.test(c.license) ? "domínio público" : c.license;
        const modern = img.kind === "modern" && !/atual/.test(img.date) ? ", foto atual" : "";
        if (c.permission) return `• ${creditName(img)} (com autorização): ${c.sourceUrl}`;
        return `• ${creditName(img)} (${img.date}${modern}, ${license}${c.site ? `, ${c.site}` : ""}): ${c.sourceUrl}`;
      }),
    ),
  ];
  const hashtags = ["Shorts", ...post.hashtags].map((h) => (h.startsWith("#") ? h : `#${h}`));

  const blocks = [
    [strip(pt.text), f?.pt].filter(Boolean).join("\n"),
    `💬 ${post.question.pt.trim()}`,
    `🇨🇻\n${[strip(kea.text), f?.kea].filter(Boolean).join("\n")}`,
    `🇬🇧\n${[strip(en.text), f?.en].filter(Boolean).join("\n")}`,
    sources.length ? `📚 Fontes / Sources:\n${sources.join("\n")}` : "",
    credits.length
      ? `📷 Imagens / Images${post.images.every((i) => !i.credit?.site && !i.credit?.permission) ? " (Wikimedia Commons)" : ""}:\n${credits.join("\n")}`
      : "",
    "Narração com voz sintética (ElevenLabs). Todos os factos têm pelo menos duas fontes.",
    hashtags.join(" "),
  ].filter(Boolean);
  let description = clean(blocks.join("\n\n"));
  if (description.length > YT_DESCRIPTION_MAX) description = description.slice(0, YT_DESCRIPTION_MAX - 1) + "…";

  const tags: string[] = [];
  for (const t of ["Cabo Verde", "Cape Verde", "história de Cabo Verde", ...post.hashtags.map((h) => h.replace(/^#/, ""))]) {
    if (tags.includes(t)) continue;
    if ([...tags, t].join(",").length > YT_TAGS_MAX) break;
    tags.push(t);
  }
  return { title, description, tags };
}

// --- OAuth (installed app, loopback redirect) ---

export function youtubeEnv() {
  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Faltam YOUTUBE_CLIENT_ID e YOUTUBE_CLIENT_SECRET no .env (README, \"YouTube\").");
  }
  return { clientId, clientSecret, refreshToken: process.env.YOUTUBE_REFRESH_TOKEN };
}

export async function accessToken(): Promise<string> {
  const { clientId, clientSecret, refreshToken } = youtubeEnv();
  if (!refreshToken) throw new Error("Falta YOUTUBE_REFRESH_TOKEN no .env: corre npm run youtube:auth.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  });
  const data = (await res.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!res.ok || !data.access_token) {
    throw new Error(`Google OAuth ${res.status}: ${data.error ?? ""} ${data.error_description ?? ""} (se o token expirou, corre npm run youtube:auth)`);
  }
  return data.access_token;
}

// Sets KEY=value in .env without printing it (adds the line or replaces the old one).
export function writeEnv(key: string, value: string) {
  const file = path.join(ROOT, ".env");
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n") : [];
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (i >= 0) lines[i] = `${key}=${value}`;
  else {
    if (lines.length && lines.at(-1) === "") lines.pop();
    lines.push(`${key}=${value}`, "");
  }
  fs.writeFileSync(file, lines.join("\n"));
}
