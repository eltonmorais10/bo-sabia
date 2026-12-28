import { useState } from "react";
import { api, toast, useData } from "../api";
import { Field, Loading, Pill } from "../ui";

export function Posts() {
  const { data, error } = useData<any[]>("/api/posts");
  const [q, setQ] = useState("");
  const [form, setForm] = useState({ slug: "", title: "", format: "story" });
  if (!data) return <Loading error={error} />;
  const list = data.filter((p) => !q || `${p.title} ${p.slug} ${p.island} ${p.category}`.toLowerCase().includes(q.toLowerCase()));
  const create = async () => {
    try {
      await api("/api/posts", { body: form });
      location.hash = `#/posts/${form.slug}`;
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <>
      <h1>Posts</h1>
      <p className="sub">Todos os posts em content/posts/, com o estado do validador e do que já foi gerado.</p>
      <div className="card">
        <div className="row" style={{ marginBottom: 6 }}>
          <input placeholder="Procurar" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 280 }} />
        </div>
        <table className="t">
          <thead>
            <tr>
              <th></th>
              <th>Post</th>
              <th>Formato</th>
              <th>Estado</th>
              <th>Validador</th>
              <th>Gerado</th>
              <th>Crioulo</th>
              <th>Métricas</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.slug} style={{ cursor: "pointer" }} onClick={() => (location.hash = `#/posts/${p.slug}`)}>
                <td>{p.thumb ? <img className="thumb" src={p.thumb} alt="" style={{ width: 40, height: 40 }} /> : null}</td>
                <td>
                  <strong>{p.title}</strong>
                  <div className="faint">
                    {p.slug}
                    {p.island ? ` · ${p.island}` : ""}
                    {p.category ? ` · ${p.category}` : ""}
                  </div>
                </td>
                <td>
                  {p.format}
                  {p.seconds ? <div className="faint">{Math.round(p.seconds * 10) / 10} s</div> : null}
                </td>
                <td>
                  <Pill s={p.status} />
                </td>
                <td>
                  {p.error ? <Pill s="err">json inválido</Pill> : p.errors ? <Pill s="err">{p.errors} erro(s)</Pill> : <Pill s="ok">ok</Pill>}
                  {p.warnings ? <div className="faint">{p.warnings} aviso(s)</div> : null}
                </td>
                <td className="small">
                  {p.outputs?.video ? "vídeo · " : ""}
                  {p.outputs?.cover ? "capa · " : ""}
                  {p.outputs?.slides ? `${p.outputs.slides} slides · ` : ""}
                  {p.outputs?.caption ? "descrição" : <span className="faint">sem descrição</span>}
                </td>
                <td>
                  {p.keaReviewed ? <Pill s="ok">revisto</Pill> : <Pill s="warn">por rever</Pill>}
                  {p.fbKeaReviewed === false ? <div className="faint">Facebook por rever</div> : null}
                </td>
                <td className="small">{p.metrics?.count ? `${p.metrics.count} recolha(s)` : <span className="faint">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card stack">
        <h2>Post novo (vazio)</h2>
        <p className="faint" style={{ margin: 0 }}>
          Para um post do plano, usa "Produzir com Claude" no Plano: ele investiga, escreve e gera tudo. Aqui crias só a estrutura, para escreveres à mão.
        </p>
        <div className="grid g3">
          <Field label="Slug (curto, com o ano)">
            <input placeholder="cesaria-evora-1941" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </Field>
          <Field label="Título">
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label="Formato">
            <select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>
              <option value="story">story (30–45 s)</option>
              <option value="short">short (10–15 s)</option>
              <option value="carousel">carrossel</option>
            </select>
          </Field>
        </div>
        <div>
          <button className="primary" disabled={!form.slug || !form.title} onClick={create}>
            Criar
          </button>
        </div>
      </div>
    </>
  );
}
