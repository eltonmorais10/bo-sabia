import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { createServer as createVite } from "vite";
import { loadIdeas } from "../../scripts/lib/plan.ts";
import { ROOT } from "../../scripts/lib/post.ts";
import * as comments from "./comments.ts";
import { accountsOverview } from "./accounts.ts";
import * as data from "./data.ts";
import { getJob, listJobs, runClaude, runScript, stopJob } from "./jobs.ts";

// Gestor Bô Sabia: local web app over the project files and scripts.
//   npm run gestor            → http://localhost:4321
// Only listens on 127.0.0.1. Never reads .env (the narration script does that by itself).

const PORT = Number(process.env.GESTOR_PORT ?? 4321);
const MEDIA_ROOTS = ["out", "content"]; // the only folders served as files

type Handler = (req: http.IncomingMessage, res: http.ServerResponse, params: string[], body: Buffer) => unknown | Promise<unknown>;
const routes: { method: string; re: RegExp; fn: Handler }[] = [];
const route = (method: string, pattern: string, fn: Handler) =>
  routes.push({ method, re: new RegExp(`^${pattern.replace(/:\w+/g, "([^/]+)")}$`), fn });
const json = (b: Buffer) => (b.length ? JSON.parse(b.toString("utf8")) : {});

route("GET", "/api/constants", () => data.constants());
route("GET", "/api/today", () => data.todayOverview());
route("GET", "/api/posts", () => data.postSlugs().map(data.postSummary));
route("GET", "/api/posts/:slug", (_q, _r, [slug]) => data.postDetail(slug!));
route("PUT", "/api/posts/:slug", (_q, _r, [slug], b) => (data.savePostJson(slug!, json(b)), data.postDetail(slug!)));
route("PUT", "/api/posts/:slug/carousel", (_q, _r, [slug], b) => (data.saveCarouselJson(slug!, json(b)), data.postDetail(slug!)));
route("GET", "/api/posts/:slug/download", (_q, res, [slug]) => downloadZip(res, slug!));
route("POST", "/api/posts/:slug/snapshot", (_q, _r, [slug]) => data.snapshotPost(slug!));
route("POST", "/api/posts", (_q, _r, _p, b) => {
  const { slug, format, title } = json(b);
  data.createPost(slug, format, title);
  return { slug };
});
route("GET", "/api/plan", () => data.planOverview());
route("GET", "/api/ideas", () => loadIdeas());
route("GET", "/api/kea", () => data.keaQueue());
route("PUT", "/api/kea/:key", (_q, _r, [key], b) => (data.saveKea(decodeURIComponent(key!), json(b)), data.keaQueue()));
route("GET", "/api/metrics", () => data.metricsOverview());
route("GET", "/api/accounts", () => accountsOverview());
route("POST", "/api/accounts/sync", () => runScript("accounts:sync", [], "Recolher páginas"));
route("GET", "/api/calendar", () => data.calendarOverview());
route("POST", "/api/calendar/:id/verify", (_q, _r, [id]) => (data.verifyCalendar(id!), data.calendarOverview()));
route("GET", "/api/corrections", () => data.correctionsOverview());
route("POST", "/api/corrections", (_q, _r, _p, b) => (data.addCorrection(json(b)), data.correctionsOverview()));
route("GET", "/api/sources", () => data.sourcesOverview());
route("POST", "/api/sources/:folder/upload", (req, _r, [folder], b) => {
  const u = new URL(req.url ?? "", "http://x");
  const q = (k: string) => u.searchParams.get(k) ?? undefined;
  const file = data.saveSourceFile(folder!, q("name") ?? "documento", b, { title: q("title"), tema: q("tema"), pages: q("pages"), type: q("type") });
  return { file };
});

// Jobs: npm scripts and Claude Code.
route("GET", "/api/jobs", () => listJobs().map(({ log, ...j }) => ({ ...j, lines: log.length, last: log.at(-1) ?? "" })));
route("GET", "/api/jobs/:id", (req, _r, [id]) => {
  const j = getJob(id!);
  if (!j) throw httpError(404, "tarefa não encontrada");
  const from = Number(new URL(req.url ?? "", "http://x").searchParams.get("from") ?? 0);
  return { ...j, log: j.log.slice(from), total: j.log.length };
});
route("POST", "/api/jobs/:id/stop", (_q, _r, [id]) => ({ stopped: stopJob(id!) }));
route("POST", "/api/run", (_q, _r, _p, b) => {
  const { script, args = [], label, slug } = json(b);
  // metrics:sync only through its own route, which builds the arguments (no file paths from the browser).
  if (script === "metrics:sync") throw httpError(400, "usa /api/metrics/sync");
  // Replies are published only through /api/comments/:slug/:id/publish (the approval click).
  if (script === "comments:reply") throw httpError(400, "usa \"Aprovar e publicar\" em Comentários");
  return runScript(script, args.map(String), label, slug);
});

// Metrics from Meta: the Graph API (the script reads .env by itself) or an uploaded Business Suite CSV.
// Uploads go to a temp folder, never into the project; the sync refers to them by name only.
const CSV_DIR = path.join(os.tmpdir(), "bo-sabia-metrics-csv");
route("POST", "/api/metrics/csv", (req, _r, _p, b) => {
  const name = (new URL(req.url ?? "", "http://x").searchParams.get("name") ?? "export.csv").replace(/[^\w.-]+/g, "_").slice(-80);
  if (!b.length) throw httpError(400, "o ficheiro está vazio");
  fs.mkdirSync(CSV_DIR, { recursive: true });
  const id = `${Date.now()}-${name.endsWith(".csv") ? name : `${name}.csv`}`;
  fs.writeFileSync(path.join(CSV_DIR, id), b);
  return { id };
});
route("POST", "/api/metrics/sync", (_q, _r, _p, b) => {
  const { csvId, platform, date, only, dryRun = true } = json(b);
  const args: string[] = [];
  if (csvId) {
    const file = path.join(CSV_DIR, path.basename(String(csvId)));
    if (!fs.existsSync(file)) throw httpError(404, "o CSV já não está no servidor: carrega-o outra vez");
    args.push(`--csv=${file}`);
    if (platform) {
      if (!["instagram", "facebook"].includes(platform)) throw httpError(400, "plataforma inválida");
      args.push(`--platform=${platform}`);
    }
  } else if (only) {
    if (!["instagram", "facebook"].includes(only)) throw httpError(400, "rede inválida");
    args.push(`--only=${only}`);
  }
  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw httpError(400, "data inválida");
    args.push(`--date=${date}`);
  }
  if (dryRun) args.push("--dry-run");
  const what = csvId ? "CSV" : "Graph API";
  return runScript("metrics:sync", args, `${dryRun ? "Simular" : "Gravar"} métricas (${what})`);
});
// Comments: queue in content/comments/ (outside git). "Aprovar e publicar" is the only way to publish:
// it saves the text Elton sees and runs comments:reply with --approve for that one comment.
const commentId = (id: string) => {
  if (!/^[\w.-]+$/.test(id)) throw httpError(400, "id de comentário inválido");
  return id;
};
route("GET", "/api/comments", () => comments.commentsOverview());
route("POST", "/api/comments/sync", () => runScript("comments:sync", [], "Recolher comentários"));
route("PUT", "/api/comments/:slug/:id", (_q, _r, [slug, id], b) => (comments.saveDraft(slug!, commentId(id!), String(json(b).text ?? "")), { ok: true }));
route("POST", "/api/comments/:slug/:id/ignore", (_q, _r, [slug, id], b) => (comments.setIgnored(slug!, commentId(id!), json(b).ignored !== false), { ok: true }));
route("POST", "/api/comments/:slug/:id/publish", (_q, _r, [slug, id], b) => {
  const text = String(json(b).text ?? "");
  comments.saveDraft(slug!, commentId(id!), text);
  return runScript("comments:reply", [slug!, id!, "--approve"], `Publicar resposta (${slug})`, slug);
});
route("POST", "/api/comments/draft", (_q, _r, _p, b) => {
  const { slug, id } = json(b);
  if (slug && !/^[a-z0-9-]+$/.test(slug)) throw httpError(400, "slug inválido");
  const args = [slug, id && commentId(id)].filter(Boolean).join(" ");
  return runClaude(`/comments ${args}`.trim(), { label: `Rascunhos de resposta${slug ? ` (${slug})` : ""}`, slug });
});

route("POST", "/api/claude", (_q, _r, _p, b) => {
  const { prompt, label, slug, allowWrite } = json(b);
  if (!prompt?.trim()) throw httpError(400, "escreve o pedido");
  return runClaude(prompt, { label, slug, allowWrite: !!allowWrite });
});

// Remotion Studio (long-running): started once, reused.
let studio: ChildProcess | null = null;
route("POST", "/api/studio", () => {
  if (!studio || studio.exitCode !== null) {
    studio = spawn("npx", ["remotion", "studio", "--port=3000", "--no-open"], { cwd: ROOT, stdio: "ignore" });
  }
  return { url: "http://localhost:3000" };
});

// Everything to publish for one post as <slug>.zip: links with clear names in a temp folder, zipped to the response.
async function downloadZip(res: http.ServerResponse, slug: string) {
  if (!data.postSlugs().includes(slug)) throw httpError(404, "post não encontrado");
  const files = data.publishFiles(slug);
  if (!files.length) throw httpError(404, "este post ainda não tem nada gerado");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gestor-zip-"));
  try {
    for (const f of files) fs.symlinkSync(f.file, path.join(tmp, f.name));
    res.writeHead(200, { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${slug}.zip"` });
    const zip = spawn("zip", ["-q", "-0", "-", ...files.map((f) => f.name)], { cwd: tmp, stdio: ["ignore", "pipe", "ignore"] });
    zip.stdout.pipe(res);
    await new Promise((resolve) => zip.on("close", resolve));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function httpError(status: number, msg: string) {
  return Object.assign(new Error(msg), { status });
}

const TYPES: Record<string, string> = {
  ".mp4": "video/mp4", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8", ".json": "application/json", ".pdf": "application/pdf", ".gif": "image/gif",
};

// /media/<out|content>/... with Range support so the video can seek.
function serveMedia(req: http.IncomingMessage, res: http.ServerResponse, urlPath: string) {
  const relPath = decodeURIComponent(urlPath.replace(/^\/media\//, ""));
  const file = path.resolve(ROOT, relPath);
  const okRoot = MEDIA_ROOTS.some((r) => file.startsWith(path.join(ROOT, r) + path.sep)) && !file.startsWith(path.join(ROOT, "content/comments") + path.sep);
  if (!okRoot || path.basename(file) === ".env" || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  const size = fs.statSync(file).size;
  const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Number(range[2]) : size - 1;
    res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1, "Cache-Control": "no-cache" });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes", "Cache-Control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  }
}

const readBody = (req: http.IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname.startsWith("/media/")) return serveMedia(req, res, url.pathname);
  if (!url.pathname.startsWith("/api/")) return vite.middlewares(req, res);
  const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname));
  if (!r) return void res.writeHead(404, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "rota desconhecida" }));
  try {
    const body = await readBody(req);
    const params = url.pathname.match(r.re)!.slice(1);
    const out = await r.fn(req, res, params, body);
    if (!res.headersSent) res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(out ?? {}));
  } catch (e) {
    const err = e as Error & { status?: number };
    res.writeHead(err.status ?? 400, { "Content-Type": "application/json" }).end(JSON.stringify({ error: err.message }));
  }
});

// Hot reload goes through the same server (no extra port).
const vite = await createVite({
  root: path.join(ROOT, "gestor/web"),
  plugins: [react()],
  server: { middlewareMode: true, hmr: { server } },
  appType: "spa",
  logLevel: "warn",
});

server.listen(PORT, "127.0.0.1", () => console.log(`Gestor Bô Sabia → http://localhost:${PORT}`));
