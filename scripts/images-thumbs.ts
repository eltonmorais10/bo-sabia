import fs from "node:fs";
import path from "node:path";
import { commonsFetch, fileInfo } from "./lib/commons.ts";
import { ROOT } from "./lib/post.ts";

// Thumbnails of Commons files, to check by eye (for /plan) that they show the right place and period.
//   npm run images:thumbs -- "File:Praia-Plateau.jpg" "File:Cabo Santa Maria - panoramio.jpg" [--out=out/thumbs/boa-vista] [--width=600]

const args = process.argv.slice(2);
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const titles = args.filter((a) => !a.startsWith("--"));
if (!titles.length) {
  console.error('Uso: npm run images:thumbs -- "File:..." ["File:..."] [--out=out/thumbs] [--width=600]');
  process.exit(1);
}
const width = Number(flag("width") ?? 600);
const outDir = path.resolve(ROOT, flag("out") ?? "out/thumbs");
fs.mkdirSync(outDir, { recursive: true });

for (const t of titles) {
  const title = t.startsWith("File:") ? t : `File:${t}`;
  try {
    const info = await fileInfo(title);
    const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(title.slice(5))}?width=${width}`;
    const res = await commonsFetch(url);
    if (!res.ok) throw new Error(`download ${res.status}`);
    const ext = (res.headers.get("content-type") ?? "").includes("png") ? "png" : "jpg";
    const out = path.join(outDir, `${title.slice(5).replace(/[^\w.-]+/g, "_").slice(0, 80)}.${ext}`);
    fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
    console.log(`✓ ${title}\n  ${info.width}x${info.height} · ${info.date ?? "sem data"} · ${info.license} · ${info.author.slice(0, 60)}\n  ${path.relative(ROOT, out)}`);
  } catch (e) {
    console.log(`✗ ${title}: ${(e as Error).message}`);
  }
}
