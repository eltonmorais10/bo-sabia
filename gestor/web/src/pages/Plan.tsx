import { useMemo, useState } from "react";
import { fmtDate, runClaude, runScript, toast, useData } from "../api";
import { Drawer, Field, Issues, Loading, Pill } from "../ui";
import { produceManualPrompt } from "./Today";

const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const monday = (d: string) => {
  const x = new Date(`${d}T12:00:00Z`);
  return addDays(d, -((x.getUTCDay() + 6) % 7));
};

export function Plan() {
  const { data, error } = useData<any>("/api/plan");
  const today = new Date().toISOString().slice(0, 10);
  const [week, setWeek] = useState(monday(today));
  const [sel, setSel] = useState<string[]>([]);
  const [open, setOpen] = useState<any>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [planStart, setPlanStart] = useState(addDays(today, 1));
  const [planDays, setPlanDays] = useState(7);
  const [showRejected, setShowRejected] = useState(false);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week]);
  if (!data) return <Loading error={error} />;
  const items = data.items.filter((i: any) => showRejected || i.status !== "rejected");
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const proposedSel = sel.filter((id) => data.items.find((i: any) => i.id === id)?.status === "proposed");
  const move = (id: string, date: string) => runScript("plan:set", ["move", id, date], `Mudar ${id} para ${date}`);
  const checks = data.checks.filter((c: any) => c.issues.length);

  return (
    <>
      <div className="row between">
        <div>
          <h1>Plano</h1>
          <p className="sub">
            {data.approvedAhead} aprovado(s) daqui para a frente (mínimo {data.minApproved}). Arrasta um cartão para outro dia para o mudar.
          </p>
        </div>
        <div className="row">
          <button onClick={() => setWeek(addDays(week, -7))}>← Semana</button>
          <button onClick={() => setWeek(monday(today))}>Hoje</button>
          <button onClick={() => setWeek(addDays(week, 7))}>Semana →</button>
        </div>
      </div>

      <div className="grid g7" style={{ marginBottom: 14 }}>
        {days.map((d) => (
          <div
            key={d}
            className={`day ${d === today ? "today" : ""} ${over === d ? "over" : ""}`}
            onDragOver={(e) => (e.preventDefault(), setOver(d))}
            onDragLeave={() => setOver(null)}
            onDrop={() => {
              setOver(null);
              const it = data.items.find((i: any) => i.id === drag);
              if (drag && it && it.date !== d) move(drag, d);
              setDrag(null);
            }}
          >
            <h4>{fmtDate(d)}</h4>
            {items
              .filter((i: any) => i.date === d)
              .map((i: any) => (
                <div
                  key={i.id}
                  className={`item ${drag === i.id ? "drag" : ""}`}
                  draggable={i.status !== "published"}
                  onDragStart={() => setDrag(i.id)}
                  onClick={() => setOpen(i)}
                >
                  <div className="row between" style={{ gap: 4 }}>
                    <Pill s={i.status} />
                    {i.status === "proposed" ? (
                      <input type="checkbox" style={{ width: "auto" }} checked={sel.includes(i.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(i.id)} aria-label="selecionar" />
                    ) : null}
                  </div>
                  <div style={{ marginTop: 4, fontWeight: 600 }}>{i.title}</div>
                  <div className="faint">
                    {i.format} · {i.island}
                  </div>
                </div>
              ))}
          </div>
        ))}
      </div>

      <div className="card row between">
        <div className="row">
          <button className="primary" disabled={!proposedSel.length} onClick={() => (runScript("plan:set", ["approve", ...proposedSel], `Aprovar ${proposedSel.join(", ")}`), setSel([]))}>
            Aprovar selecionados ({proposedSel.length})
          </button>
          <button
            onClick={() => {
              const ids = data.items.filter((i: any) => i.status === "proposed" && days.includes(i.date)).map((i: any) => i.id);
              if (!ids.length) return toast("Não há propostas nesta semana", true);
              setSel(ids);
            }}
          >
            Selecionar as propostas da semana
          </button>
          <label className="f inline small" style={{ gap: 6 }}>
            <input type="checkbox" style={{ width: "auto" }} checked={showRejected} onChange={(e) => setShowRejected(e.target.checked)} /> mostrar rejeitados
          </label>
        </div>
        <div className="row">
          <Field label="Planear a partir de">
            <input type="date" value={planStart} onChange={(e) => setPlanStart(e.target.value)} />
          </Field>
          <Field label="Dias">
            <input type="number" min={1} max={14} value={planDays} onChange={(e) => setPlanDays(Number(e.target.value))} style={{ width: 70 }} />
          </Field>
          <button className="claude" style={{ alignSelf: "flex-end" }} onClick={() => runClaude(`/plan ${planStart} ${planDays}`, { label: `Planear ${planDays} dias a partir de ${planStart}` })}>
            Planear com Claude
          </button>
        </div>
      </div>

      {checks.length ? (
        <div className="card">
          <h2>Verificação dos planos (plan:check)</h2>
          {checks.map((c: any) => (
            <div key={c.file} style={{ marginBottom: 10 }}>
              <div className="faint mono">{c.file}</div>
              <Issues issues={c.issues.map((i: any) => ({ level: i.level, msg: `${i.id ? `[${i.id}] ` : ""}${i.msg}` }))} />
            </div>
          ))}
        </div>
      ) : null}

      {open ? <ItemDrawer item={data.items.find((i: any) => i.id === open.id) ?? open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function ItemDrawer({ item, onClose }: { item: any; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(item.date);
  return (
    <Drawer onClose={onClose}>
      <div className="row">
        <Pill s={item.status} />
        <span className="faint mono">{item.id}</span>
        <span className="faint">{item.file}</span>
      </div>
      <h1 style={{ marginTop: 8 }}>{item.title}</h1>
      <p className="sub">
        {fmtDate(item.date)} · {item.format} ({item.production}) · {item.island} · {item.category} · {item.era}
      </p>
      <div className="card" style={{ background: "var(--blue-soft)", borderColor: "transparent" }}>
        <div className="faint">Gancho</div>
        <strong>{item.hook}</strong>
      </div>

      <div className="row" style={{ marginBottom: 14 }}>
        {item.status === "proposed" ? (
          <button className="primary" onClick={() => runScript("plan:set", ["approve", item.id], `Aprovar ${item.id}`)}>
            Aprovar
          </button>
        ) : null}
        {item.status === "topic_approved" && item.production === "auto" ? (
          <button className="claude" onClick={() => runClaude(`/produce ${item.id}`, { label: `Produzir ${item.id}` })}>
            Produzir com Claude
          </button>
        ) : null}
        {item.status === "topic_approved" && item.production === "manual" ? (
          <button className="claude" onClick={() => runClaude(produceManualPrompt(item), { label: `Preparar ${item.id}`, allowWrite: true })}>
            Preparar {item.format} com Claude
          </button>
        ) : null}
        {item.slug ? (
          <a className="btn" href={`#/posts/${item.slug}`}>
            Abrir o post
          </a>
        ) : null}
        {item.status === "produced" ? (
          <button onClick={() => runScript("plan:set", ["published", item.id], `Marcar ${item.id} como publicado`)}>Marcar publicado</button>
        ) : null}
      </div>

      {["proposed", "topic_approved"].includes(item.status) ? (
        <div className="card stack">
          <div className="row">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 170 }} />
            <button onClick={() => runScript("plan:set", ["move", item.id, date], `Mudar ${item.id} para ${date}`)} disabled={date === item.date}>
              Mudar de dia
            </button>
          </div>
          <div className="row">
            <input placeholder="Motivo da rejeição (ex.: muito parecido com o Drake)" value={reason} onChange={(e) => setReason(e.target.value)} style={{ flex: 1 }} />
            <button className="danger" disabled={!reason.trim()} onClick={() => runScript("plan:set", ["reject", item.id, reason], `Rejeitar ${item.id}`)}>
              Rejeitar
            </button>
            <button
              className="claude"
              disabled={!reason.trim()}
              onClick={() => runClaude(`/plan reject ${item.id} "${reason.replace(/"/g, "'")}"`, { label: `Rejeitar ${item.id} e propor substituto` })}
            >
              Rejeitar e pedir substituto
            </button>
          </div>
        </div>
      ) : null}
      {item.rejectedReason ? <p className="pill p-err">Rejeitado: {item.rejectedReason}</p> : null}

      <h3>Porquê</h3>
      <p className="muted">{item.why}</p>
      {item.details?.length ? (
        <>
          <h3>Pormenores</h3>
          <ul>
            {item.details.map((d: string, k: number) => (
              <li key={k}>{d}</li>
            ))}
          </ul>
        </>
      ) : null}
      <h3>Fontes ({item.sources.length})</h3>
      {item.sources.map((s: any, k: number) => (
        <div key={k} className="list-row" style={{ display: "block" }}>
          <a href={s.url} target="_blank" rel="noreferrer">
            {s.title}
          </a>
          <span className="faint"> · {s.publisher}</span>
          <div className="small muted">“{s.quote}”</div>
        </div>
      ))}
      <h3 style={{ marginTop: 12 }}>Imagens ({item.images.verdict})</h3>
      {item.images.files.map((f: any, k: number) => (
        <div key={k} className="small">
          <a href={`https://commons.wikimedia.org/wiki/${encodeURIComponent(f.commons)}`} target="_blank" rel="noreferrer">
            {f.commons}
          </a>{" "}
          · {f.depicts} · {f.date} · {f.license}
        </div>
      ))}
      <h3 style={{ marginTop: 12 }}>Nota do Facebook {item.facebook.keaReviewed ? <Pill s="ok">kea revisto</Pill> : <Pill s="warn">kea por rever</Pill>}</h3>
      <div className="pre">{item.facebook.kea}</div>
      <div className="pre" style={{ marginTop: 6 }}>
        {item.facebook.pt}
      </div>
    </Drawer>
  );
}
