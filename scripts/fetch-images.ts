import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { commonsFetch, fileInfo, isFreeLicense, type CommonsInfo } from "./lib/commons.ts";
import { assetsDir, hasFlag, loadPost, ROOT, savePost, slugArg } from "./lib/post.ts";

// Downloads every images[] entry from Wikimedia Commons into assets/ and records
// author and license in post.json. Applies `crop` if set. Use --force to download again.

const MAX_ORIGINAL_BYTES = 40 * 1024 * 1024;

const post = loadPost(slugArg());
const dir = assetsDir(post.slug);
fs.mkdirSync(dir, { recursive: true });

// Crops lose resolution, so prefer the original file when it is a plain JPEG/PNG of sane size.
function pickSource(info: CommonsInfo) {
  const webOriginal = /^image\/(jpeg|png)$/.test(info.originalMime) && info.bytes < MAX_ORIGINAL_BYTES;
  return webOriginal
    ? { url: info.originalUrl, mime: info.originalMime }
    : { url: info.downloadUrl, mime: info.mime };
}

function crop(file: string, c: { x: number; y: number; w: number; h: number }) {
  const tmp = file.replace(/(\.\w+)$/, ".uncropped$1");
  fs.renameSync(file, tmp);
  const f = (n: number) => (n / 100).toFixed(4);
  execFileSync(
    "npx",
    ["remotion", "ffmpeg", "-loglevel", "error", "-y", "-i", tmp,
      "-vf", `crop=iw*${f(c.w)}:ih*${f(c.h)}:iw*${f(c.x)}:ih*${f(c.y)}`, "-q:v", "2", file],
    { cwd: ROOT, stdio: "inherit" },
  );
  fs.rmSync(tmp);
}

let failed = 0;
for (const img of post.images) {
  if (img.credit && fs.existsSync(path.join(dir, img.credit.file)) && !hasFlag("force")) {
    console.log(`= ${img.id}: já existe (${img.credit.file})`);
    continue;
  }
  try {
    const info = await fileInfo(img.commons);
    if (!isFreeLicense(info.license)) {
      throw new Error(`licença não aceite: "${info.license || "desconhecida"}"`);
    }
    if (!info.author) throw new Error("o Commons não indica autor; ver a página e decidir à mão");

    const src = pickSource(info);
    const file = `${img.id}.${src.mime === "image/png" ? "png" : "jpg"}`;
    const res = await commonsFetch(src.url);
    if (!res.ok) throw new Error(`download ${res.status}`);
    const out = path.join(dir, file);
    fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
    if (img.crop) crop(out, img.crop);

    img.credit = {
      file,
      author: info.author,
      license: info.license,
      licenseUrl: info.licenseUrl,
      sourceUrl: info.pageUrl,
      originalDate: info.date,
      fetchedAt: new Date().toISOString().slice(0, 10),
    };
    const w = Math.round(info.width * (img.crop ? img.crop.w / 100 : 1));
    const h = Math.round(info.height * (img.crop ? img.crop.h / 100 : 1));
    img.credit.width = w;
    img.credit.height = h;
    console.log(`✓ ${img.id}: ${file} · ${info.author} · ${info.license} · ~${w}x${h}`);
    if (h < 1500) console.log(`  ! resolução baixa para 1080x1920 (${h} px de altura)`);
  } catch (e) {
    failed++;
    console.error(`✗ ${img.id} (${img.commons}): ${(e as Error).message}`);
  }
  await new Promise((r) => setTimeout(r, 1500)); // Commons rate-limits bursts (429)
}

savePost(post);
process.exit(failed ? 1 : 0);
