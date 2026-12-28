import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { metaEnv, publicationComments, type PublicationComment } from "./lib/meta.ts";
import { loadPost, OUT_DIR, ROOT, slugArg } from "./lib/post.ts";

// Pulls the comments (and replies) of a published post from Facebook and Instagram, to read the
// followers' first-hand accounts in one place.
//   npm run comments -- <slug> [--only=facebook|instagram] [--save=<tema>]
// Uses the IDs in post.json → published[] (written by npm run metrics:sync), prints the threads and
// writes out/<slug>.comments.json. With --save=<tema> it also keeps a copy in
// content/sources/<tema>/comentarios-<slug>-<data>.json, to list in that folder's index.yaml as a
// testimony (never as a source for a fact: CLAUDE.md, rule 7). Read-only on Meta: nothing is posted.

const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const only = flag("only");
const save = flag("save");
if (only && only !== "facebook" && only !== "instagram") fail(`--only: "${only}" não é facebook nem instagram`);
if (save !== undefined && !/^[a-z0-9-]+$/.test(save)) fail(`--save: "${save}" tem de ser o nome de uma pasta de content/sources (minúsculas, números e hífenes)`);

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

const slug = slugArg();
const post = loadPost(slug);
// Meta only: YouTube comments are not read here (yet).
const pubs = (post.published ?? []).filter(
  (p): p is typeof p & { platform: "instagram" | "facebook" } => p.platform !== "youtube" && (!only || p.platform === only),
);
if (!pubs.length) fail(`${slug} não tem publicações em published[]${only ? ` no ${only}` : ""}: corre primeiro npm run metrics:sync`);

const env = metaEnv();
const localDate = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const result: Record<string, unknown> = { slug, pulledAt: new Date().toISOString(), publications: [] as unknown[] };
let total = 0;

for (const pub of pubs) {
  let comments: PublicationComment[] = [];
  let notes: string[] = [];
  try {
    ({ comments, notes } = await publicationComments(env, pub.platform, pub.id));
  } catch (e) {
    notes = [`erro: ${(e as Error).message}`];
  }
  (result.publications as unknown[]).push({ platform: pub.platform, kind: pub.kind, id: pub.id, permalink: pub.permalink, notes, comments });
  total += comments.length;

  console.log(`\n===== ${pub.platform} · ${pub.kind} · ${comments.length} comentário(s)${pub.permalink ? ` · ${pub.permalink}` : ""}`);
  for (const n of notes) console.log(`! ${n}`);
  // Replies right under the comment they answer.
  const top = comments.filter((c) => !c.parent || !comments.some((p) => p.id === c.parent));
  for (const c of top) {
    line(c, "");
    for (const r of comments.filter((x) => x.parent === c.id)) line(r, "   ↳ ");
  }
}

function line(c: PublicationComment, prefix: string) {
  const who = c.author ?? "?";
  const likes = c.likes ? ` (${c.likes} ♥)` : "";
  console.log(`${prefix}[${c.time.slice(0, 16).replace("T", " ")}] ${who}${likes}: ${c.text.replace(/\s*\n\s*/g, " / ")}`);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const outFile = path.join(OUT_DIR, `${slug}.comments.json`);
fs.writeFileSync(outFile, JSON.stringify(result, null, 2) + "\n");
console.log(`\n✓ ${total} comentário(s) em ${path.relative(ROOT, outFile)}`);

if (save) {
  const dir = path.join(ROOT, "content/sources", save);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `comentarios-${slug}-${localDate()}.json`);
  fs.copyFileSync(outFile, file);
  console.log(`✓ cópia em ${path.relative(ROOT, file)}: junta-a ao index.yaml da pasta como testemunho (type: testemunho)`);
}
