import { FLAGS, findComment, loadComments, nowIso, saveComments } from "./lib/comments-store.ts";

// Writes a draft reply (or marks a comment as ignored) in content/comments/<slug>.json. Never publishes.
//   npm run comments:draft -- <slug> <comment-id> --text="…" [--flags=correção,ideia] [--note="…"]
//   npm run comments:draft -- <slug> <comment-id> --ignore --note="porquê"
// Used by /comments (drafts by Claude). Publishing is only npm run comments:reply, after Elton approves.

const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const [slug, id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}
if (!slug || !id) fail("uso: npm run comments:draft -- <slug> <comment-id> --text=\"…\" | --ignore --note=\"…\"");

const data = loadComments(slug);
const c = findComment(data, id);
if (c.status === "publicado") fail("este comentário já tem resposta publicada");
if (c.status === "pagina") fail("este comentário é da própria página");

const text = flag("text")?.trim();
const note = flag("note")?.trim();
const flags = flag("flags")?.split(",").map((f) => f.trim()).filter(Boolean);
for (const f of flags ?? []) if (!(FLAGS as readonly string[]).includes(f)) fail(`--flags: "${f}" não é ${FLAGS.join(", ")}`);

if (process.argv.includes("--ignore")) {
  if (!note) fail("--ignore precisa de --note com o motivo");
  c.status = "ignorado";
} else {
  if (!text) fail("falta --text com a resposta");
  if (text.length > 2000) fail(`resposta com ${text.length} caracteres: no máximo 2000 (mais curta é melhor)`);
  if (/\b(TODO|TBD|FIXME|XXX)\b|[Ll]orem ipsum|\?\?\?/.test(text)) fail("a resposta tem texto de exemplo");
  c.reply = { text, by: "claude", draftedAt: nowIso() };
  c.status = "rascunho";
}
if (note !== undefined) c.note = note;
if (flags) c.flags = flags;
saveComments(data);
console.log(`✓ ${slug} ${id}: ${c.status}${c.flags?.length ? ` (${c.flags.join(", ")})` : ""}`);
