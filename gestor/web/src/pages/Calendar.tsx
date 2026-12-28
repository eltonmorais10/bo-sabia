import { useState } from "react";
import { api, fmtDate, toast, useData } from "../api";
import { Loading, Pill } from "../ui";

// content/calendar.yaml: dates enter with an opened, quoted source and stay unverified until Elton checks them.
export function CalendarPage() {
  const { data, error, setData } = useData<any[]>("/api/calendar");
  const [only, setOnly] = useState(false);
  const [q, setQ] = useState("");
  if (!data) return <Loading error={error} />;
  const list = data.filter((d) => (!only || !d.verified) && (!q || JSON.stringify(d).toLowerCase().includes(q.toLowerCase())));
  const verify = async (id: string) => {
    try {
      setData(await api(`/api/calendar/${id}/verify`, { body: {} }));
      toast("Data confirmada");
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <>
      <h1>Datas de Cabo Verde</h1>
      <p className="sub">
        {data.length} datas · {data.filter((d) => !d.verified).length} por confirmar. As de prioridade alta têm de ter post nesse dia.
      </p>
      <div className="card">
        <div className="row" style={{ marginBottom: 8 }}>
          <input placeholder="Procurar" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} />
          <label className="f inline small" style={{ gap: 6 }}>
            <input type="checkbox" style={{ width: "auto" }} checked={only} onChange={(e) => setOnly(e.target.checked)} /> só por confirmar
          </label>
        </div>
        {list.map((d) => (
          <div className="list-row" key={d.id} style={{ alignItems: "flex-start" }}>
            <div style={{ width: 110 }}>
              <strong>{fmtDate(d.next)}</strong>
              <div className="faint">daqui a {d.days} dia(s)</div>
            </div>
            <div className="grow">
              <div>
                <strong>{d.title}</strong> {d.year ? <span className="faint">({d.year})</span> : null}
              </div>
              <div className="faint">
                {d.type}
                {d.island ? ` · ${d.island}` : ""}
              </div>
              <div className="small muted">
                <a href={d.source.url} target="_blank" rel="noreferrer">
                  {d.source.title}
                </a>{" "}
                ({d.source.publisher}): “{d.source.quote}”
              </div>
              {d.note ? <div className="small" style={{ color: "var(--warn)" }}>{d.note}</div> : null}
            </div>
            {d.priority === "high" ? <Pill s="warn">prioridade</Pill> : null}
            {d.verified ? (
              <Pill s="ok">confirmada</Pill>
            ) : (
              <button className="small" onClick={() => verify(d.id)}>
                Confirmar
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
