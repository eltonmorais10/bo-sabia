import { useState } from "react";
import { api, toast, useData } from "../api";
import { Field, Loading, Text } from "../ui";

const EMPTY = { date: new Date().toISOString().slice(0, 10), title: "", posts: "", temas: "", errado: "", causa: "", fonte: "", mudou: "" };

// Rule 19: every correction made after publishing goes to corrections.md and to the post's corrections[].
export function Corrections() {
  const { data, error, setData } = useData<any>("/api/corrections");
  const posts = useData<any[]>("/api/posts").data;
  const [f, setF] = useState(EMPTY);
  if (!data) return <Loading error={error} />;
  const save = async () => {
    try {
      setData(await api("/api/corrections", { body: f }));
      setF(EMPTY);
      toast("Correção registada");
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const set = (k: keyof typeof EMPTY) => (v: string) => setF({ ...f, [k]: v });
  return (
    <>
      <h1>Correções</h1>
      <p className="sub">content/corrections.md. O /plan, o /produce e o validador leem este registo: um tema corrigido só se trata na versão corrigida.</p>
      {data.list.map((c: any, k: number) => (
        <div className="card" key={k}>
          <div className="row between">
            <h2>{c.title}</h2>
            <span className="faint">{c.date}</span>
          </div>
          <div className="small" style={{ marginBottom: 6 }}>
            posts:{" "}
            {c.posts.map((p: string) => (
              <a key={p} href={`#/posts/${p}`} style={{ marginRight: 6 }}>
                {p}
              </a>
            ))}
            · temas: {c.topics.join(", ")}
          </div>
          <table className="t">
            <tbody>
              {["errado", "causa", "fonte", "mudou"].map((k) => (
                <tr key={k}>
                  <td style={{ width: 80 }} className="muted">
                    {k}
                  </td>
                  <td>{c.fields[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      <div className="card stack">
        <h2>Registar uma correção</h2>
        <div className="grid g3">
          <Field label="Data">
            <input type="date" value={f.date} onChange={(e) => set("date")(e.target.value)} />
          </Field>
          <div style={{ gridColumn: "span 2" }}>
            <Field label="Título (o que estava errado, numa frase)">
              <input value={f.title} onChange={(e) => set("title")(e.target.value)} />
            </Field>
          </div>
          <Field label="Posts (slugs, separados por vírgulas)">
            <input list="slugs" value={f.posts} onChange={(e) => set("posts")(e.target.value)} />
            <datalist id="slugs">
              {posts?.map((p) => (
                <option key={p.slug} value={p.slug} />
              ))}
            </datalist>
          </Field>
          <div style={{ gridColumn: "span 2" }}>
            <Field label="Temas (palavras que o /plan deve reconhecer, separadas por vírgulas)">
              <input value={f.temas} onChange={(e) => set("temas")(e.target.value)} />
            </Field>
          </div>
        </div>
        <Field label="O que estava errado">
          <Text value={f.errado} onChange={set("errado")} />
        </Field>
        <Field label="Causa">
          <Text value={f.causa} onChange={set("causa")} />
        </Field>
        <Field label="Fonte da correção" hint="sem nomes nem citações de seguidores sem autorização">
          <Text value={f.fonte} onChange={set("fonte")} />
        </Field>
        <Field label="O que mudou">
          <Text value={f.mudou} onChange={set("mudou")} />
        </Field>
        <div>
          <button className="primary" onClick={save}>
            Registar correção
          </button>
        </div>
      </div>
    </>
  );
}
