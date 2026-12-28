import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { hasFlag, loadPost, OUT_DIR, ROOT, savePost, slugArg } from "./lib/post.ts";
import { accessToken, buildYoutube, YT_CATEGORY_EDUCATION } from "./lib/youtube.ts";

// Publishes ONE reel as a YouTube Short on the Bô Sabia? CV channel (since 2026-11-17).
//   npm run youtube -- <slug> --dry-run              shows title, description and tags; writes out/<slug>.youtube.txt
//   npm run youtube -- <slug> --approve [--public]   uploads out/<slug>.mp4 (private unless --public)
//   options: --file=out/<slug>.v1.mp4 (another version), --force (already on YouTube)
// --approve is Elton's go-ahead for that one reel. Until the Google API project passes the YouTube
// audit, uploads stay private whatever --public says: Elton makes them public in YouTube Studio.
// Writes the upload into published[] of post.json.

const opt = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

const post = loadPost(slugArg());
const meta = buildYoutube(post);
const file = path.resolve(ROOT, opt("file") ?? path.join(OUT_DIR, `${post.slug}.mp4`));
const privacy = hasFlag("public") ? "public" : "private";

const preview = `${meta.title}\n\n${meta.description}\n\nTags: ${meta.tags.join(", ")}\n`;
fs.writeFileSync(path.join(OUT_DIR, `${post.slug}.youtube.txt`), preview);
console.log(preview);
console.log(`--- título ${meta.title.length}/100 · descrição ${meta.description.length}/5000 · ${path.relative(ROOT, file)} · ${privacy}`);
if (!post.descriptions.kea.reviewed) console.log("! O crioulo da descrição ainda é rascunho.");

const already = (post.published ?? []).find((p) => p.platform === "youtube");
if (already) console.log(`! já está no YouTube: ${already.permalink ?? already.id}`);
if (!hasFlag("approve")) {
  console.log("(dry-run: nada foi enviado; usa --approve para publicar)");
  process.exit(0);
}
if (already && !hasFlag("force")) fail("já está no YouTube (usa --force para enviar outra vez)");
if (!fs.existsSync(file)) fail(`não encontro ${path.relative(ROOT, file)}: corre npm run render -- ${post.slug}`);

const token = await accessToken().catch((e: Error) => fail(e.message));
const size = fs.statSync(file).size;

// Resumable upload: first the metadata, then the video bytes to the session URL.
const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json; charset=UTF-8",
    "X-Upload-Content-Type": "video/mp4",
    "X-Upload-Content-Length": String(size),
  },
  body: JSON.stringify({
    snippet: {
      title: meta.title,
      description: meta.description,
      tags: meta.tags,
      categoryId: YT_CATEGORY_EDUCATION,
      defaultLanguage: "pt",
      defaultAudioLanguage: "pt",
    },
    status: { privacyStatus: privacy, selfDeclaredMadeForKids: false, embeddable: true },
  }),
});
if (!init.ok) fail(`YouTube ${init.status}: ${await init.text()}`);
const session = init.headers.get("location");
if (!session) fail("YouTube não devolveu o endereço de envio");

console.log(`→ a enviar ${(size / 1e6).toFixed(1)} MB…`);
const up = await fetch(session, {
  method: "PUT",
  headers: { "Content-Type": "video/mp4", "Content-Length": String(size) },
  body: fs.readFileSync(file),
});
const video = (await up.json()) as { id?: string; status?: { privacyStatus?: string; uploadStatus?: string }; error?: unknown };
if (!up.ok || !video.id) fail(`YouTube ${up.status}: ${JSON.stringify(video.error ?? video)}`);

post.published = [
  ...(post.published ?? []),
  { platform: "youtube", kind: "reel", id: video.id, permalink: `https://www.youtube.com/shorts/${video.id}`, publishedAt: new Date().toISOString() },
];
savePost(post);
console.log(`✓ https://www.youtube.com/shorts/${video.id} · ${video.status?.privacyStatus ?? privacy} · gravado em published[]`);
if ((video.status?.privacyStatus ?? privacy) !== "public") {
  console.log("  Está privado: torna-o público no YouTube Studio quando quiseres (ou fica privado até à auditoria da API).");
}
