import fs from "node:fs";
import path from "node:path";
import type { Platform, PublicationComment } from "./meta.ts";
import { ROOT } from "./post.ts";

// Comment queue per post: content/comments/<slug>.json (outside git: it has followers' names).
// Written by npm run comments:sync (new comments), comments:draft (Claude's or Elton's draft reply)
// and comments:reply (the published reply). A sync never deletes a draft or a status.
//
// Status of each comment:
//   novo       → nobody answered yet, no draft
//   rascunho   → there is a draft reply, waiting for Elton
//   publicado  → the reply went out through comments:reply (approved by Elton)
//   respondido → the Page/account already answered in the thread (outside this tool)
//   ignorado   → no reply needed (Elton or Claude decided; Claude says why)
//   pagina     → written by the Page/account itself (never answered)

export const COMMENTS_DIR = path.join(ROOT, "content/comments");
export const STATUSES = ["novo", "rascunho", "publicado", "respondido", "ignorado", "pagina"] as const;
export type Status = (typeof STATUSES)[number];
// What a comment can be flagged with when it brings something for the project (never applied by itself).
export const FLAGS = ["correção", "ideia", "testemunho", "insulto", "pergunta"] as const;

export type Reply = {
  text: string;
  by: "claude" | "elton";
  draftedAt: string;
  approvedAt?: string;
  publishedAt?: string;
  publishedId?: string;
  error?: string; // last failed publish attempt
};

export type StoredComment = PublicationComment & {
  platform: Platform;
  publication: string; // media / post id the comment is on
  status: Status;
  reply?: Reply;
  flags?: string[];
  note?: string; // Claude's note to Elton (why ignored, what the correction is, which source to check)
  gone?: boolean; // no longer returned by Meta (deleted or hidden)
};

export type CommentFile = {
  slug: string;
  syncedAt?: string;
  publications: { platform: Platform; kind: string; id: string; permalink?: string }[];
  comments: StoredComment[];
};

const file = (slug: string) => {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`slug inválido: ${slug}`);
  return path.join(COMMENTS_DIR, `${slug}.json`);
};

export function loadComments(slug: string): CommentFile {
  const f = file(slug);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : { slug, publications: [], comments: [] };
}

export function saveComments(data: CommentFile) {
  fs.mkdirSync(COMMENTS_DIR, { recursive: true });
  const f = file(data.slug);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(`${f}.tmp`, f);
}

export function commentSlugs() {
  return fs.existsSync(COMMENTS_DIR)
    ? fs.readdirSync(COMMENTS_DIR).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort()
    : [];
}

export function findComment(data: CommentFile, id: string) {
  const c = data.comments.find((x) => x.id === id);
  if (!c) throw new Error(`comentário ${id} não está em content/comments/${data.slug}.json (corre npm run comments:sync)`);
  return c;
}

// Where a reply goes: Instagram only takes replies under top-level comments and Facebook keeps two
// levels, so a reply to a reply goes under the top of the thread.
export const replyTarget = (c: StoredComment) => c.parent ?? c.id;

// Has the Page/account written in this thread after this comment?
function answeredInThread(c: StoredComment, all: StoredComment[]) {
  const top = replyTarget(c);
  return all.some((x) => x.fromPage && x.id !== c.id && (x.parent ?? x.id) === top && x.time > c.time);
}

// Merges a fresh pull into the stored list: new comments come in as "novo", texts and likes update,
// drafts, flags and statuses stay. Comments Meta no longer returns are kept with gone: true.
export function mergeComments(data: CommentFile, platform: Platform, publication: string, fresh: PublicationComment[]) {
  const seen = new Set<string>();
  let added = 0;
  for (const f of fresh) {
    seen.add(f.id);
    const old = data.comments.find((c) => c.id === f.id);
    if (old) {
      Object.assign(old, { text: f.text, likes: f.likes, author: f.author ?? old.author, fromPage: f.fromPage ?? old.fromPage, gone: undefined });
      if (f.fromPage && old.status === "novo") old.status = "pagina";
    } else {
      data.comments.push({ ...f, platform, publication, status: f.fromPage ? "pagina" : "novo" });
      added++;
    }
  }
  for (const c of data.comments) {
    if (c.platform === platform && c.publication === publication && !seen.has(c.id)) c.gone = true;
    if (c.fromPage && c.status === "novo") c.status = "pagina";
  }
  // Answered outside this tool (in the app or the Business Suite): no draft needed.
  for (const c of data.comments) {
    if (c.status === "novo" && answeredInThread(c, data.comments)) c.status = "respondido";
  }
  data.comments.sort((a, b) => a.time.localeCompare(b.time));
  return added;
}

export const nowIso = () => new Date().toISOString();
