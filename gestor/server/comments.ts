import fs from "node:fs";
import path from "node:path";
import { commentSlugs, findComment, loadComments, nowIso, saveComments } from "../../scripts/lib/comments-store.ts";
import { postDir } from "../../scripts/lib/post.ts";

// The Gestor's "Comentários" page: reads content/comments/<slug>.json and saves Elton's edits.
// Publishing never happens here: the /publish route runs npm run comments:reply --approve as a job.

const title = (slug: string) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(postDir(slug), "post.json"), "utf8")).title ?? slug;
  } catch {
    return slug;
  }
};

export function commentsOverview() {
  return commentSlugs().map((slug) => {
    const d = loadComments(slug);
    return { slug, title: title(slug), syncedAt: d.syncedAt, publications: d.publications, comments: d.comments };
  });
}

// Elton's text: saved as a draft (by "elton" when it differs from Claude's).
export function saveDraft(slug: string, id: string, text: string) {
  const d = loadComments(slug);
  const c = findComment(d, id);
  if (c.status === "publicado") throw new Error("esta resposta já foi publicada");
  if (c.status === "pagina") throw new Error("este comentário é da própria página");
  const t = text.trim();
  if (!t) throw new Error("a resposta está vazia");
  if (c.reply?.text !== t) c.reply = { text: t, by: "elton", draftedAt: nowIso() };
  c.status = "rascunho";
  saveComments(d);
}

export function setIgnored(slug: string, id: string, ignored: boolean) {
  const d = loadComments(slug);
  const c = findComment(d, id);
  if (c.status === "publicado" || c.status === "pagina") throw new Error("não se pode mudar este comentário");
  c.status = ignored ? "ignorado" : c.reply?.text ? "rascunho" : "novo";
  if (ignored && !c.note) c.note = "ignorado no Gestor";
  saveComments(d);
}
