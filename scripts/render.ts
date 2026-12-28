import { execFileSync } from "node:child_process";
import path from "node:path";
import { formatOf } from "./lib/duration.ts";
import { loadPost, OUT_DIR, ROOT, slugArg } from "./lib/post.ts";
import { checkPost } from "./lib/rules.ts";
import { FORMATS, isStructured } from "./lib/schema.ts";

// Renders out/<slug>.mp4 and the cover out/<slug>.cover.png, then checks both are 1080x1920
// and that the video fits its format.

const slug = slugArg();
const post = loadPost(slug);
if (post.format === "carousel") {
  console.error("Este post é um carrossel: usa npm run carousel -- " + slug);
  process.exit(1);
}
const errors = checkPost(post).filter((i) => i.level === "error");
if (errors.length) {
  for (const e of errors) console.error(`✗ ${e.msg}`);
  console.error("\nCorrige os erros acima antes de renderizar (npm run validate).");
  process.exit(1);
}

const props = `--props=${JSON.stringify({ slug })}`;
const run = (args: string[]) => execFileSync("npx", ["remotion", ...args], { cwd: ROOT, stdio: "inherit" });
const probe = (file: string) =>
  JSON.parse(
    execFileSync(
      "npx",
      ["remotion", "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file],
      { cwd: ROOT, encoding: "utf8" },
    ),
  ) as { streams: { width: number; height: number }[]; format?: { duration?: string } };

const video = path.join(OUT_DIR, `${slug}.mp4`);
const cover = path.join(OUT_DIR, `${slug}.cover.png`);
// CRF 26: the engravings are grainy and compress badly; Instagram re-encodes anyway.
run(["render", "Reel", video, props, "--crf=26"]);
if (isStructured(post)) run(["still", "Cover", cover, props]);

let failed = false;
for (const file of isStructured(post) ? [video, cover] : [video]) {
  const s = probe(file).streams[0];
  if (s?.width !== 1080 || s?.height !== 1920) {
    console.error(`✗ ${path.relative(ROOT, file)} tem ${s?.width}x${s?.height}, devia ter 1080x1920`);
    failed = true;
  }
}
const seconds = Number(probe(video).format?.duration ?? 0);
if (isStructured(post)) {
  const { max } = FORMATS[formatOf(post)];
  if (seconds > max + 0.3) {
    console.error(`✗ o vídeo tem ${seconds.toFixed(1)} s, acima dos ${max} s do formato ${formatOf(post)}`);
    failed = true;
  }
}
if (failed) process.exit(1);
console.log(`✓ ${path.relative(ROOT, video)} · 1080x1920 · ${seconds.toFixed(1)} s`);
if (isStructured(post)) console.log(`✓ ${path.relative(ROOT, cover)} · 1080x1920`);
