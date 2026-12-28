import fs from "node:fs";
import type { Kind, Platform, Publication } from "./meta.ts";

// Meta Business Suite content export (Insights → Content → Export) as Publications, so the CSV and
// the Graph API go through the same matching. The column names were not checked against a real
// export yet: headers are matched in English and Portuguese, without accents or case, and the
// script stops with the list of headers it found when a required one is missing.

const norm = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// First alias found wins. Add a header here when a real export uses another name.
const COLUMNS = {
  id: ["post id", "media id", "id da publicacao", "identificacao da publicacao", "id do conteudo", "id da midia"],
  publishedAt: ["publish time", "published", "hora de publicacao", "horario de publicacao", "data de publicacao", "publicado"],
  permalink: ["permalink", "link permanente", "link"],
  caption: ["description", "descricao", "title", "titulo", "legenda"],
  type: ["post type", "media type", "tipo de publicacao", "tipo de conteudo", "tipo"],
  views: ["views", "visualizacoes", "plays", "reproducoes"],
  reach: ["reach", "alcance", "accounts reached", "contas alcancadas"],
  likes: ["likes", "gostos", "curtidas", "reactions", "reacoes"],
  comments: ["comments", "comentarios"],
  shares: ["shares", "partilhas", "compartilhamentos"],
  saves: ["saves", "guardados", "itens guardados", "salvamentos"],
  follows: ["follows", "seguimentos", "novos seguidores"],
  avgWatch: ["average seconds viewed", "average watch time", "media de segundos visualizados", "tempo medio de visualizacao"],
} as const;
type Col = keyof typeof COLUMNS;
const REQUIRED: Col[] = ["publishedAt", "views", "reach"];

function splitRows(text: string, sep: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell), rows.push(row), (row = []), (cell = "");
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

// "1.234" / "1,234" / "1 234" are thousands in counts; "12,5" is a decimal in seconds.
const count = (s?: string) => {
  if (s === undefined || !s.trim() || /^[-–—]$/.test(s.trim())) return undefined;
  const n = Number(s.replace(/[\s.,]/g, ""));
  return Number.isFinite(n) ? n : undefined;
};
const decimal = (s?: string) => {
  if (s === undefined || !s.trim()) return undefined;
  const n = Number(s.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

// Exports use "10/26/2026 18:00" (en) or "26/10/2026 18:00" (pt); ISO dates pass through.
function isoDate(s: string, dayFirst: boolean) {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  let [a, b] = [Number(m[1]), Number(m[2])];
  if (a > 12) dayFirst = true;
  else if (b > 12) dayFirst = false;
  const [day, month] = dayFirst ? [a, b] : [b, a];
  const p = (n: number) => String(n).padStart(2, "0");
  return `${m[3]}-${p(month)}-${p(day)}T${p(Number(m[4] ?? 12))}:${m[5] ?? "00"}:00`;
}

const kindOf = (type: string): Kind => {
  const t = norm(type);
  if (/reel/.test(t)) return "reel";
  if (/carros|carousel|album|multi/.test(t)) return "carousel";
  if (/video/.test(t)) return "video";
  if (/foto|photo|image|imagem/.test(t)) return "image";
  return "other";
};

export function readMetricsCsv(file: string, platformFlag?: Platform): { platform: Platform; publications: Publication[] } {
  const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = [",", ";", "\t"].sort((x, y) => first.split(y).length - first.split(x).length)[0]!;
  const [header, ...rows] = splitRows(text, sep);
  if (!header) throw new Error(`${file}: ficheiro vazio`);
  const heads = header.map(norm);
  const idx = Object.fromEntries(
    (Object.keys(COLUMNS) as Col[]).map((c) => [c, COLUMNS[c].map((a) => heads.indexOf(a)).find((i) => i >= 0) ?? -1]),
  ) as Record<Col, number>;
  const missing = REQUIRED.filter((c) => idx[c] < 0);
  if (missing.length) {
    throw new Error(
      `${file}: não encontrei as colunas ${missing.join(", ")}. Colunas do ficheiro: ${header.join(" | ")}. ` +
        `Acrescenta o nome em COLUMNS (scripts/lib/metrics-csv.ts).`,
    );
  }

  // Instagram exports name the account ("account username"), Facebook ones the Page ("page id/name").
  const platform: Platform =
    platformFlag ?? (heads.some((h) => /page|pagina/.test(h)) ? "facebook" : heads.some((h) => /account|conta|instagram/.test(h)) ? "instagram" : (() => {
      throw new Error(`${file}: não sei se é do Instagram ou do Facebook; usa --platform=instagram|facebook`);
    })());
  const dayFirst = heads.some((h) => /publicacao|visualizacoes|alcance/.test(h)); // Portuguese export

  const publications: Publication[] = [];
  for (const [n, r] of rows.entries()) {
    const cell = (c: Col) => (idx[c] >= 0 ? r[idx[c]] : undefined);
    const when = isoDate(cell("publishedAt") ?? "", dayFirst);
    if (!when) throw new Error(`${file}, linha ${n + 2}: data de publicação "${cell("publishedAt")}" que não percebo`);
    const kind = kindOf(cell("type") ?? "");
    const avg = decimal(cell("avgWatch"));
    publications.push({
      platform,
      kind,
      id: cell("id")?.trim() || `csv:${when}`,
      permalink: cell("permalink")?.trim() || undefined,
      publishedAt: when,
      caption: cell("caption") ?? "",
      notes: ["retenção aos 3 s: não vem no CSV do Business Suite"],
      metrics: Object.fromEntries(
        Object.entries({
          views: count(cell("views")) ?? 0,
          reach: count(cell("reach")),
          likes: count(cell("likes")),
          comments: count(cell("comments")),
          shares: count(cell("shares")),
          saves: count(cell("saves")),
          followersGained: count(cell("follows")),
          avgWatchTimeSec: avg,
        }).filter(([, v]) => v !== undefined),
      ) as unknown as Publication["metrics"],
    });
  }
  return { platform, publications };
}
