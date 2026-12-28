import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { ROOT } from "./post.ts";

// content/corrections.md: one "## <date> · <title>" block per correction, with "- key: value" lines
// (posts, temas, errado, causa, fonte, mudou). /plan, /produce and the validator read it.
// content/sources/<tema>/index.yaml: reference documents Elton saves, searched before the web.

export const CORRECTIONS_FILE = path.join(ROOT, "content/corrections.md");
export const SOURCES_DIR = path.join(ROOT, "content/sources");

const norm = (s: string | number) =>
  String(s).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export type Correction = { date: string; title: string; posts: string[]; topics: string[]; fields: Record<string, string> };

export function loadCorrections(): Correction[] {
  if (!fs.existsSync(CORRECTIONS_FILE)) return [];
  return fs
    .readFileSync(CORRECTIONS_FILE, "utf8")
    .split(/^## /m)
    .slice(1)
    .map((block) => {
      const [head = "", ...lines] = block.split("\n");
      const [date = "", title = ""] = head.split(/\s+·\s+/);
      const fields: Record<string, string> = {};
      for (const l of lines) {
        const m = l.match(/^- ([\p{L}]+):\s*(.*)$/u);
        if (m) fields[m[1]!.toLowerCase()] = m[2]!.trim();
      }
      const list = (k: string) => (fields[k] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      return { date: date.trim(), title: title.trim(), posts: list("posts"), topics: list("temas"), fields };
    });
}

// Corrections whose topics appear in the text (or whose posts include the slug).
export function correctionsFor(text: string, slug?: string): Correction[] {
  const t = ` ${norm(text)} `;
  return loadCorrections().filter(
    (c) => (slug && c.posts.includes(slug)) || c.topics.some((topic) => t.includes(` ${norm(topic)} `)),
  );
}

export type SourceDoc = {
  file?: string; // relative to the topic folder; empty until the document is saved
  title: string;
  publisher?: string;
  year?: number | string;
  pages?: string;
  supports?: string; // what it confirms
  type?: string;
  status?: string; // e.g. "a guardar"
};
export type SourceIndex = { folder: string; tema: string; keywords: string[]; documents: SourceDoc[] };

export function loadSourceIndexes(): SourceIndex[] {
  if (!fs.existsSync(SOURCES_DIR)) return [];
  return fs
    .readdirSync(SOURCES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => {
      const f = path.join(SOURCES_DIR, d.name, "index.yaml");
      if (!fs.existsSync(f)) return [];
      const y = (YAML.parse(fs.readFileSync(f, "utf8")) ?? {}) as Partial<SourceIndex>;
      return [{ folder: d.name, tema: y.tema ?? d.name, keywords: y.keywords ?? [], documents: y.documents ?? [] }];
    });
}

export function sourcesFor(text: string): SourceIndex[] {
  const t = ` ${norm(text)} `;
  return loadSourceIndexes().filter((s) => [s.tema, ...s.keywords].some((k) => t.includes(` ${norm(k)} `)));
}
