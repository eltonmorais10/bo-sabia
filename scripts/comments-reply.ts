import "dotenv/config";
import { metaEnv, replyToComment } from "./lib/meta.ts";
import { findComment, loadComments, nowIso, replyTarget, saveComments } from "./lib/comments-store.ts";

// Publishes ONE reply that Elton approved, as the Page (Facebook) or the account (Instagram).
//   npm run comments:reply -- <slug> <comment-id> --dry-run    shows what would be sent, sends nothing
//   npm run comments:reply -- <slug> <comment-id> --approve    publishes the stored draft
// --approve is the approval: only the Gestor's "Aprovar e publicar" button adds it, or a run Elton
// asked for in the chat for that one comment. Without it nothing is sent. Never in bulk.

const [slug, id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dryRun = process.argv.includes("--dry-run");
const approve = process.argv.includes("--approve");
function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}
if (!slug || !id) fail("uso: npm run comments:reply -- <slug> <comment-id> --dry-run | --approve");

const data = loadComments(slug);
const c = findComment(data, id);
if (c.status === "publicado") fail(`já publicada a ${c.reply?.publishedAt?.slice(0, 16)} (id ${c.reply?.publishedId})`);
if (c.status === "pagina") fail("este comentário é da própria página");
if (c.gone) fail("o comentário já não existe na rede (apagado ou escondido)");
const text = c.reply?.text?.trim();
if (!text) fail("não há rascunho de resposta para este comentário");

const target = replyTarget(c);
const endpoint = c.platform === "facebook" ? `POST /${target}/comments` : `POST /${target}/replies`;
console.log(`${c.platform} · ${endpoint}${target !== c.id ? ` (topo do fio de ${c.id})` : ""}`);
console.log(`comentário: ${c.text.replace(/\s*\n\s*/g, " / ").slice(0, 300)}`);
console.log(`resposta:   ${text}`);

if (dryRun) {
  console.log("\n(simulação: nada foi enviado)");
  process.exit(0);
}
if (!approve) fail("sem --approve não se publica nada: aprova no Gestor (\"Aprovar e publicar\") ou no chat");

try {
  const res = await replyToComment(metaEnv(), c.platform, target, text);
  const at = nowIso();
  c.reply = { ...c.reply!, text, approvedAt: at, publishedAt: at, publishedId: res.id, error: undefined };
  c.status = "publicado";
  saveComments(data);
  console.log(`\n✓ publicada (id ${res.id})`);
} catch (e) {
  c.reply = { ...c.reply!, error: (e as Error).message };
  saveComments(data);
  fail((e as Error).message);
}
