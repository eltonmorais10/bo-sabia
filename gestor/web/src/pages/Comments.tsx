import { useEffect, useMemo, useState } from "react";
import { api, toast, useData, type Job } from "../api";
import { Empty, Loading, Pill } from "../ui";

type Reply = { text: string; by: "claude" | "elton"; draftedAt: string; approvedAt?: string; publishedAt?: string; publishedId?: string; error?: string };
type C = {
  id: string; parent: string | null; author: string | null; fromPage?: boolean; time: string; likes?: number; text: string;
  platform: "facebook" | "instagram"; publication: string; status: string; reply?: Reply; flags?: string[]; note?: string; gone?: boolean;
};
type PostComments = { slug: string; title: string; syncedAt?: string; publications: { platform: string; kind: string; id: string; permalink?: string }[]; comments: C[] };

const STATUS: Record<string, [string, string]> = {
  novo: ["por responder", "warn"],
  rascunho: ["rascunho", "proposed"],
  publicado: ["publicado", "ok"],
  respondido: ["já respondido", "neutral"],
  ignorado: ["ignorado", "neutral"],
  pagina: ["da página", "neutral"],
};
const FILTERS = [
  ["tratar", "Por tratar (novos e rascunhos)"],
  ["rascunho", "Rascunhos"],
  ["novo", "Sem rascunho"],
  ["publicado", "Publicados"],
  ["ignorado", "Ignorados"],
  ["respondido", "Já respondidos fora daqui"],
  ["todos", "Todos"],
] as const;
const when = (t: string) => new Date(t).toLocaleString("pt-PT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Followers' comments from Facebook and Instagram, with Claude's draft replies. Nothing goes out
// without the "Aprovar e publicar" click, one reply at a time.
export function Comments() {
  const { data, error, reload } = useData<PostComments[]>("/api/comments");
  const [filter, setFilter] = useState<string>("tratar");
  const [days, setDays] = useState("7");
  const [net, setNet] = useState("");
  const start = async (p: Promise<Job>, msg: string) => {
    try {
      await p;
      toast(msg);
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const cutoff = days ? new Date(Date.now() - Number(days) * 86400000).toISOString() : "";
  const groups = useMemo(
    () =>
      (data ?? [])
        .map((p) => ({
          ...p,
          shown: p.comments.filter((c) => {
            if (c.fromPage || c.status === "pagina") return false;
            if (net && c.platform !== net) return false;
            if (filter === "tratar" ? !["novo", "rascunho"].includes(c.status) || c.gone : filter !== "todos" && c.status !== filter) return false;
            // Age filter only for what still needs work; published and ignored stay visible.
            return !["novo", "rascunho"].includes(c.status) || new Date(c.time).toISOString() >= cutoff;
          }),
        }))
        .filter((p) => p.shown.length)
        .sort((a, b) => (b.shown.at(-1)?.time ?? "").localeCompare(a.shown.at(-1)?.time ?? "")),
    [data, filter, cutoff, net],
  );
  if (!data) return <Loading error={error} />;
  const all = data.flatMap((p) => p.comments.filter((c) => !c.gone));
  const count = (s: string) => all.filter((c) => c.status === s).length;
  const synced = data.map((p) => p.syncedAt ?? "").sort().at(-1);
  return (
    <>
      <h1>Comentários</h1>
      <p className="sub">
        Comentários do Facebook e do Instagram (content/comments/, fora do git). O Claude escreve rascunhos; nada é publicado sem o teu clique em "Aprovar e
        publicar", uma resposta de cada vez. Correções, ideias e testemunhos ficam assinalados para verificar, nunca mudam os posts sozinhos.
      </p>
      <div className="row" style={{ marginBottom: 14 }}>
        <button onClick={() => start(api("/api/comments/sync", { body: {} }), "A recolher comentários")}>Recolher comentários</button>
        <button className="claude" onClick={() => start(api("/api/comments/draft", { body: {} }), "O Claude está a escrever rascunhos (últimos 7 dias)")}>
          Gerar rascunhos (últimos 7 dias)
        </button>
        <span className="faint">
          {count("novo")} por responder · {count("rascunho")} rascunhos · {count("publicado")} publicados
          {synced ? ` · recolhidos ${when(synced)}` : ""}
        </span>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: "auto" }}>
          {FILTERS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select value={days} onChange={(e) => setDays(e.target.value)} style={{ width: "auto" }}>
          <option value="3">últimos 3 dias</option>
          <option value="7">últimos 7 dias</option>
          <option value="30">últimos 30 dias</option>
          <option value="">desde sempre</option>
        </select>
        <select value={net} onChange={(e) => setNet(e.target.value)} style={{ width: "auto" }}>
          <option value="">Facebook e Instagram</option>
          <option value="facebook">Facebook</option>
          <option value="instagram">Instagram</option>
        </select>
      </div>
      {!data.length ? <Empty>Ainda não há comentários recolhidos: carrega em "Recolher comentários".</Empty> : null}
      {data.length && !groups.length ? <Empty>Nada neste filtro.</Empty> : null}
      {groups.map((p) => (
        <div className="card" key={p.slug}>
          <div className="row between" style={{ marginBottom: 8 }}>
            <div className="row">
              <h2 style={{ margin: 0 }}>{p.title}</h2>
              <a className="small" href={`#/posts/${p.slug}`}>
                abrir o post
              </a>
              {p.publications.map((pub) =>
                pub.permalink ? (
                  <a key={pub.id} className="small" href={pub.permalink} target="_blank" rel="noreferrer">
                    {pub.platform} ↗
                  </a>
                ) : null,
              )}
            </div>
            <button className="claude small" onClick={() => start(api("/api/comments/draft", { body: { slug: p.slug } }), `Rascunhos para ${p.title}`)}>
              Gerar rascunhos deste post
            </button>
          </div>
          {p.shown.map((c) => (
            <CommentRow key={c.id} slug={p.slug} c={c} parent={c.parent ? p.comments.find((x) => x.id === c.parent) : undefined} onChange={reload} />
          ))}
        </div>
      ))}
    </>
  );
}

function CommentRow({ slug, c, parent, onChange }: { slug: string; c: C; parent?: C; onChange: () => void }) {
  const [text, setText] = useState(c.reply?.text ?? "");
  const [busy, setBusy] = useState(false);
  useEffect(() => setText(c.reply?.text ?? ""), [c.reply?.text]);
  const [label, tone] = STATUS[c.status] ?? [c.status, "neutral"];
  const open = c.status === "novo" || c.status === "rascunho";
  const call = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast(msg);
      onChange();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const base = `/api/comments/${slug}/${encodeURIComponent(c.id)}`;
  const publish = () => {
    const where = c.platform === "facebook" ? "no Facebook, como a página" : "no Instagram, como a conta";
    if (!window.confirm(`Publicar esta resposta ${where}?\n\n${text.trim()}`)) return;
    call(() => api(`${base}/publish`, { body: { text } }), "A publicar a resposta");
  };
  return (
    <div className="list-row" style={{ alignItems: "flex-start" }}>
      <div className="stack grow">
        <div className="row">
          <Pill s={tone}>{label}</Pill>
          <Pill s="neutral">{c.platform}</Pill>
          <span className="faint">
            {when(c.time)} · {c.author ?? "autor sem nome (API)"}
            {c.likes ? ` · ${c.likes} ♥` : ""}
          </span>
          {c.flags?.map((f) => (
            <Pill key={f} s={f === "insulto" ? "err" : "idea"}>
              {f}
            </Pill>
          ))}
          {c.gone ? <Pill s="err">já não existe na rede</Pill> : null}
        </div>
        {parent ? <div className="faint">↳ em resposta a: {parent.fromPage ? "Bô Sabia" : parent.author ?? "?"}: {parent.text.slice(0, 160)}</div> : null}
        <div style={{ whiteSpace: "pre-wrap" }}>{c.text}</div>
        {c.note ? <div className="small muted">Nota: {c.note}</div> : null}
        {open ? (
          <>
            <textarea rows={Math.min(6, Math.max(2, Math.ceil(text.length / 90)))} value={text} placeholder="Resposta (ou carrega em Gerar)" onChange={(e) => setText(e.target.value)} />
            {c.reply ? (
              <span className="faint">
                rascunho {c.reply.by === "claude" ? "do Claude" : "teu"} · {when(c.reply.draftedAt)} · {text.trim().length} caracteres
              </span>
            ) : null}
            {c.reply?.error ? <div className="pill p-err">Falhou a publicar: {c.reply.error}</div> : null}
            <div className="row">
              <button className="primary" disabled={busy || !text.trim() || c.gone} onClick={publish}>
                Aprovar e publicar
              </button>
              <button disabled={busy || !text.trim() || text.trim() === c.reply?.text} onClick={() => call(() => api(base, { method: "PUT", body: { text } }), "Rascunho guardado")}>
                Guardar
              </button>
              <button className="claude" disabled={busy} onClick={() => call(() => api("/api/comments/draft", { body: { slug, id: c.id } }), "O Claude está a escrever")}>
                {c.reply ? "Gerar outra" : "Gerar"}
              </button>
              <button className="ghost" disabled={busy} onClick={() => call(() => api(`${base}/ignore`, { body: { ignored: true } }), "Ignorado")}>
                Ignorar
              </button>
            </div>
          </>
        ) : null}
        {c.status === "publicado" && c.reply ? (
          <div className="pre small">
            Resposta publicada a {when(c.reply.publishedAt!)}: {c.reply.text}
          </div>
        ) : null}
        {c.status === "ignorado" ? (
          <div>
            <button className="small" onClick={() => call(() => api(`${base}/ignore`, { body: { ignored: false } }), "Voltou para a lista")}>
              Desfazer ignorar
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
