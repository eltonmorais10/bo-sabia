import { useState } from "react";
import { api, toast, useData } from "../api";
import { Loading } from "../ui";

// "Páginas": size and growth of the Facebook Page, the Instagram account and the YouTube channel.
// Followers come from content/metrics/accounts.json (npm run accounts:sync, also run by metrics:sync);
// the other numbers are what the posts gained in the period (server: gestor/server/accounts.ts).

type Platform = "facebook" | "instagram" | "youtube";
type Totals = { views: number; likes: number; comments: number; shares: number; saves: number; followersGained: number };
type PlatformRow = {
  platform: Platform; followers: number | null; followersDelta: number | null; followersSince: string | null;
  posts: number; totals: Totals; prevViews: number | null; channelViews?: number | null;
};
type Period = { days: number | null; start: string | null; platforms: PlatformRow[]; top: ({ slug: string; title: string } & Totals)[] };
type Data = {
  today: string;
  collectedAt: Record<Platform, string | null>;
  history: { date: string; platform: Platform; followers: number; source: string }[];
  periods: Record<"7" | "28" | "all", Period>;
};

const META: Record<Platform, { label: string; color: string; unit: string }> = {
  facebook: { label: "Facebook", color: "#1877f2", unit: "seguidores da página" },
  instagram: { label: "Instagram", color: "#d4537e", unit: "seguidores" },
  youtube: { label: "YouTube", color: "#e24b4a", unit: "subscritores" },
};
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n >= 100000 ? `${Math.round(n / 1000)} mil` : n.toLocaleString("pt-PT"));
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toLocaleString("pt-PT")}`;
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-PT", { day: "numeric", month: "short" });

export function Accounts() {
  const { data, error } = useData<Data>("/api/accounts");
  const [key, setKey] = useState<"7" | "28" | "all">("28");
  if (!data) return <Loading error={error} />;
  const p = data.periods[key];
  const sum = (f: keyof Totals) => p.platforms.reduce((s, x) => s + x.totals[f], 0);
  const followers = p.platforms.reduce((s, x) => s + (x.followers ?? 0), 0);
  const fDelta = p.platforms.reduce((s, x) => s + (x.followersDelta ?? 0), 0);
  const prev = p.platforms.every((x) => x.prevViews === null) ? null : p.platforms.reduce((s, x) => s + (x.prevViews ?? 0), 0);
  const views = sum("views");
  const since = p.start ? `desde ${shortDate(p.start)}` : "desde o início";

  const collect = async () => {
    try {
      const j = await api<{ id: string }>("/api/accounts/sync", { body: {} });
      window.dispatchEvent(new CustomEvent("jobs:new", { detail: j.id }));
    } catch (e) {
      toast((e as Error).message, true);
    }
  };

  return (
    <>
      <div className="row between" style={{ flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1>Páginas</h1>
          <p className="sub" style={{ marginBottom: 8 }}>
            Tamanho e crescimento do Facebook, do Instagram e do YouTube. Para cada post, vê{" "}
            <a href="#/metricas">Métricas por post</a>.
          </p>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {(["7", "28", "all"] as const).map((k) => (
            <button key={k} className={`small ${key === k ? "primary" : ""}`} onClick={() => setKey(k)}>
              {k === "all" ? "Tudo" : `${k} dias`}
            </button>
          ))}
          <button className="small" onClick={collect} title="Corre npm run accounts:sync (seguidores e YouTube)">
            Recolher agora
          </button>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", marginBottom: 14 }}>
        <Big label="Seguidores (total)" value={fmt(followers)} note={fDelta ? `${signed(fDelta)} ${since}` : since} good={fDelta > 0} />
        <Big
          label="Visualizações"
          value={fmt(views)}
          note={prev ? `${views >= prev ? "+" : "−"}${Math.round((Math.abs(views - prev) / prev) * 100)}% vs período anterior` : `ganhas ${since}`}
          good={prev !== null && views >= prev}
        />
        <Big label="Gostos" value={fmt(sum("likes"))} note={`ganhos ${since}`} />
        <Big label="Comentários" value={fmt(sum("comments"))} note={`partilhas: ${fmt(sum("shares"))}`} />
      </div>

      <div className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Crescimento de seguidores</h2>
          <span className="faint">
            {(["facebook", "instagram", "youtube"] as Platform[]).map((pl) => (
              <span key={pl} style={{ marginLeft: 10 }}>
                <span style={{ color: META[pl].color }}>●</span> {META[pl].label}
              </span>
            ))}
          </span>
        </div>
        <Chart history={data.history} start={p.start} />
        <p className="faint" style={{ margin: "6px 0 0" }}>
          Os dias antes da primeira recolha vêm do histórico da Meta (cerca de 30 dias). No Instagram são uma estimativa: a Meta só dá os seguidores novos de cada dia, não os que deixaram de seguir.
        </p>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", marginBottom: 14 }}>
        {p.platforms.map((x) => (
          <PlatformCard key={x.platform} row={x} since={since} collectedAt={data.collectedAt[x.platform]} />
        ))}
      </div>

      <div className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Melhores posts {p.days ? `dos últimos ${p.days} dias` : "de sempre"}</h2>
          <a href="#/metricas">Ver métricas por post →</a>
        </div>
        {p.top.length ? (
          <table className="t" style={{ marginTop: 8 }}>
            <thead>
              <tr>
                <th>Post</th>
                <th style={{ textAlign: "right" }}>Visualizações</th>
                <th style={{ textAlign: "right" }}>Gostos</th>
                <th style={{ textAlign: "right" }}>Comentários</th>
                <th style={{ textAlign: "right" }}>Partilhas</th>
                <th style={{ textAlign: "right" }}>Seguidores</th>
              </tr>
            </thead>
            <tbody>
              {p.top.map((r) => (
                <tr key={r.slug}>
                  <td>
                    <a href={`#/metricas?slug=${encodeURIComponent(r.slug)}`}>{r.title}</a>{" "}
                    <a className="faint" href={`#/posts/${encodeURIComponent(r.slug)}`}>
                      post
                    </a>
                  </td>
                  <td style={{ textAlign: "right" }}>{fmt(r.views)}</td>
                  <td style={{ textAlign: "right" }}>{fmt(r.likes)}</td>
                  <td style={{ textAlign: "right" }}>{fmt(r.comments)}</td>
                  <td style={{ textAlign: "right" }}>{fmt(r.shares)}</td>
                  <td style={{ textAlign: "right" }}>{r.followersGained ? signed(r.followersGained) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="faint">Nenhuma recolha neste período.</p>
        )}
        <p className="faint" style={{ margin: "6px 0 0" }}>
          O que cada post ganhou no período, somando as redes. Os seguidores por post só existem no Facebook (o Instagram não os dá por reel).
        </p>
      </div>
    </>
  );
}

function Big({ label, value, note, good }: { label: string; value: string; note: string; good?: boolean }) {
  return (
    <div className="stat">
      <div className="l">{label}</div>
      <div className="v">{value}</div>
      <div className="faint" style={{ color: good ? "var(--ok)" : undefined }}>{note}</div>
    </div>
  );
}

function PlatformCard({ row, since, collectedAt }: { row: PlatformRow; since: string; collectedAt: string | null }) {
  const m = META[row.platform];
  const t = row.totals;
  const lines: [string, string][] =
    row.platform === "youtube"
      ? [["Visualizações", fmt(t.views)], ["Gostos", fmt(t.likes)], ["Comentários", fmt(t.comments)], ["Visualizações do canal", fmt(row.channelViews)], ["Shorts publicados", String(row.posts)]]
      : row.platform === "instagram"
        ? [["Visualizações", fmt(t.views)], ["Gostos", fmt(t.likes)], ["Comentários", fmt(t.comments)], ["Partilhas", fmt(t.shares)], ["Guardados", fmt(t.saves)], ["Publicações", String(row.posts)]]
        : [["Visualizações", fmt(t.views)], ["Gostos", fmt(t.likes)], ["Comentários", fmt(t.comments)], ["Partilhas", fmt(t.shares)], ["Seguidores vindos de posts", t.followersGained ? signed(t.followersGained) : "—"], ["Publicações", String(row.posts)]];
  return (
    <div className="card" style={{ marginBottom: 0, borderTop: `3px solid ${m.color}` }}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>{m.label}</div>
      <div style={{ fontSize: 24, fontWeight: 700 }}>
        {fmt(row.followers)}{" "}
        {row.followersDelta ? (
          <span style={{ fontSize: 13, fontWeight: 500, color: row.followersDelta > 0 ? "var(--ok)" : "var(--err)" }}>{signed(row.followersDelta)}</span>
        ) : null}
      </div>
      <div className="faint" style={{ marginBottom: 8 }}>
        {row.followers === null ? (row.platform === "youtube" ? "sem recolha: o acesso ao YouTube expirou (npm run youtube:auth)" : "sem recolha") : `${m.unit} · ${since}`}
      </div>
      <table style={{ width: "100%", fontSize: 13 }}>
        <tbody>
          {lines.map(([k, v]) => (
            <tr key={k}>
              <td className="muted" style={{ padding: "2px 0" }}>{k}</td>
              <td style={{ textAlign: "right" }}>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {collectedAt ? <div className="faint" style={{ marginTop: 6 }}>última recolha: {shortDate(collectedAt)}</div> : null}
    </div>
  );
}

// One line per network; each with its own scale would hide YouTube's growth, so the axis is shared
// and the latest value is written at the end of each line.
function Chart({ history, start }: { history: Data["history"]; start: string | null }) {
  const pts = history.filter((h) => !start || h.date >= start);
  if (pts.length < 2) return <p className="faint">Ainda não há dias suficientes para o gráfico.</p>;
  const dates = [...new Set(pts.map((h) => h.date))].sort();
  const W = 760, H = 220, L = 44, R = 70, T = 12, B = 24;
  const max = Math.max(...pts.map((h) => h.followers)) * 1.05;
  const x = (d: string) => L + (dates.length === 1 ? 0 : (dates.indexOf(d) / (dates.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round((max * f) / 100) * 100);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Seguidores por rede ao longo do tempo" style={{ marginTop: 8 }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" />
          <text x={L - 6} y={y(t) + 4} fontSize="11" textAnchor="end" fill="var(--faint)">{t.toLocaleString("pt-PT")}</text>
        </g>
      ))}
      {[dates[0]!, dates[Math.floor(dates.length / 2)]!, dates.at(-1)!].map((d, i) => (
        <text key={i} x={x(d)} y={H - 6} fontSize="11" textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} fill="var(--faint)">{shortDate(d)}</text>
      ))}
      {(["facebook", "instagram", "youtube"] as Platform[]).map((pl) => {
        const line = pts.filter((h) => h.platform === pl).sort((a, b) => a.date.localeCompare(b.date));
        if (!line.length) return null;
        const last = line.at(-1)!;
        return (
          <g key={pl}>
            <polyline fill="none" stroke={META[pl].color} strokeWidth="2" points={line.map((h) => `${x(h.date)},${y(h.followers)}`).join(" ")}>
              <title>{META[pl].label}</title>
            </polyline>
            {line.map((h) => (
              <circle key={h.date} cx={x(h.date)} cy={y(h.followers)} r="6" fill="transparent">
                <title>{`${META[pl].label} · ${shortDate(h.date)}: ${h.followers.toLocaleString("pt-PT")}${h.source === "derivado" ? " (estimativa)" : ""}`}</title>
              </circle>
            ))}
            <text x={x(last.date) + 6} y={y(last.followers) + 4} fontSize="12" fontWeight="600" fill={META[pl].color}>{last.followers.toLocaleString("pt-PT")}</text>
          </g>
        );
      })}
    </svg>
  );
}
