import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { r2Get, r2Head, r2Put } from "./lib/r2.ts";
import { ROOT } from "./lib/post.ts";

// Heavy files (images, narrations, PDFs) live in a private Cloudflare R2 bucket, not in git.
// content/assets.lock.json (in git) lists each one with its size and sha256.
//   npm run assets            estado: o que falta enviar ou descarregar (não precisa de chaves)
//   npm run assets:push       envia para o R2 o que é novo ou mudou e atualiza o lock
//   npm run assets:pull       descarrega do R2 o que falta no disco (ou não bate com o lock)
// Flags: --dry-run (não envia nem escreve), --only=<slug> (só um post).
// Nada é apagado: nem no disco, nem no R2.

const LOCK = path.join(ROOT, "content/assets.lock.json");
const DIRS = ["content/posts", "content/sources", "content/brand", "content/memorias"];
const EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".pdf": "application/pdf",
};

type Entry = { size: number; sha256: string };
type Lock = Record<string, Entry>;

const cmd = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "status";
const dryRun = process.argv.includes("--dry-run");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const inScope = (rel: string) => !only || rel.startsWith(`content/posts/${only}/`);

const readLock = (): Lock => (fs.existsSync(LOCK) ? JSON.parse(fs.readFileSync(LOCK, "utf8")) : {});
const writeLock = (lock: Lock) => {
  const sorted = Object.fromEntries(Object.keys(lock).sort().map((k) => [k, lock[k]]));
  fs.writeFileSync(LOCK, JSON.stringify(sorted, null, 1) + "\n");
};
const hashFile = (abs: string) => crypto.createHash("sha256").update(fs.readFileSync(abs)).digest("hex");

function localFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (EXT[path.extname(e.name).toLowerCase()]) out.push(path.relative(ROOT, abs).split(path.sep).join("/"));
    }
  };
  for (const d of DIRS) walk(path.join(ROOT, d));
  return out.filter(inScope).sort();
}

const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;

async function status() {
  const lock = readLock();
  const files = localFiles();
  let changed = 0,
    added = 0,
    addedBytes = 0;
  for (const rel of files) {
    const size = fs.statSync(path.join(ROOT, rel)).size;
    const e = lock[rel];
    if (!e) {
      added++;
      addedBytes += size;
    } else if (e.size !== size) changed++;
  }
  const missing = Object.keys(lock).filter(inScope).filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  console.log(`${files.length} ficheiro(s) no disco · ${Object.keys(lock).filter(inScope).length} no lock`);
  console.log(`- por enviar: ${added} novo(s) (${mb(addedBytes)}), ${changed} com tamanho diferente → npm run assets:push`);
  console.log(`- por descarregar: ${missing.length} → npm run assets:pull`);
}

async function push() {
  const lock = readLock();
  let sent = 0,
    bytes = 0,
    skipped = 0;
  for (const rel of localFiles()) {
    const abs = path.join(ROOT, rel);
    const size = fs.statSync(abs).size;
    const sha256 = hashFile(abs);
    if (lock[rel]?.sha256 === sha256) {
      skipped++;
      continue;
    }
    if (dryRun) {
      console.log(`  enviaria ${rel} (${mb(size)})`);
    } else {
      // Already there with the same content (e.g. lock lost): just record it.
      if ((await r2Head(rel)) !== sha256) await r2Put(rel, fs.readFileSync(abs), sha256, EXT[path.extname(rel).toLowerCase()] ?? "application/octet-stream");
      lock[rel] = { size, sha256 };
      writeLock(lock); // after each file, so an interruption loses nothing
      console.log(`  ✓ ${rel} (${mb(size)})`);
    }
    sent++;
    bytes += size;
  }
  console.log(`${dryRun ? "(simulação) " : ""}${sent} enviado(s), ${mb(bytes)} · ${skipped} já no R2`);
}

async function pull() {
  const lock = readLock();
  let got = 0,
    bytes = 0;
  for (const [rel, e] of Object.entries(lock)) {
    if (!inScope(rel)) continue;
    const abs = path.join(ROOT, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).size === e.size && hashFile(abs) === e.sha256) continue;
    if (fs.existsSync(abs)) {
      console.log(`  ! ${rel} existe no disco com outro conteúdo: fica como está (corre assets:push se a versão do disco é a boa)`);
      continue;
    }
    if (dryRun) {
      console.log(`  descarregaria ${rel} (${mb(e.size)})`);
    } else {
      const buf = await r2Get(rel);
      const sha = crypto.createHash("sha256").update(buf).digest("hex");
      if (sha !== e.sha256) throw new Error(`${rel}: o R2 devolveu outro conteúdo (sha256 não bate)`);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, buf);
      console.log(`  ✓ ${rel} (${mb(e.size)})`);
    }
    got++;
    bytes += e.size;
  }
  console.log(`${dryRun ? "(simulação) " : ""}${got} descarregado(s), ${mb(bytes)}`);
}

const run = { status, push, pull }[cmd];
if (!run) {
  console.error(`Comando desconhecido: ${cmd} (status, push, pull)`);
  process.exit(1);
}
try {
  await run();
} catch (e) {
  console.error(`✗ ${(e as Error).message}`);
  process.exit(1);
}
