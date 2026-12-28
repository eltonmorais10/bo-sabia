import fs from "node:fs";
import path from "node:path";
import { PostSchema, segmentsOf, type Post } from "./schema.ts";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const POSTS_DIR = path.join(ROOT, "content/posts");
export const OUT_DIR = path.join(ROOT, "out");

export function postDir(slug: string) {
  return path.join(POSTS_DIR, slug);
}

export function assetsDir(slug: string) {
  return path.join(postDir(slug), "assets");
}

export function loadPost(slug: string): Post {
  const file = path.join(postDir(slug), "post.json");
  if (!fs.existsSync(file)) throw new Error(`Não existe ${path.relative(ROOT, file)}`);
  const parsed = PostSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  if (!parsed.success) {
    throw new Error(`post.json inválido (${slug}):\n${parsed.error.message}`);
  }
  return parsed.data;
}

export function savePost(post: Post) {
  const file = path.join(postDir(post.slug), "post.json");
  fs.writeFileSync(file, JSON.stringify(post, null, 2) + "\n");
}

export function slugArg(): string {
  const slug = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!slug) {
    console.error("Uso: npm run <script> -- <slug>");
    process.exit(1);
  }
  return slug;
}

export function hasFlag(name: string) {
  return process.argv.includes(`--${name}`);
}

// ElevenLabs v3 audio tags ([pause], [excited]...) are spoken as direction, not as words.
export function stripAudioTags(text: string) {
  return text.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
}

// Segments are joined with a space: paragraph breaks made the voice pause ~1.2 s between them.
export function narrationText(post: Post) {
  return segmentsOf(post)
    .map((s) => s.text.trim())
    .join(" ");
}
