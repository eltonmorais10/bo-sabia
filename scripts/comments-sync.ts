import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { metaEnv, publicationComments } from "./lib/meta.ts";
import { loadComments, mergeComments, saveComments, type CommentFile } from "./lib/comments-store.ts";
import { loadPost, POSTS_DIR } from "./lib/post.ts";

// Pulls the comments of every published post into content/comments/<slug>.json (the queue the
// /comments command and the Gestor's "Comentários" page work on). Read-only on Meta.
//   npm run comments:sync [-- <slug>] [--only=facebook|instagram] [--days=N] [--dry-run]
// --days=N: only posts published in the last N days. --dry-run: shows what would change, writes nothing.
// New comments come in as "novo"; drafts and statuses already there are never touched.

const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = process.argv.includes("--dry-run");
const only = flag("only");
const days = flag("days") ? Number(flag("days")) : undefined;
const slugFilter = process.argv.slice(2).find((a) => !a.startsWith("--"));

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}
if (only && only !== "facebook" && only !== "instagram") fail(`--only: "${only}" não é facebook nem instagram`);
if (days !== undefined && !(days > 0)) fail("--days tem de ser um número positivo");

const slugs = fs.readdirSync(POSTS_DIR).filter((s) => fs.existsSync(path.join(POSTS_DIR, s, "post.json"))).sort();
if (slugFilter && !slugs.includes(slugFilter)) fail(`não há content/posts/${slugFilter}/post.json`);

const env = metaEnv();
const cutoff = days ? new Date(Date.now() - days * 86400000).toISOString() : "";
let totalNew = 0;
let totalPending = 0;
let errors = 0;

for (const slug of slugFilter ? [slugFilter] : slugs) {
  let pubs;
  try {
    // Meta only: YouTube comments are not read here (yet).
    pubs = (loadPost(slug).published ?? []).filter(
      (p): p is typeof p & { platform: "instagram" | "facebook" } =>
        p.platform !== "youtube" && (!only || p.platform === only) && p.publishedAt >= cutoff,
    );
  } catch {
    continue; // post.json that does not pass the schema: validate deals with it
  }
  if (!pubs.length) continue;
  const data: CommentFile = loadComments(slug);
  let added = 0;
  const notes: string[] = [];
  for (const pub of pubs) {
    try {
      const { comments, notes: n } = await publicationComments(env, pub.platform, pub.id);
      added += mergeComments(data, pub.platform, pub.id, comments);
      notes.push(...n.map((x) => `${pub.platform}: ${x}`));
      if (!data.publications.some((p) => p.id === pub.id)) data.publications.push({ platform: pub.platform, kind: pub.kind, id: pub.id, permalink: pub.permalink });
    } catch (e) {
      errors++;
      notes.push(`${pub.platform}: erro: ${(e as Error).message}`);
    }
  }
  data.syncedAt = new Date().toISOString();
  const pending = data.comments.filter((c) => c.status === "novo" && !c.gone);
  const drafts = data.comments.filter((c) => c.status === "rascunho" && !c.gone);
  totalNew += added;
  totalPending += pending.length;
  if (!data.comments.length && !notes.length) continue;
  console.log(`\n${slug}: ${data.comments.length} comentário(s), ${added} novo(s) desde a última recolha · por responder ${pending.length} · rascunhos ${drafts.length}`);
  for (const n of [...new Set(notes)]) console.log(`  ! ${n}`);
  for (const c of pending) console.log(`  · [${c.platform} ${c.id}${c.parent ? ` ↳ ${c.parent}` : ""}] ${c.text.replace(/\s*\n\s*/g, " / ").slice(0, 220)}`);
  if (!dryRun) saveComments(data);
}

console.log(`\n${dryRun ? "(simulação: nada gravado) " : "✓ "}${totalNew} comentário(s) novo(s) · ${totalPending} por responder${errors ? ` · ${errors} erro(s)` : ""}`);
if (!dryRun) console.log("  em content/comments/<slug>.json (fora do git)");
if (errors) process.exitCode = 1;
