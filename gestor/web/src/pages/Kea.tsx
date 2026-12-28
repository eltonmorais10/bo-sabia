import { useEffect, useState } from "react";
import { api, runClaude, toast, useData } from "../api";
import { Empty, Loading, Pill } from "../ui";

type Entry = { key: string; kind: string; where: string; slug?: string; planId?: string; kea: string; pt: string; extra?: { kea: string; pt: string } };

// Every Kriolu text still marked as draft. "Marcar revisto" is the only way it becomes reviewed.
export function Kea({ onChange }: { onChange: () => void }) {
  const { data, error, setData } = useData<Entry[]>("/api/kea");
  if (!data) return <Loading error={error} />;
  return (
    <>
      <h1>Revisão do crioulo</h1>
      <p className="sub">
        Todo o crioulo que ainda é rascunho, com o português ao lado. Só o teu clique em "Marcar revisto" o dá como revisto; nem a interface nem o Claude o fazem.
      </p>
      {!data.length ? <Empty>Nada por rever.</Empty> : null}
      {data.map((e) => (
        <KeaCard
          key={e.key}
          e={e}
          onSaved={(list) => {
            setData(list);
            onChange();
          }}
        />
      ))}
    </>
  );
}

function KeaCard({ e, onSaved }: { e: Entry; onSaved: (l: Entry[]) => void }) {
  const [kea, setKea] = useState(e.kea);
  const [extra, setExtra] = useState(e.extra?.kea ?? "");
  useEffect(() => {
    setKea(e.kea);
    setExtra(e.extra?.kea ?? "");
  }, [e.key, e.kea, e.extra?.kea]);
  const save = async (reviewed: boolean) => {
    try {
      const list = await api<Entry[]>(`/api/kea/${encodeURIComponent(e.key)}`, { method: "PUT", body: { kea, extraKea: e.extra ? extra : undefined, reviewed } });
      toast(reviewed ? "Marcado como revisto" : "Guardado (continua por rever)");
      onSaved(list);
    } catch (err) {
      toast((err as Error).message, true);
    }
  };
  const suggest = () =>
    runClaude(
      `Revê o crioulo de São Vicente (rascunho) deste texto e propõe uma versão mais natural, sem mudar os factos nem marcar nada como revisto. Não alteres ficheiros: responde só com a proposta e as diferenças explicadas.\n\nPortuguês:\n${e.pt}\n\nCrioulo atual:\n${kea}`,
      { label: `Sugestão de crioulo: ${e.where.slice(0, 40)}` },
    );
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 8 }}>
        <div className="row">
          <Pill s="warn">{e.kind}</Pill>
          <strong>{e.where}</strong>
        </div>
        {e.slug ? (
          <a className="small" href={`#/posts/${e.slug}`}>
            abrir o post
          </a>
        ) : (
          <a className="small" href="#/plano">
            abrir o plano
          </a>
        )}
      </div>
      <div className="side-by-side">
        <div className="stack">
          <span className="faint">Crioulo (kea)</span>
          <textarea rows={Math.min(14, Math.max(4, Math.ceil(kea.length / 70)))} value={kea} onChange={(ev) => setKea(ev.target.value)} />
          {e.extra ? (
            <>
              <span className="faint">{e.kind === "Descrição" ? "Pergunta final (kea)" : "Convite final (kea)"}</span>
              <textarea rows={3} value={extra} onChange={(ev) => setExtra(ev.target.value)} />
            </>
          ) : null}
        </div>
        <div className="stack">
          <span className="faint">Português</span>
          <div className="pre">{e.pt}</div>
          {e.extra ? <div className="pre">{e.extra.pt}</div> : null}
        </div>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button onClick={() => save(false)}>Guardar</button>
        <button className="primary" onClick={() => save(true)}>
          Guardar e marcar revisto
        </button>
        <button className="claude" onClick={suggest}>
          Pedir sugestão ao Claude
        </button>
      </div>
    </div>
  );
}
