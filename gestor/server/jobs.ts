import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/lib/post.ts";

// Background jobs started from the Gestor: whitelisted npm scripts and headless Claude Code runs.
// Kept in memory (lost on restart); the browser polls GET /api/jobs/:id?from=<line>.

export type Job = {
  id: string;
  kind: "script" | "claude";
  label: string;
  command: string[]; // what ran, for the log header
  status: "running" | "done" | "failed" | "stopped";
  code?: number | null;
  startedAt: string;
  endedAt?: string;
  log: string[];
  slug?: string; // post this job is about, so the editor can show its jobs
};

// Only these npm scripts can be started from the browser.
export const SCRIPTS = [
  "validate", "images", "narrate", "render", "caption", "carousel", "metrics", "metrics:sync", "accounts:sync",
  "plan:check", "plan:set", "plan:context", "sources", "images:search", "images:count",
  "comments:sync", "comments:reply", // comments:reply only through /api/comments/:slug/:id/publish
] as const;

const jobs = new Map<string, Job>();
const procs = new Map<string, ChildProcess>();
let seq = 0;

export const listJobs = () => [...jobs.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
export const getJob = (id: string) => jobs.get(id);

function start(job: Omit<Job, "id" | "status" | "startedAt" | "log">, bin: string, args: string[], onLine?: (l: string) => string | null) {
  const id = `j${Date.now().toString(36)}${(seq++).toString(36)}`;
  const j: Job = { ...job, id, status: "running", startedAt: new Date().toISOString(), log: [`$ ${job.command.join(" ")}`] };
  jobs.set(id, j);
  const p = spawn(bin, args, { cwd: ROOT, env: { ...process.env, FORCE_COLOR: "0" }, stdio: ["ignore", "pipe", "pipe"] });
  procs.set(id, p);
  const push = (chunk: Buffer, buf: { rest: string }) => {
    const text = buf.rest + chunk.toString();
    const lines = text.split(/\r?\n|\r/);
    buf.rest = lines.pop() ?? "";
    for (const l of lines) {
      const out = onLine ? onLine(l) : l;
      if (out !== null && out !== undefined) j.log.push(...out.split("\n"));
    }
  };
  const o = { rest: "" };
  const e = { rest: "" };
  p.stdout.on("data", (c: Buffer) => push(c, o));
  p.stderr.on("data", (c: Buffer) => push(c, e));
  p.on("error", (err) => j.log.push(`✗ ${err.message}`));
  p.on("close", (code) => {
    for (const b of [o, e]) if (b.rest) j.log.push(onLine ? (onLine(b.rest) ?? "") : b.rest);
    j.code = code;
    if (j.status === "running") j.status = code === 0 ? "done" : "failed";
    j.endedAt = new Date().toISOString();
    procs.delete(id);
  });
  return j;
}

export function runScript(script: string, args: string[], label?: string, slug?: string) {
  if (!(SCRIPTS as readonly string[]).includes(script)) throw new Error(`script não permitido: ${script}`);
  const npmArgs = ["run", "-s", script, ...(args.length ? ["--", ...args] : [])];
  return start({ kind: "script", label: label ?? `npm run ${script} ${args.join(" ")}`.trim(), command: ["npm", ...npmArgs], slug }, "npm", npmArgs);
}

export function stopJob(id: string) {
  const p = procs.get(id);
  const j = jobs.get(id);
  if (!p || !j) return false;
  j.status = "stopped";
  p.kill("SIGTERM");
  return true;
}

// Allowed tools of a slash command, from its frontmatter in .claude/commands/<name>.md.
function commandTools(name: string): string[] {
  const f = path.join(ROOT, ".claude/commands", `${name}.md`);
  if (!fs.existsSync(f)) return [];
  const m = fs.readFileSync(f, "utf8").match(/^allowed-tools:\s*(.+)$/m);
  return m ? m[1]!.split(/,\s*(?![^()]*\))/).map((t) => t.trim()).filter(Boolean) : [];
}

// Read-only tools plus the project's own scripts; used for free-form requests.
const FREE_TOOLS = ["Read", "Grep", "Glob", "WebSearch", "WebFetch", "Agent", "Bash(npm run sources:*)", "Bash(npm run validate:*)", "Bash(npm run plan:context:*)", "Bash(npm run plan:check:*)", "Bash(npm run images:search:*)", "Bash(npm run images:count:*)"];

// Model for every headless run: Sonnet by default (enough for research, scripts and comment drafts,
// and much cheaper than the session default). GESTOR_CLAUDE_MODEL=opus (or a full model id) changes it.
export const CLAUDE_MODEL = process.env.GESTOR_CLAUDE_MODEL || "sonnet";

// Headless Claude Code (`claude -p`). Edits are accepted automatically (acceptEdits), but Bash only
// runs what the command's allowed-tools list says. Never bypassPermissions.
export function runClaude(prompt: string, opts: { label?: string; slug?: string; allowWrite?: boolean } = {}) {
  const slash = prompt.trim().match(/^\/([\w-]+)/)?.[1];
  // Free-form requests that may write get the same tools as /produce, plus the carousel script.
  const tools = slash ? commandTools(slash) : opts.allowWrite ? [...FREE_TOOLS, ...commandTools("produce"), "Bash(npm run carousel:*)"] : FREE_TOOLS;
  const allowed = [...new Set([...tools, ...(opts.allowWrite || slash ? ["Read", "Write", "Edit"] : [])])];
  const args = ["-p", prompt, "--model", CLAUDE_MODEL, "--output-format", "stream-json", "--verbose", "--permission-mode", opts.allowWrite || slash ? "acceptEdits" : "default", "--allowedTools", ...allowed];
  return start(
    { kind: "claude", label: opts.label ?? `Claude: ${prompt.slice(0, 80)}`, command: ["claude", "--model", CLAUDE_MODEL, "-p", JSON.stringify(prompt)], slug: opts.slug },
    "claude",
    args,
    formatStreamLine,
  );
}

// stream-json → readable log lines: Claude's text, the tools it calls, and the final result.
function formatStreamLine(line: string): string | null {
  if (!line.trim()) return null;
  let ev: any;
  try {
    ev = JSON.parse(line);
  } catch {
    return line;
  }
  if (ev.type === "assistant") {
    const out: string[] = [];
    for (const c of ev.message?.content ?? []) {
      if (c.type === "text" && c.text?.trim()) out.push(c.text.trim());
      if (c.type === "tool_use") out.push(`🔧 ${c.name}${toolHint(c.input)}`);
    }
    return out.length ? out.join("\n") : null;
  }
  if (ev.type === "user") {
    for (const c of ev.message?.content ?? []) {
      if (c.type === "tool_result" && c.is_error) return `  ✗ ${String(typeof c.content === "string" ? c.content : JSON.stringify(c.content)).slice(0, 300)}`;
    }
    return null;
  }
  if (ev.type === "result") {
    const cost = ev.total_cost_usd ? ` · custo estimado ${ev.total_cost_usd.toFixed(2)} USD` : "";
    const denied = ev.permission_denials?.length ? `\n⚠ ${ev.permission_denials.length} ação(ões) recusada(s) por falta de permissão: ${ev.permission_denials.map((d: any) => d.tool_name).join(", ")}` : "";
    return `── ${ev.is_error ? "terminou com erro" : "terminado"} (${Math.round((ev.duration_ms ?? 0) / 1000)} s${cost})${denied}`;
  }
  return null;
}

function toolHint(input: any): string {
  if (!input) return "";
  const v = input.command ?? input.file_path ?? input.pattern ?? input.query ?? input.url ?? input.description;
  return v ? `: ${String(v).replace(ROOT + "/", "").slice(0, 160)}` : "";
}
