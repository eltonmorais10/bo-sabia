import { api, copy, fmtDate, runClaude, runScript, toast, useData } from "../api";
import { Empty, Loading, Pill, Stat } from "../ui";

type Summary = {
  slug: string; title: string; format: string; status: string; thumb: string | null;
  outputs: { video: boolean; cover: boolean; slides: number; caption: boolean; facebook: boolean };
};

export function Today() {
  const { data, error } = useData<any>("/api/today");
  if (!data) return <Loading error={error} />;
  const exp = data.experiments.find((e: any) => e.status === "provisional");
  return (
    <>
      <h1>Hoje</h1>
      <p className="sub">{fmtDate(data.today)}</p>
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <Stat label="Aprovados daqui para a frente" value={`${data.approvedAhead} / ${data.minApproved}`} tone={data.approvedAhead < data.minApproved ? "err" : "ok"} />
        <Stat label="Crioulo por rever" value={data.keaPending} tone={data.keaPending ? "warn" : "ok"} />
        <Stat label="Publicados sem métricas" value={data.noMetrics.length} tone={data.noMetrics.length ? "warn" : "ok"} />
        <Stat label={exp ? `Teste: ${exp.id}` : "Regras em teste"} value={exp ? `${exp.measured.length} / ${exp.posts_needed}` : "—"} />
      </div>
      {data.approvedWarning ? (
        <div className="card row between" style={{ borderColor: "#e7b5b1" }}>
          <span>{data.approvedWarning.replace("⚠ ", "")}</span>
          <a className="btn" href="#/plano">
            Abrir o plano
          </a>
        </div>
      ) : null}

      <div className="card">
        <h2>Para publicar hoje</h2>
        {!data.todays.length && !data.extra.length ? <Empty>Nada marcado para hoje.</Empty> : null}
        {data.todays.map(({ item, post }: any) => (
          <PublishRow key={item.id} title={item.title} status={item.status} format={item.format} post={post} planId={item.id} />
        ))}
        {data.extra.map((p: Summary) => (
          <PublishRow key={p.slug} title={p.title} status={p.status} format={p.format} post={p} />
        ))}
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="row between">
            <h2>Próximos 7 dias</h2>
            <a href="#/plano" className="small">
              plano completo
            </a>
          </div>
          {data.week.map((i: any) => (
            <div className="list-row" key={i.id}>
              <span className="faint" style={{ width: 90 }}>
                {fmtDate(i.date)}
              </span>
              <span className="grow">
                {i.title}
                <div className="faint">
                  {i.format} · {i.island} · {i.category}
                </div>
              </span>
              <Pill s={i.status} />
            </div>
          ))}
        </div>
        <div className="stack">
          <div className="card">
            <h2>Aprovados por produzir</h2>
            {!data.toProduce.length ? <Empty>Nenhum. Aprova propostas no plano.</Empty> : null}
            {data.toProduce.map((i: any) => (
              <div className="list-row" key={i.id}>
                <span className="faint" style={{ width: 90 }}>
                  {fmtDate(i.date)}
                </span>
                <span className="grow">{i.title}</span>
                {i.production === "auto" ? (
                  <button className="small claude" onClick={() => runClaude(`/produce ${i.id}`, { label: `Produzir ${i.id}` })}>
                    Produzir com Claude
                  </button>
                ) : (
                  <button className="small claude" onClick={() => runClaude(produceManualPrompt(i), { label: `Preparar ${i.id}`, allowWrite: true })}>
                    Preparar {i.format}
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="card">
            <h2>Datas nos próximos 14 dias</h2>
            {!data.calendar.length ? <Empty>Nenhuma data no calendário.</Empty> : null}
            {data.calendar.map((c: any) => (
              <div className="list-row" key={c.id}>
                <span className="faint" style={{ width: 90 }}>
                  {fmtDate(c.next)}
                </span>
                <span className="grow">{c.title}</span>
                {c.priority === "high" ? <Pill s="warn">prioridade</Pill> : null}
                {c.verified ? null : <Pill s="neutral">por confirmar</Pill>}
              </div>
            ))}
          </div>
          {data.noMetrics.length ? (
            <div className="card">
              <h2>Faltam métricas</h2>
              {data.noMetrics.map((p: any) => (
                <div className="list-row" key={p.slug}>
                  <span className="grow">{p.title}</span>
                  <a className="btn small" href={`#/metricas?slug=${p.slug}`}>
                    Gravar
                  </a>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

// Manual formats (carousel, quiz, date) are prepared by Claude following CLAUDE.md, like /produce.
export const produceManualPrompt = (i: any) =>
  `Prepara o item ${i.id} do plano (${i.format}: "${i.title}") seguindo o CLAUDE.md (secção "Carrosséis" e as regras de fontes, imagens e crioulo) e o que está em .claude/commands/produce.md, adaptado a este formato: cria content/posts/<slug>/post.json e carousel.json, descarrega as imagens com npm run images, gera os slides com npm run carousel, marca o item como produzido com npm run plan:set -- produced ${i.id} <slug> e acrescenta-o a content/ideas.yaml. O crioulo fica como rascunho (reviewed: false). No fim, resume o que fizeste e o que falta rever.`;

function PublishRow({ title, status, format, post, planId }: { title: string; status: string; format: string; post: Summary | null; planId?: string }) {
  const open = async (kind: "caption" | "facebook") => {
    if (!post) return;
    const d = await api<any>(`/api/posts/${post.slug}`);
    const text = d.outputs[kind] ?? (kind === "caption" ? d.caption : d.facebook);
    if (!text) return toast("Ainda não há texto: gera as descrições primeiro", true);
    copy(text, kind === "caption" ? "Texto do Instagram" : "Texto do Facebook");
  };
  return (
    <div className="list-row">
      {post?.thumb ? <img className="thumb" src={post.thumb} alt="" /> : <div className="thumb" />}
      <div className="grow">
        <div>
          <strong>{title}</strong> <Pill s={status} />
        </div>
        <div className="faint">
          {format}
          {post ? ` · ${post.slug}` : " · ainda sem post"}
        </div>
      </div>
      {post ? (
        <>
          <button className="small" onClick={() => open("caption")}>
            Copiar texto IG
          </button>
          <button className="small" onClick={() => open("facebook")}>
            Copiar texto FB
          </button>
          <a className="btn small" href={`#/posts/${post.slug}`}>
            Abrir
          </a>
          {status !== "published" ? (
            <button className="small primary" onClick={() => runScript("plan:set", ["published", planId ?? post.slug], `Marcar ${post.slug} como publicado`)}>
              Marcar publicado
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
