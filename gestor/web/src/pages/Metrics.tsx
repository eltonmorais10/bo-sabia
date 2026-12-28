import { useState } from "react";
import { api, runScript, toast, useData, useJob, type Job } from "../api";
import { Field, Loading, Pill } from "../ui";

type Row = { slug: string; title: string; format: string; category?: string; island?: string; status?: string; seconds: number | null; metrics: any[] };

const latest = (r: Row, p: string) => [...r.metrics].reverse().find((m) => m.platform === p);

export function Metrics() {
  const { data, error } = useData<{ rows: Row[]; experiments: any[] }>("/api/metrics");
  const initial = new URLSearchParams(location.hash.split("?")[1] ?? "").get("slug") ?? "";
  const [slug, setSlug] = useState(initial);
  const [platform, setPlatform] = useState("instagram");
  const [by, setBy] = useState<"format" | "category" | "island">("format");
  const [f, setF] = useState<Record<string, string>>({});
  if (!data) return <Loading error={error} />;
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const save = () => {
    if (!slug) return toast("Escolhe o post", true);
    for (const k of ["views", "reach", "avg", "followers"]) if (!f[k]) return toast(`Falta o campo ${k}`, true);
    if (!f.retention3s && !f.skip) return toast("Falta a retenção aos 3 s (ou a taxa de perdas)", true);
    const args = [slug, `--platform=${platform}`];
    for (const [k, v] of Object.entries(f)) if (v.trim()) args.push(`--${k}=${v.trim()}`);
    runScript("metrics", args, `Métricas ${slug} (${platform})`, slug);
    setF({});
  };

  // Averages of the latest collection per post (Instagram and Facebook kept apart).
  const groups = new Map<string, { n: number; ret: number; nRet: number; perK: number; nPerK: number; views: number }>();
  for (const r of data.rows) {
    const m = latest(r, platform);
    if (!m) continue;
    const key = String((r as any)[by] ?? "—");
    // Retention and followers are averaged only over the collections that have them (not every API collection does).
    const g = groups.get(key) ?? { n: 0, ret: 0, nRet: 0, perK: 0, nPerK: 0, views: 0 };
    g.n++;
    if (m.retention3s !== undefined) (g.ret += m.retention3s), g.nRet++;
    if (m.reach && m.followersGained !== undefined) (g.perK += (m.followersGained / m.reach) * 1000), g.nPerK++;
    g.views += m.views;
    groups.set(key, g);
  }
  const gl = [...groups.entries()].map(([k, g]) => ({ k, n: g.n, ret: g.nRet ? g.ret / g.nRet : NaN, perK: g.nPerK ? g.perK / g.nPerK : NaN, views: g.views }));
  const maxViews = Math.max(1, ...gl.map((g) => g.views));

  return (
    <>
      <h1>Métricas</h1>
      <p className="sub">Grava cada recolha das estatísticas (fica em metrics[] do post.json) e compara formatos, categorias e ilhas. Seguidores e crescimento das páginas: <a href="#/paginas">Páginas</a>.</p>

      {data.experiments.map((e) => (
        <div className="card" key={e.id}>
          <div className="row between">
            <h2>
              Teste: {e.id} <Pill s={e.status === "provisional" ? "warn" : "neutral"}>{e.status}</Pill>
            </h2>
            <strong>
              {e.measured.length} / {e.posts_needed} posts com métricas
            </strong>
          </div>
          <ul className="small muted" style={{ marginTop: 0 }}>
            {e.rules.map((r: string, k: number) => (
              <li key={k}>{r}</li>
            ))}
          </ul>
          <div className="row">
            {e.slugs.map((s: string) => (
              <Pill key={s} s={e.measured.includes(s) ? "ok" : "neutral"}>
                {s}
              </Pill>
            ))}
            {!e.slugs.length ? <span className="faint">ainda nenhum post produzido desde {e.started}</span> : null}
          </div>
        </div>
      ))}

      <SyncCard />

      <div className="card stack">
        <h2>Gravar uma recolha à mão</h2>
        <div className="grid g4">
          <Field label="Post">
            <select value={slug} onChange={(e) => setSlug(e.target.value)}>
              <option value="">—</option>
              {data.rows.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Plataforma">
            <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
            </select>
          </Field>
          <Field label="Data da recolha">
            <input type="date" value={f.date ?? ""} onChange={set("date")} />
          </Field>
          <span />
          <Field label="Visualizações">
            <input inputMode="numeric" value={f.views ?? ""} onChange={set("views")} />
          </Field>
          <Field label="Contas alcançadas">
            <input inputMode="numeric" value={f.reach ?? ""} onChange={set("reach")} />
          </Field>
          <Field label="Tempo médio (s)">
            <input inputMode="decimal" value={f.avg ?? ""} onChange={set("avg")} />
          </Field>
          <Field label="Seguidores ganhos">
            <input inputMode="numeric" value={f.followers ?? ""} onChange={set("followers")} />
          </Field>
          <Field label="Retenção aos 3 s (%)" hint="ou a taxa de perdas ao lado">
            <input inputMode="decimal" value={f.retention3s ?? ""} onChange={set("retention3s")} />
          </Field>
          <Field label="Taxa de perdas (%)" hint="Instagram: retenção = 100 − perdas">
            <input inputMode="decimal" value={f.skip ?? ""} onChange={set("skip")} />
          </Field>
          <Field label="Gostos">
            <input inputMode="numeric" value={f.likes ?? ""} onChange={set("likes")} />
          </Field>
          <Field label="Comentários">
            <input inputMode="numeric" value={f.comments ?? ""} onChange={set("comments")} />
          </Field>
          <Field label="Guardados">
            <input inputMode="numeric" value={f.saves ?? ""} onChange={set("saves")} />
          </Field>
          <Field label="Partilhas">
            <input inputMode="numeric" value={f.shares ?? ""} onChange={set("shares")} />
          </Field>
          <div style={{ gridColumn: "span 2" }}>
            <Field label="Notas">
              <input value={f.notes ?? ""} onChange={set("notes")} />
            </Field>
          </div>
        </div>
        <div>
          <button className="primary" onClick={save}>
            Gravar métricas
          </button>
        </div>
      </div>

      <div className="card">
        <div className="row between">
          <h2>Comparar ({platform}, última recolha de cada post)</h2>
          <div className="row">
            {(["format", "category", "island"] as const).map((k) => (
              <button key={k} className={`small ${by === k ? "primary" : ""}`} onClick={() => setBy(k)}>
                {k === "format" ? "formato" : k === "category" ? "categoria" : "ilha"}
              </button>
            ))}
          </div>
        </div>
        {!gl.length ? <p className="faint">Sem métricas para {platform}.</p> : null}
        <table className="t bars">
          <tbody>
            {gl.map((g) => (
              <tr key={g.k}>
                <td style={{ width: 130 }}>
                  <strong>{g.k}</strong>
                  <div className="faint">{g.n} post(s)</div>
                </td>
                <td style={{ width: "34%" }}>
                  <div className="faint">retenção aos 3 s: {Number.isNaN(g.ret) ? "—" : `${g.ret.toFixed(1)}%`}</div>
                  <div className="bar" style={{ width: `${Number.isNaN(g.ret) ? 0 : g.ret}%`, background: g.ret >= 50 ? "var(--ok)" : "var(--warn)" }} />
                </td>
                <td style={{ width: "22%" }}>
                  <div className="faint">seguidores/1000: {Number.isNaN(g.perK) ? "—" : g.perK.toFixed(1)}</div>
                  <div className="bar" style={{ width: `${Number.isNaN(g.perK) ? 0 : Math.min(100, g.perK * 10)}%` }} />
                </td>
                <td>
                  <div className="faint">visualizações: {g.views.toLocaleString("pt-PT")}</div>
                  <div className="bar" style={{ width: `${(g.views / maxViews) * 100}%`, background: "var(--yellow)" }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Histórico por post</h2>
        <div style={{ overflowX: "auto" }}>
        <table className="t">
          <thead>
            <tr>
              <th>Post</th>
              <th>Data</th>
              <th>Plataforma</th>
              <th>Origem</th>
              <th>Visualizações</th>
              <th>Alcance</th>
              <th>3 s</th>
              <th>Média</th>
              <th>Seguidores</th>
              <th>Gostos</th>
              <th>Coment.</th>
              <th>Partilhas</th>
              <th>Guard.</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.flatMap((r) =>
              r.metrics.length
                ? r.metrics.map((m, k) => (
                    <tr key={`${r.slug}${k}`}>
                      <td>{k === 0 ? <a href={`#/posts/${r.slug}`}>{r.title}</a> : null}</td>
                      <td>{m.collectedAt}</td>
                      <td>
                        {m.platform}
                        {m.kind ? <span className="faint"> · {m.kind}</span> : null}
                      </td>
                      <td title={m.notes ?? ""}>
                        <Pill s={m.source === "api" ? "ok" : m.source === "csv" ? "warn" : "neutral"}>{m.source ?? "manual"}</Pill>
                      </td>
                      <td>{m.views.toLocaleString("pt-PT")}</td>
                      <td>{m.reach === undefined ? "—" : m.reach.toLocaleString("pt-PT")}</td>
                      <td style={{ color: m.retention3s === undefined ? undefined : m.retention3s >= 50 ? "var(--ok)" : "var(--warn)" }}>{m.retention3s === undefined ? "—" : `${m.retention3s}%`}</td>
                      <td>
                        {m.avgWatchTimeSec === undefined ? "—" : `${m.avgWatchTimeSec} s`}
                        {r.seconds && m.avgWatchTimeSec !== undefined ? <span className="faint"> ({Math.round((m.avgWatchTimeSec / r.seconds) * 100)}%)</span> : null}
                      </td>
                      <td>{m.followersGained === undefined ? "—" : `+${m.followersGained}`}</td>
                      <td>{m.likes ?? "—"}</td>
                      <td>{m.comments ?? "—"}</td>
                      <td>{m.shares ?? "—"}</td>
                      <td>{m.saves ?? "—"}</td>
                    </tr>
                  ))
                : r.status === "published"
                  ? [
                      <tr key={r.slug}>
                        <td>
                          <a href={`#/posts/${r.slug}`}>{r.title}</a>
                        </td>
                        <td colSpan={12}>
                          <span className="faint">publicado, sem métricas</span>{" "}
                          <button className="small" onClick={() => setSlug(r.slug)}>
                            gravar
                          </button>
                        </td>
                      </tr>,
                    ]
                  : [],
            )}
          </tbody>
        </table>
        </div>
      </div>
    </>
  );
}

type SyncParams = { csvId?: string; platform?: string; only?: string; date?: string };

// Automatic collection (npm run metrics:sync): always a simulation first, then "Gravar" with the
// same parameters. The Gestor never reads .env: a missing token shows up in the simulation's log.
function SyncCard() {
  const [source, setSource] = useState<"api" | "csv">("api");
  const [only, setOnly] = useState("");
  const [platform, setPlatform] = useState("");
  const [date, setDate] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [params, setParams] = useState<SyncParams | null>(null); // of the simulation on screen
  const [writing, setWriting] = useState(false);
  const job = useJob(jobId);
  // Any change to the inputs drops the simulation on screen, so "Gravar" never uses an old one.
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setJobId(null);
    setParams(null);
  };

  const start = async (p: SyncParams, dryRun: boolean) => {
    const j = await api<Job>("/api/metrics/sync", { body: { ...p, dryRun } });
    window.dispatchEvent(new CustomEvent("jobs:new", { detail: j.id }));
    setJobId(j.id);
    setWriting(!dryRun);
  };
  const simulate = async () => {
    try {
      const p: SyncParams = { date: date || undefined };
      if (source === "csv") {
        if (!file) return toast("Escolhe o CSV exportado do Business Suite", true);
        const { id } = await api<{ id: string }>(`/api/metrics/csv?name=${encodeURIComponent(file.name)}`, { raw: file });
        p.csvId = id;
        p.platform = platform || undefined;
      } else p.only = only || undefined;
      setParams(p);
      await start(p, true);
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const write = () => params && start(params, false).catch((e) => toast((e as Error).message, true));

  const running = job?.status === "running";
  const simulated = !!job && !writing && job.status === "done";
  const unmatched = job?.log.find((l) => l.startsWith("Sem post associado"));
  const warnings = job?.log.filter((l) => l.trim().startsWith("!")).length ?? 0;

  return (
    <div className="card stack">
      <div className="row between">
        <h2>Recolha automática (Meta)</h2>
        <span className="faint small">Configuração da API no README, "Métricas automáticas"</span>
      </div>
      <div className="row">
        <button className={`small ${source === "api" ? "primary" : ""}`} onClick={() => reset(setSource)("api")}>
          Graph API
        </button>
        <button className={`small ${source === "csv" ? "primary" : ""}`} onClick={() => reset(setSource)("csv")}>
          CSV do Business Suite
        </button>
      </div>
      <div className="grid g4">
        {source === "api" ? (
          <Field label="Redes">
            <select value={only} onChange={(e) => reset(setOnly)(e.target.value)}>
              <option value="">Instagram e Facebook</option>
              <option value="instagram">só Instagram</option>
              <option value="facebook">só Facebook</option>
            </select>
          </Field>
        ) : (
          <>
            <Field label="Ficheiro CSV" hint="Estatísticas → Conteúdo → Exportar dados">
              <input type="file" accept=".csv,text/csv" onChange={(e) => reset(setFile)(e.target.files?.[0] ?? null)} />
            </Field>
            <Field label="Rede" hint="automático: pelas colunas do ficheiro">
              <select value={platform} onChange={(e) => reset(setPlatform)(e.target.value)}>
                <option value="">automático</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
              </select>
            </Field>
          </>
        )}
        <Field label="Data da recolha" hint="por omissão, hoje">
          <input type="date" value={date} onChange={(e) => reset(setDate)(e.target.value)} />
        </Field>
      </div>
      <div className="row">
        <button onClick={simulate} disabled={running}>
          {running && !writing ? "A simular…" : "Simular"}
        </button>
        <button className="primary" onClick={write} disabled={!simulated || running}>
          {running && writing ? "A gravar…" : "Gravar estas recolhas"}
        </button>
        {simulated ? (
          <span className="small muted">
            {unmatched ? `${unmatched.replace(/, ficam de fora:$/, "")} · ` : ""}
            {warnings ? `${warnings} aviso(s) para confirmar` : "sem avisos"}
          </span>
        ) : null}
        {job && writing && job.status === "done" ? <span className="small" style={{ color: "var(--ok)" }}>Gravado.</span> : null}
        {job && job.status === "failed" ? <span className="small" style={{ color: "var(--warn)" }}>Falhou: vê a mensagem em baixo.</span> : null}
      </div>
      {job ? (
        <div className="pre" style={{ whiteSpace: "pre", overflowX: "auto", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12, maxHeight: 420 }}>
          {job.log
            .slice(1)
            .map((l) => l.replace("Corre sem --dry-run para gravar.", "Carrega em \"Gravar estas recolhas\" para gravar."))
            .join("\n") || "…"}
        </div>
      ) : null}
    </div>
  );
}
