import { useEffect, useState, type ReactNode } from "react";
import { api, STATUS_LABEL, useJob, type Job } from "./api";

export const Pill = ({ s, children }: { s: string; children?: ReactNode }) => (
  <span className={`pill p-${s}`}>{children ?? STATUS_LABEL[s] ?? s}</span>
);

export function Issues({ issues }: { issues: { level: string; msg: string }[] }) {
  if (!issues.length) return <div className="pill p-ok">Sem erros nem avisos</div>;
  const sorted = [...issues].sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
  return (
    <ul className="issues">
      {sorted.map((i, k) => (
        <li key={k} className={i.level}>
          {i.level === "error" ? "✗ " : "! "}
          {i.msg}
        </li>
      ))}
    </ul>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "err" | "warn" | "ok" }) {
  const color = tone === "err" ? "var(--err)" : tone === "warn" ? "var(--warn)" : tone === "ok" ? "var(--ok)" : undefined;
  return (
    <div className="stat">
      <div className="l">{label}</div>
      <div className="v" style={{ color }}>
        {value}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="f">
      {label}
      {children}
      {hint ? <span className="faint">{hint}</span> : null}
    </label>
  );
}

export function Text({ value, onChange, rows = 3, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return <textarea rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

export function Drawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="drawer">
      <div className="row between" style={{ marginBottom: 8 }}>
        <span />
        <button className="ghost" onClick={onClose} aria-label="Fechar">
          ✕
        </button>
      </div>
      {children}
    </div>
  );
}

export function JobLog({ id, compact }: { id: string; compact?: boolean }) {
  const job = useJob(id);
  if (!job) return <div className="faint">a começar…</div>;
  return (
    <div className="stack">
      <div className="row between">
        <div className="row">
          <JobStatus job={job} />
          <strong className="small">{job.label}</strong>
        </div>
        {job.status === "running" ? (
          <button className="small danger" onClick={() => api(`/api/jobs/${job.id}/stop`, { body: {} })}>
            Parar
          </button>
        ) : null}
      </div>
      <div className="log" style={compact ? { maxHeight: 220 } : undefined} ref={(el) => {
        if (el) el.scrollTop = el.scrollHeight;
      }}>
        {job.log.join("\n")}
      </div>
    </div>
  );
}

export function JobStatus({ job }: { job: Pick<Job, "status" | "kind"> }) {
  if (job.status === "running") return <span className="spin" aria-label="a correr" />;
  return <Pill s={job.status === "done" ? "ok" : job.status === "stopped" ? "neutral" : "err"}>{job.status === "done" ? "ok" : job.status === "stopped" ? "parado" : "falhou"}</Pill>;
}

// Bottom-right panel: every job started in this browser session, newest first.
export function JobsPanel() {
  const [ids, setIds] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [closed, setClosed] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent).detail as string;
      setIds((x) => [id, ...x]);
      setOpen(id); // stays collapsed: the screen that started it usually shows the log too
    };
    window.addEventListener("jobs:new", on);
    return () => window.removeEventListener("jobs:new", on);
  }, []);
  // Poll the list to know when jobs end; tell the screens to reload when one does.
  useEffect(() => {
    let prev = new Map<string, string>();
    const t = setInterval(async () => {
      const list = await api<Job[]>("/api/jobs").catch(() => [] as Job[]);
      setJobs(list);
      let ended = false;
      for (const j of list) {
        if (prev.get(j.id) === "running" && j.status !== "running") ended = true;
      }
      prev = new Map(list.map((j) => [j.id, j.status]));
      if (ended) window.dispatchEvent(new Event("jobs:done"));
    }, 1500);
    return () => clearInterval(t);
  }, []);
  const running = jobs.filter((j) => j.status === "running").length;
  const shown = jobs.filter((j) => ids.includes(j.id) || j.status === "running").slice(0, 12);
  if (!shown.length) return null;
  return (
    <div className={`jobs ${closed ? "closed" : ""}`}>
      <div className="head" onClick={() => setClosed((c) => !c)}>
        <span>
          {running ? <span className="spin" style={{ marginRight: 8 }} /> : null}
          Tarefas {running ? `(${running} a correr)` : ""}
        </span>
        <span>{closed ? "▴" : "▾"}</span>
      </div>
      {closed ? null : (
        <div className="body">
          {shown.map((j) => (
            <div key={j.id} style={{ marginBottom: 8 }}>
              {open === j.id ? (
                <JobLog id={j.id} compact />
              ) : (
                <div className="row" style={{ cursor: "pointer" }} onClick={() => setOpen(j.id)}>
                  <JobStatus job={j} />
                  <span className="small grow">{j.label}</span>
                  <span className="faint mono" style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {j.last}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Toasts() {
  const [t, setT] = useState<{ msg: string; err: boolean } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      setT((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setT(null), 3200);
    };
    window.addEventListener("toast", on);
    return () => window.removeEventListener("toast", on);
  }, []);
  return t ? <div className={`toast ${t.err ? "err" : ""}`}>{t.msg}</div> : null;
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;
export const Loading = ({ error }: { error?: string | null }) => (error ? <div className="pill p-err">{error}</div> : <div className="faint">a carregar…</div>);
