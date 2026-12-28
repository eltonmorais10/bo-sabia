import { useState } from "react";
import { runClaude, runScript, toast, useData } from "../api";
import { Field, Loading, Pill } from "../ui";

export function Ideas() {
  const { data, error } = useData<any[]>("/api/ideas");
  const consts = useData<any>("/api/constants").data;
  const posts = useData<any[]>("/api/posts").data;
  const hasPost = (slug?: string) => !!slug && !!posts?.some((p) => p.slug === slug);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("idea");
  const [island, setIsland] = useState("");
  const [form, setForm] = useState({ text: "", from: "", island: "", category: "" });
  if (!data || !consts) return <Loading error={error} />;
  const list = data
    .filter((i) => !status || i.status === status)
    .filter((i) => !island || i.island === island)
    .filter((i) => !q || JSON.stringify(i).toLowerCase().includes(q.toLowerCase()))
    .reverse();
  const add = () => {
    if (!form.text.trim()) return toast("Escreve a ideia primeiro", true);
    const args = ["idea", form.text];
    if (form.from) args.push(`--from=${form.from}`);
    if (form.island) args.push(`--island=${form.island}`);
    if (form.category) args.push(`--category=${form.category}`);
    runScript("plan:set", args, "Guardar ideia");
    setForm({ text: "", from: "", island: "", category: "" });
  };
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  return (
    <>
      <h1>Ideias</h1>
      <p className="sub">O backlog e o índice dos posts feitos (content/ideas.yaml). As ideias são pistas: os factos verificam-se quando entram num plano.</p>

      <div className="card stack">
        <h2>Nova ideia</h2>
        <textarea rows={3} placeholder="Ex.: Quando Cabo Verde foi espanhol: a União Ibérica (1580–1640)…" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
        <div className="grid g3">
          <Field label="De onde veio">
            <input placeholder="comentário no Facebook" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} />
          </Field>
          <Field label="Ilha">
            <select value={form.island} onChange={(e) => setForm({ ...form, island: e.target.value })}>
              <option value="">—</option>
              {consts.islands.map((i: string) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </Field>
          <Field label="Categoria">
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">—</option>
              {consts.categories.map((i: string) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="row">
          <button className="primary" onClick={add}>
            Guardar ideia
          </button>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 8 }}>
          <input placeholder="Procurar" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} />
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: 180 }}>
            <option value="">todos os estados</option>
            {["idea", "researching", "scripted", "produced", "published"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select value={island} onChange={(e) => setIsland(e.target.value)} style={{ maxWidth: 180 }}>
            <option value="">todas as ilhas</option>
            {consts.islands.map((i: string) => (
              <option key={i}>{i}</option>
            ))}
          </select>
          <span className="faint">{list.length} resultado(s)</span>
        </div>
        {list.map((i, k) => (
          <div className="list-row" key={k} style={{ alignItems: "flex-start" }}>
            <Pill s={i.status} />
            <div className="grow">
              <div style={{ fontWeight: 600 }}>{i.title.length > 140 ? i.title.slice(0, 140) + "…" : i.title}</div>
              <div className="faint">
                {[i.island, i.category, i.era, i.year, i.from && `de: ${i.from}`, i.addedAt && `em ${i.addedAt}`].filter(Boolean).join(" · ")}
              </div>
              {i.notes ? <div className="small muted">{i.notes}</div> : null}
              {i.title.length > 140 ? <details className="small muted"><summary>texto completo</summary>{i.title}</details> : null}
            </div>
            {hasPost(i.slug) ? (
              <a className="btn small" href={`#/posts/${i.slug}`}>
                Abrir post
              </a>
            ) : (
              <button
                className="small claude"
                onClick={() =>
                  runClaude(
                    `/plan ${tomorrow} 1\n\nUsa como candidato principal esta ideia do backlog (content/ideas.yaml), se passar na verificação de fontes e imagens: "${i.title.slice(0, 600).replace(/"/g, "'")}"`,
                    { label: `Planear a ideia: ${i.title.slice(0, 50)}` },
                  )
                }
              >
                Propor no plano
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
