import { useState } from "react";
import { api, runScript, toast, useData } from "../api";
import { Field, Loading, Pill } from "../ui";

export function Sources() {
  const { data, error, reload } = useData<any>("/api/sources");
  const consts = useData<any>("/api/constants").data;
  const [q, setQ] = useState("");
  const [tema, setTema] = useState("");
  const [up, setUp] = useState({ folder: "", title: "", pages: "", type: "institucional-cv", tema: "" });
  const [files, setFiles] = useState<FileList | null>(null);
  if (!data || !consts) return <Loading error={error} />;

  const upload = async () => {
    if (!up.folder || !files?.length) return toast("Escolhe a pasta do tema e o ficheiro", true);
    try {
      for (const f of Array.from(files)) {
        const qs = new URLSearchParams({ name: f.name, ...(up.title && { title: up.title }), ...(up.pages && { pages: up.pages }), ...(up.type && { type: up.type }), ...(up.tema && { tema: up.tema }) });
        await api(`/api/sources/${up.folder}/upload?${qs}`, { raw: await f.arrayBuffer() });
      }
      toast(`${files.length} ficheiro(s) guardado(s) em content/sources/${up.folder}/`);
      setFiles(null);
      reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const used = data.used.filter((s: any) => !q || JSON.stringify(s).toLowerCase().includes(q.toLowerCase()));
  const byType = data.used.reduce((m: Record<string, number>, s: any) => ((m[s.type ?? "sem tipo"] = (m[s.type ?? "sem tipo"] ?? 0) + 1), m), {});
  return (
    <>
      <h1>Fontes</h1>
      <p className="sub">Os documentos guardados em content/sources/ vêm antes da web (regra 15). Um documento "a guardar" ainda não se cita.</p>

      <div className="card row">
        <input placeholder="Tema, ex.: aeroporto do sal" value={tema} onChange={(e) => setTema(e.target.value)} style={{ maxWidth: 320 }} />
        <button disabled={!tema.trim()} onClick={() => runScript("sources", [tema], `Fontes: ${tema}`)}>
          Procurar documentos e correções do tema
        </button>
      </div>

      <div className="grid g2" style={{ alignItems: "start" }}>
        <div>
          {data.indexes.map((s: any) => (
            <div className="card" key={s.folder}>
              <div className="row between">
                <h2>{s.tema}</h2>
                <span className="faint mono">content/sources/{s.folder}/</span>
              </div>
              <div className="faint" style={{ marginBottom: 8 }}>
                palavras-chave: {s.keywords.join(", ") || "—"}
              </div>
              {s.documents.map((d: any, k: number) => (
                <div className="list-row" key={k} style={{ alignItems: "flex-start" }}>
                  <Pill s={d.file ? "ok" : "warn"}>{d.status ?? (d.file ? "guardado" : "a guardar")}</Pill>
                  <div className="grow">
                    <strong>{d.title}</strong>
                    <div className="faint">{[d.publisher, d.year, d.type, d.pages && `pp. ${d.pages}`].filter(Boolean).join(" · ")}</div>
                    {d.supports ? <div className="small muted">confirma: {d.supports}</div> : null}
                    {d.file
                      ? String(d.file)
                          .split(",")
                          .map((f: string) => (
                            <a key={f} className="small" style={{ marginRight: 8 }} href={`/media/content/sources/${s.folder}/${f.trim()}`} target="_blank" rel="noreferrer">
                              {f.trim()}
                            </a>
                          ))
                      : null}
                  </div>
                  {!d.file ? (
                    <button className="small" onClick={() => setUp({ ...up, folder: s.folder, title: d.title, type: d.type ?? up.type })}>
                      Carregar
                    </button>
                  ) : null}
                </div>
              ))}
              {s.files.filter((f: string) => !s.documents.some((d: any) => String(d.file ?? "").includes(f))).length ? (
                <div className="faint" style={{ marginTop: 6 }}>
                  Ficheiros sem entrada no index.yaml: {s.files.filter((f: string) => !s.documents.some((d: any) => String(d.file ?? "").includes(f))).join(", ")}
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <div className="card stack">
          <h2>Carregar documento</h2>
          <div className="grid g2">
            <Field label="Pasta do tema" hint="uma existente ou uma nova (ex.: uniao-iberica)">
              <input list="folders" value={up.folder} onChange={(e) => setUp({ ...up, folder: e.target.value })} />
              <datalist id="folders">
                {data.indexes.map((s: any) => (
                  <option key={s.folder} value={s.folder} />
                ))}
              </datalist>
            </Field>
            <Field label="Tema (só para pastas novas)">
              <input value={up.tema} onChange={(e) => setUp({ ...up, tema: e.target.value })} />
            </Field>
          </div>
          <Field label="Título do documento" hint="se já existir no index.yaml, o ficheiro fica ligado a ele">
            <input value={up.title} onChange={(e) => setUp({ ...up, title: e.target.value })} />
          </Field>
          <div className="grid g2">
            <Field label="Páginas">
              <input placeholder="12–15" value={up.pages} onChange={(e) => setUp({ ...up, pages: e.target.value })} />
            </Field>
            <Field label="Tipo">
              <select value={up.type} onChange={(e) => setUp({ ...up, type: e.target.value })}>
                {consts.sourceTypes.map((t: string) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
          </div>
          <input type="file" multiple accept=".pdf,image/*,.txt" onChange={(e) => setFiles(e.target.files)} />
          <div>
            <button className="primary" onClick={upload}>
              Guardar em content/sources/
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="row between">
          <h2>Fontes usadas nos posts ({data.used.length})</h2>
          <div className="row">
            {Object.entries(byType).map(([t, n]) => (
              <Pill key={t} s={t === "institucional-cv" ? "ok" : t === "sem tipo" ? "warn" : "neutral"}>
                {t}: {String(n)}
              </Pill>
            ))}
          </div>
        </div>
        <input placeholder="Procurar" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 280, margin: "6px 0" }} />
        <table className="t">
          <thead>
            <tr>
              <th>Fonte</th>
              <th>Tipo</th>
              <th>Post</th>
              <th>Factos</th>
            </tr>
          </thead>
          <tbody>
            {used.map((s: any, k: number) => (
              <tr key={k}>
                <td>
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {s.title}
                  </a>
                  <div className="faint">
                    {s.author}
                    {s.year ? ` (${s.year})` : ""}
                    {s.publisher ? ` · ${s.publisher}` : ""}
                  </div>
                </td>
                <td>{s.type ? <Pill s={s.type === "institucional-cv" ? "ok" : "neutral"}>{s.type}</Pill> : <Pill s="warn">sem tipo</Pill>}</td>
                <td>
                  <a href={`#/posts/${s.slug}`}>{s.slug}</a>
                </td>
                <td>{s.facts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
