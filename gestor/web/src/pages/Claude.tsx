import { useState } from "react";
import { runClaude, useData, type Job } from "../api";
import { JobLog, JobStatus } from "../ui";

const QUICK = [
  ["Planear os próximos 7 dias", () => `/plan ${new Date(Date.now() + 86400000).toISOString().slice(0, 10)} 7`],
  ["Produzir o próximo aprovado", () => "/produce"],
  ["Rever o plano à luz das métricas", () => "Lê o CLAUDE.md, corre npm run plan:context e diz-me, sem alterar ficheiros, que temas e formatos estão a resultar melhor e o que mudarias no plano dos próximos dias. Responde em português."],
] as const;

export function ClaudePage() {
  const jobs = useData<Job[]>("/api/jobs");
  const [prompt, setPrompt] = useState("");
  const [write, setWrite] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const list = (jobs.data ?? []).filter((j) => j.kind === "claude");
  const send = async (p: string, allowWrite = write) => {
    const j = await runClaude(p, { allowWrite });
    setOpen(j.id);
    jobs.reload();
  };
  return (
    <>
      <h1>Claude</h1>
      <p className="sub">
        Corre o Claude Code em segundo plano (<span className="kbd">claude -p</span>) nesta pasta, com o CLAUDE.md e os comandos /plan, /produce e /metrics. Cada comando só pode usar as ferramentas que o seu ficheiro permite.
      </p>
      <div className="card stack">
        <div className="row">
          {QUICK.map(([label, p]) => (
            <button key={label} className="claude" onClick={() => send(p(), false)}>
              {label}
            </button>
          ))}
        </div>
        <textarea rows={4} placeholder="Ex.: /plan idea &quot;…&quot;   ·   /metrics cesaria-evora-2004   ·   ou um pedido livre" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <div className="row">
          <button className="claude" disabled={!prompt.trim()} onClick={() => send(prompt)}>
            Enviar
          </button>
          <label className="f inline small" style={{ gap: 6 }}>
            <input type="checkbox" style={{ width: "auto" }} checked={write} onChange={(e) => setWrite(e.target.checked)} />
            pode editar ficheiros (pedidos livres; os comandos /… já trazem as suas permissões)
          </label>
        </div>
      </div>
      {open ? (
        <div className="card">
          <JobLog id={open} />
        </div>
      ) : null}
      <div className="card">
        <h2>Pedidos desta sessão do Gestor</h2>
        {!list.length ? <p className="faint">Ainda nenhum.</p> : null}
        {list.map((j) => (
          <div key={j.id} className="list-row" style={{ cursor: "pointer" }} onClick={() => setOpen(j.id)}>
            <JobStatus job={j} />
            <span className="grow">{j.label}</span>
            <span className="faint">{new Date(j.startedAt).toLocaleTimeString("pt-PT")}</span>
          </div>
        ))}
      </div>
    </>
  );
}
