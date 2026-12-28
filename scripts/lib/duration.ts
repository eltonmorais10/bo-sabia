import fs from "node:fs";
import path from "node:path";
import { tailSeconds } from "../../video/src/timing.ts";
import { assetsDir, narrationText, POSTS_DIR, stripAudioTags } from "./post.ts";
import { FORMATS, PostSchema, type Alignment, type Format, type Post } from "./schema.ts";

// Estimates how long the reel will be before paying for the audio, from the speaking rate
// measured on our own narrations (words per second of cut audio, i.e. pauses already ≤ maxPause).

const FALLBACK_RATE = 2.15; // measured on the first three posts (Oct 2026)

export const formatOf = (post: Post): Format => (post.format === "short" || post.format === "long" ? post.format : "story");

export function wordCount(post: Post) {
  return stripAudioTags(narrationText(post)).split(/\s+/).filter(Boolean).length;
}

// Median words/second over every post whose audio had its pauses cut.
export function measuredRate(): { rate: number; samples: number } {
  const rates: number[] = [];
  for (const slug of fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR) : []) {
    const postFile = path.join(POSTS_DIR, slug, "post.json");
    const alignFile = path.join(POSTS_DIR, slug, "assets", "alignment.json");
    if (!fs.existsSync(postFile) || !fs.existsSync(alignFile)) continue;
    const parsed = PostSchema.safeParse(JSON.parse(fs.readFileSync(postFile, "utf8")));
    if (!parsed.success || !parsed.data.narration?.maxPause) continue;
    const a = JSON.parse(fs.readFileSync(alignFile, "utf8")) as Alignment;
    if (a.duration > 0 && a.words.length) rates.push(a.words.length / a.duration);
  }
  if (!rates.length) return { rate: FALLBACK_RATE, samples: 0 };
  rates.sort((a, b) => a - b);
  return { rate: rates[Math.floor(rates.length / 2)]!, samples: rates.length };
}

export function estimateSeconds(post: Post) {
  const { rate } = measuredRate();
  const tempo = post.narration?.tempo ?? 1;
  return wordCount(post) / rate / tempo + tailSeconds(post);
}

// Real length of the video from the narration already generated, or null.
export function actualSeconds(post: Post): number | null {
  const file = path.join(assetsDir(post.slug), "alignment.json");
  if (!fs.existsSync(file)) return null;
  const a = JSON.parse(fs.readFileSync(file, "utf8")) as Alignment;
  return a.duration / (post.narration?.tempo ?? 1) + tailSeconds(post);
}

// How many words to cut (positive) or add (negative) to fit the format, given an estimate.
export function wordsOff(post: Post, seconds: number) {
  const { min, max } = FORMATS[formatOf(post)];
  const perSecond = measuredRate().rate * (post.narration?.tempo ?? 1);
  if (seconds > max) return Math.ceil((seconds - max) * perSecond);
  if (seconds < min) return -Math.ceil((min - seconds) * perSecond);
  return 0;
}
