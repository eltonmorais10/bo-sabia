import { useCallback, useEffect, useRef, useState } from "react";

// Small fetch helpers and hooks shared by every screen.

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; raw?: BodyInit } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? (opts.body !== undefined || opts.raw ? "POST" : "GET"),
    headers: opts.raw ? undefined : { "Content-Type": "application/json" },
    body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `erro ${res.status}`);
  return data as T;
}

// Loads once and again whenever `reload()` is called or a job finishes (jobs:done event).
export function useData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>(path).then((d) => live && (setData(d), setError(null))).catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [path, tick]);
  useEffect(() => {
    const on = () => reload();
    window.addEventListener("jobs:done", on);
    return () => window.removeEventListener("jobs:done", on);
  }, [reload]);
  return { data, error, reload, setData };
}

export type Job = {
  id: string; kind: "script" | "claude"; label: string; status: "running" | "done" | "failed" | "stopped";
  startedAt: string; endedAt?: string; code?: number | null; log: string[]; total: number; slug?: string; lines?: number; last?: string;
};

// Starting jobs: every screen calls these; the jobs panel shows them.
export async function runScript(script: string, args: string[] = [], label?: string, slug?: string) {
  const j = await api<Job>("/api/run", { body: { script, args, label, slug } });
  window.dispatchEvent(new CustomEvent("jobs:new", { detail: j.id }));
  return j;
}
export async function runClaude(prompt: string, opts: { label?: string; slug?: string; allowWrite?: boolean } = {}) {
  const j = await api<Job>("/api/claude", { body: { prompt, ...opts } });
  window.dispatchEvent(new CustomEvent("jobs:new", { detail: j.id }));
  return j;
}

// Follows one job's log until it ends.
export function useJob(id: string | null) {
  const [job, setJob] = useState<Job | null>(null);
  const lines = useRef<string[]>([]);
  useEffect(() => {
    lines.current = [];
    setJob(null);
    if (!id) return;
    let stop = false;
    const poll = async () => {
      try {
        const j = await api<Job>(`/api/jobs/${id}?from=${lines.current.length}`);
        lines.current = [...lines.current, ...j.log];
        setJob({ ...j, log: lines.current });
        if (j.status !== "running") return;
      } catch {
        /* retry */
      }
      if (!stop) setTimeout(poll, 900);
    };
    poll();
    return () => {
      stop = true;
    };
  }, [id]);
  return job;
}

export function toast(msg: string, err = false) {
  window.dispatchEvent(new CustomEvent("toast", { detail: { msg, err } }));
}

export async function copy(text: string, what = "Texto") {
  await navigator.clipboard.writeText(text);
  toast(`${what} copiado`);
}

export const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short" });

export const STATUS_LABEL: Record<string, string> = {
  proposed: "proposto", topic_approved: "aprovado", produced: "produzido", published: "publicado", rejected: "rejeitado",
  idea: "ideia", researching: "a investigar", scripted: "com guião", draft: "rascunho", review: "em revisão", approved: "aprovado",
};
