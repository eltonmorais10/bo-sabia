import { useEffect, useMemo, useState } from "react";
import { api, copy, runClaude, runScript, toast, useData } from "../api";
import { Field, Issues, JobLog, Loading, Pill, Text } from "../ui";

const TABS = ["Resumo", "Guião", "Carrossel", "Factos e fontes", "Imagens", "Descrições", "Facebook", "JSON"] as const;
type Tab = (typeof TABS)[number];
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const strip = (t: string) => t.replace(/\[[^\]]*\]/g, " ");
const words = (t: string) => strip(t).split(/\s+/).filter(Boolean).length;

export function PostEditor({ slug }: { slug: string }) {
  const { data, error, setData } = useData<any>(`/api/posts/${slug}`);
  const consts = useData<any>("/api/constants").data;
  const [tab, setTab] = useState<Tab>("Resumo");
  const [post, setPost] = useState<any>(null);
  const [car, setCar] = useState<any>(null);
  const [lastJob, setLastJob] = useState<string | null>(null);
  useEffect(() => {
    if (data?.post) setPost(clone(data.post));
    setCar(data?.carousel ? clone(data.carousel) : null);
  }, [data]);
  const dirty = useMemo(() => !!post && !!data?.post && JSON.stringify(post) !== JSON.stringify(data.post), [post, data]);
  const carDirty = useMemo(() => JSON.stringify(car) !== JSON.stringify(data?.carousel ?? null), [car, data]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => (dirty || carDirty ? e.preventDefault() : undefined);
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, carDirty]);

  if (!data || !consts) return <Loading error={error} />;
  if (!data.post || !post)
    return (
      <>
        <h1>{slug}</h1>
        <div className="pill p-err" style={{ whiteSpace: "pre-wrap" }}>
          post.json inválido: {data.error}
        </div>
        <RawJson slug={slug} value={data.raw} onSaved={(d) => setData(d)} />
      </>
    );

  const isCarousel = post.format === "carousel";
  const structured = post.script && !Array.isArray(post.script);
  const save = async () => {
    try {
      let d = data;
      if (dirty) d = await api(`/api/posts/${slug}`, { method: "PUT", body: post });
      if (carDirty && car) d = await api(`/api/posts/${slug}/carousel`, { method: "PUT", body: car });
      setData(d);
      toast("Guardado");
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const run = async (script: string, args: string[] = [], label?: string) => {
    if (dirty || carDirty) return toast("Guarda as alterações primeiro", true);
    const j = await runScript(script, [slug, ...args], label, slug);
    setLastJob(j.id);
  };
  const ask = async (prompt: string, label: string) => {
    if (dirty || carDirty) return toast("Guarda as alterações primeiro", true);
    const j = await runClaude(prompt, { label, slug, allowWrite: true });
    setLastJob(j.id);
  };
  const tabs = TABS.filter((t) => (t === "Guião" ? !isCarousel : t === "Carrossel" ? isCarousel || !!car : true));
  const errors = data.issues.filter((i: any) => i.level === "error").length;

  return (
    <>
      <div className="row between">
        <div>
          <a href="#/posts" className="small">
            ← Posts
          </a>
          <h1>{post.title}</h1>
          <p className="sub">
            {slug} · {post.format ?? "antigo"} · <Pill s={data.idea?.status ?? post.status} />{" "}
            {data.plan ? (
              <span className="faint">
                plano {data.plan.id} ({data.plan.date})
              </span>
            ) : null}
          </p>
        </div>
        <div className="row">
          {dirty || carDirty ? <Pill s="warn">alterações por guardar</Pill> : null}
          <button className="primary" disabled={!dirty && !carDirty} onClick={save}>
            Guardar
          </button>
          <button disabled={!dirty && !carDirty} onClick={() => (setPost(clone(data.post)), setCar(data.carousel ? clone(data.carousel) : null))}>
            Desfazer
          </button>
        </div>
      </div>

      <div className="card row" style={{ gap: 6 }}>
        <strong className="small" style={{ marginRight: 4 }}>
          Pipeline
        </strong>
        <button className="small" onClick={() => run("images", [], `Imagens ${slug}`)}>
          1 · Descarregar imagens
        </button>
        {!isCarousel ? (
          <button className="small" onClick={() => run("narrate", [], `Narração ${slug}`)}>
            2 · Narrar
          </button>
        ) : null}
        <button className="small" onClick={() => run("validate", [], `Validar ${slug}`)}>
          {isCarousel ? "2" : "3"} · Validar
        </button>
        {isCarousel ? (
          <button className="small" onClick={() => run("carousel", [], `Slides ${slug}`)}>
            3 · Gerar slides e textos
          </button>
        ) : (
          <>
            <button className="small" onClick={() => run("render", [], `Render ${slug}`)}>
              4 · Renderizar
            </button>
            <button className="small" onClick={() => run("caption", [], `Descrições ${slug}`)}>
              5 · Descrições
            </button>
          </>
        )}
        {car && !isCarousel ? (
          <button className="small" onClick={() => run("carousel", [], `Carrossel ${slug}`)}>
            Carrossel
          </button>
        ) : null}
        <span className="grow" />
        {!isCarousel ? (
          <button className="small" onClick={async () => window.open((await api<{ url: string }>("/api/studio", { body: {} })).url, "_blank")}>
            Abrir Studio
          </button>
        ) : null}
        <button className="small" onClick={async () => (await api(`/api/posts/${slug}/snapshot`, { body: {} }).then((r: any) => toast(`Versão guardada em ${r.dir}`)).catch((e) => toast(e.message, true)))}>
          Guardar versão
        </button>
      </div>
      {lastJob ? (
        <div className="card">
          <JobLog id={lastJob} compact />
        </div>
      ) : null}

      <div className="tabs">
        {tabs.map((t) => (
          <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
            {t}
            {t === "Resumo" && errors ? <span className="pill p-err" style={{ marginLeft: 6 }}>{errors}</span> : null}
          </button>
        ))}
      </div>

      {tab === "Resumo" ? <Summary data={data} post={post} ask={ask} /> : null}
      {tab === "Guião" && structured ? <Script post={post} setPost={setPost} consts={consts} rate={data.rate.rate} /> : null}
      {tab === "Guião" && !structured ? <p className="muted">Guião antigo (lista simples de segmentos): edita-o no separador JSON.</p> : null}
      {tab === "Carrossel" ? <Carousel car={car ?? { slides: [] }} setCar={setCar} post={post} /> : null}
      {tab === "Factos e fontes" ? <Facts post={post} setPost={setPost} consts={consts} ask={ask} /> : null}
      {tab === "Imagens" ? <Images post={post} setPost={setPost} files={data.files} slug={slug} run={run} /> : null}
      {tab === "Descrições" ? <Descriptions post={post} setPost={setPost} data={data} /> : null}
      {tab === "Facebook" ? <Facebook post={post} setPost={setPost} data={data} /> : null}
      {tab === "JSON" ? <RawJson slug={slug} value={data.post} onSaved={(d) => setData(d)} /> : null}
    </>
  );
}

function Summary({ data, post, ask }: { data: any; post: any; ask: (p: string, l: string) => void }) {
  const o = data.outputs;
  const [req, setReq] = useState("");
  const fmt = data.post.format;
  return (
    <div className="grid g2" style={{ alignItems: "start" }}>
      <div className="stack">
        <div className="card">
          <h2>Validador</h2>
          {data.estimate || data.actual ? (
            <p className="small">
              {data.actual ? `Duração real: ${data.actual.toFixed(1)} s` : `Duração estimada: ${data.estimate.toFixed(1)} s`} · {data.words} palavras
              {fmt === "story" ? " · story: 30–45 s" : fmt === "short" ? " · short: 10–15 s" : fmt === "long" ? " · long: 75–95 s (teste)" : ""}
            </p>
          ) : null}
          <Issues issues={data.issues} />
        </div>
        <div className="card">
          <h2>Pedir ao Claude sobre este post</h2>
          <textarea rows={3} placeholder="Ex.: encurta o guião para caber em 45 s sem perder os pormenores" value={req} onChange={(e) => setReq(e.target.value)} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="claude" disabled={!req.trim()} onClick={() => ask(`No post content/posts/${post.slug}/post.json: ${req}\n\nSegue o CLAUDE.md em tudo (fontes, imagens, crioulo como rascunho, regras de reels). Não marques crioulo como revisto. No fim, corre npm run validate -- ${post.slug} e resume o que mudou.`, `Claude: ${req.slice(0, 50)}`)}>
              Enviar ao Claude
            </button>
            <button
              className="claude"
              onClick={() =>
                ask(
                  `Verifica os factos de content/posts/${post.slug}/post.json: para cada facto, abre as fontes citadas e confirma que dizem o que o facto afirma (regras 7–9 e 14–19 do CLAUDE.md). Não inventes fontes. Se um facto não se confirmar, assinala-o nas notes do facto e diz-mo no fim; não o apagues sem me dizer.`,
                  "Verificar factos",
                )
              }
            >
              Verificar os factos
            </button>
          </div>
        </div>
      </div>
      <div className="stack">
        <div className="card">
          <h2>Gerado</h2>
          {o.asImage ? (
            <p className="small">
              <Pill s="warn">sai como imagem</Pill> A imagem 4:5 e os textos abaixo são os do reaproveitamento por publicar. O vídeo é o reel já publicado.
            </p>
          ) : null}
          <div className="media">
            {o.asImage && o.cover ? <img src={`${o.cover}?t=${o.videoMtime}`} alt="imagem 4:5" /> : null}
            {o.video ? <video src={`${o.video}?t=${o.videoMtime}`} controls preload="metadata" /> : null}
            {!o.asImage && o.cover ? <img src={`${o.cover}?t=${o.videoMtime}`} alt="capa" /> : null}
          </div>
          {o.slides.length ? (
            <div className="slides">
              {o.slides.map((s: string) => (
                <a key={s} href={s} target="_blank" rel="noreferrer">
                  <img src={`${s}?t=${Date.now()}`} alt="" />
                </a>
              ))}
            </div>
          ) : null}
          {!o.video && !o.slides.length ? <p className="faint">Nada gerado ainda.</p> : null}
          {o.versions.length ? (
            <p className="small">
              Versões anteriores:{" "}
              {o.versions.map((v: string) => (
                <a key={v} href={v} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>
                  {v.split("/").pop()}
                </a>
              ))}
            </p>
          ) : null}
        </div>
        {o.downloads.length ? (
          <div className="card">
            <div className="row between">
              <h2>Descarregar</h2>
              <a className="btn small primary" href={`/api/posts/${post.slug}/download`} download={`${post.slug}.zip`}>
                Tudo (.zip)
              </a>
            </div>
            <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
              {o.downloads.map((d: { url: string; name: string }) => (
                <a key={d.url} className="btn small" href={d.url} download={d.name}>
                  {d.name.replace(`${post.slug}-`, "").replace(`${post.slug}.`, "vídeo.")}
                </a>
              ))}
            </div>
          </div>
        ) : null}
        <div className="card">
          <div className="row between">
            <h2>Texto do Instagram</h2>
            <span className={`charcount ${(o.caption ?? data.caption).length > data.captionLimit ? "over" : ""}`}>
              {(o.caption ?? data.caption).length} / {data.captionLimit}
            </span>
          </div>
          <div className="pre">{o.caption ?? data.caption}</div>
          <div className="row" style={{ marginTop: 6 }}>
            <button className="small" onClick={() => copy(o.caption ?? data.caption, "Texto do Instagram")}>
              Copiar
            </button>
            {!o.caption ? <span className="faint">pré-visualização: gera as descrições para o ficheiro final</span> : null}
          </div>
        </div>
        {o.facebook ?? data.facebook ? (
          <div className="card">
            <div className="row between">
              <h2>Texto do Facebook</h2>
              <span className="charcount">{(o.facebook ?? data.facebook).length} caracteres</span>
            </div>
            <div className="pre">{o.facebook ?? data.facebook}</div>
            <button className="small" style={{ marginTop: 6 }} onClick={() => copy(o.facebook ?? data.facebook, "Texto do Facebook")}>
              Copiar
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ---------- script (hook, body, cta)

function Script({ post, setPost, consts, rate }: { post: any; setPost: (p: any) => void; consts: any; rate: number }) {
  const s = post.script;
  const upd = (fn: (s: any) => void) => {
    const p = clone(post);
    fn(p.script);
    setPost(p);
  };
  const images = post.images.map((i: any) => i.id);
  const total = words([s.hook.text, ...s.body.map((b: any) => b.text), s.cta.text].join(" "));
  const tempo = post.narration?.tempo ?? 1;
  const est = total / rate / tempo + 0.8;
  const fmt = consts.formats[post.format === "short" || post.format === "long" ? post.format : "story"];
  const bodySentences = s.body.reduce((n: number, b: any) => n + (strip(b.text).match(/[.!?…]+(\s|$)/g)?.length ?? 1), 0);
  const ok = est >= fmt.min && est <= fmt.max;
  return (
    <>
      <div className="card row between">
        <span>
          <strong>{total}</strong> palavras · estimativa{" "}
          <strong style={{ color: ok ? "var(--ok)" : "var(--err)" }}>{est.toFixed(1)} s</strong> (formato {post.format}: {fmt.min}–{fmt.max} s) · corpo com {bodySentences} frase(s) ({fmt.bodySentences.join("–")})
        </span>
        <span className="faint">ritmo medido {rate.toFixed(2)} palavras/s · tempo {tempo}</span>
      </div>
      <div className="card">
        <div className="grid g4">
          <Field label="Estabilidade da voz">
            <input type="number" step="0.1" min={0} max={1} value={post.narration?.stability ?? ""} onChange={(e) => setPost({ ...post, narration: { ...post.narration, stability: Number(e.target.value) } })} />
          </Field>
          <Field label="Tempo (velocidade)">
            <input type="number" step="0.05" min={0.8} max={1.4} value={tempo} onChange={(e) => setPost({ ...post, narration: { ...post.narration, tempo: Number(e.target.value) } })} />
          </Field>
          <Field label="Pausa máxima (s)">
            <input type="number" step="0.05" value={post.narration?.maxPause ?? ""} onChange={(e) => setPost({ ...post, narration: { ...post.narration, maxPause: Number(e.target.value) } })} />
          </Field>
          <Field label="Formato">
            <select value={post.format} onChange={(e) => setPost({ ...post, format: e.target.value })}>
              <option value="story">story</option>
              <option value="short">short</option>
              <option value="long">long (teste)</option>
            </select>
          </Field>
        </div>
      </div>

      <div className="seg" style={{ borderColor: "var(--yellow)" }}>
        <div className="seg-h">
          <Pill s="warn">Gancho</Pill>
          <span className="faint">uma frase, a surpresa completa, nunca a começar por data. MAIÚSCULAS ficam a amarelo no ecrã.</span>
        </div>
        <Text value={s.hook.text} onChange={(v) => upd((x) => (x.hook.text = v))} rows={2} />
        <div className="grid g3" style={{ marginTop: 8 }}>
          <Field label="Texto no ecrã (opcional)">
            <input value={s.hook.screenText ?? ""} onChange={(e) => upd((x) => (e.target.value ? (x.hook.screenText = e.target.value) : delete x.hook.screenText))} />
          </Field>
          <Field label="Imagem">
            <ImageSelect value={s.hook.image} images={images} onChange={(v) => upd((x) => (x.hook.image = v))} />
          </Field>
          <Field label="Caixa do texto">
            <select value={s.hook.textAt ?? "bottom"} onChange={(e) => upd((x) => (x.hook.textAt = e.target.value))}>
              <option value="bottom">em baixo</option>
              <option value="top">em cima</option>
            </select>
          </Field>
        </div>
      </div>

      {s.body.map((b: any, i: number) => (
        <Segment
          key={i}
          seg={b}
          n={i + 1}
          images={images}
          consts={consts}
          onChange={(nb) => upd((x) => (x.body[i] = nb))}
          onRemove={() => upd((x) => x.body.splice(i, 1))}
          onUp={i > 0 ? () => upd((x) => ([x.body[i - 1], x.body[i]] = [x.body[i], x.body[i - 1]])) : undefined}
        />
      ))}
      <button onClick={() => upd((x) => x.body.push({ id: `s${x.body.length + 1}`, image: images[0] ?? "", transition: "whip", text: "" }))}>+ Frase no corpo</button>

      <div className="seg" style={{ marginTop: 12 }}>
        <div className="seg-h">
          <Pill s="topic_approved">CTA</Pill>
          <span className="faint">começa por "Comenta" ou "Partilha" e convida a partilhar memórias de família. Aparece sobre a bandeira.</span>
        </div>
        <Text value={s.cta.text} onChange={(v) => upd((x) => (x.cta.text = v))} rows={2} />
      </div>
    </>
  );
}

function Segment({ seg, n, images, consts, onChange, onRemove, onUp }: { seg: any; n: number; images: string[]; consts: any; onChange: (s: any) => void; onRemove: () => void; onUp?: () => void }) {
  const [ov, setOv] = useState(JSON.stringify(seg.overlays ?? [], null, 1));
  const [ovErr, setOvErr] = useState<string | null>(null);
  useEffect(() => setOv(JSON.stringify(seg.overlays ?? [], null, 1)), [seg.overlays]);
  return (
    <div className="seg">
      <div className="seg-h">
        <Pill s="neutral">{seg.id ?? `s${n}`}</Pill>
        <span className="faint grow">{words(seg.text)} palavras</span>
        {onUp ? (
          <button className="small ghost" onClick={onUp} aria-label="subir">
            ↑
          </button>
        ) : null}
        <button className="small danger" onClick={onRemove}>
          Remover
        </button>
      </div>
      <Text value={seg.text} onChange={(v) => onChange({ ...seg, text: v })} rows={2} />
      <div className="grid g3" style={{ marginTop: 8 }}>
        <Field label="Imagem">
          <ImageSelect value={seg.image} images={images} onChange={(v) => onChange({ ...seg, image: v })} />
        </Field>
        <Field label="Transição">
          <select value={seg.transition ?? ""} onChange={(e) => onChange({ ...seg, transition: e.target.value || undefined })}>
            <option value="">—</option>
            {consts.transitions.map((t: string) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Overlays (JSON)" hint={ovErr ?? `tipos: ${consts.overlayTypes.join(", ")}; "at" = palavra dita`}>
          <textarea
            className="mono"
            rows={3}
            value={ov}
            onChange={(e) => setOv(e.target.value)}
            onBlur={() => {
              try {
                const v = JSON.parse(ov || "[]");
                setOvErr(null);
                onChange({ ...seg, overlays: v.length ? v : undefined });
              } catch {
                setOvErr("JSON inválido");
              }
            }}
          />
        </Field>
      </div>
    </div>
  );
}

const ImageSelect = ({ value, images, onChange }: { value: string; images: string[]; onChange: (v: string) => void }) => (
  <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
    <option value="">—</option>
    {images.map((i) => (
      <option key={i}>{i}</option>
    ))}
  </select>
);

// ---------- carousel slides

function Carousel({ car, setCar, post }: { car: any; setCar: (c: any) => void; post: any }) {
  const images = post.images.map((i: any) => i.id);
  const upd = (fn: (c: any) => void) => {
    const c = clone(car);
    fn(c);
    setCar(c);
  };
  return (
    <>
      <p className="muted">
        8 a 10 slides (1080x1350). O destaque a amarelo marca-se com <span className="kbd">*assim*</span>. Os slides 1 e 2 levam "big" (o 2.º é um segundo
        gancho: o Instagram volta a mostrar o carrossel a partir dele); o penúltimo resume; o último leva a pergunta e o "Guarda para mais tarde".
      </p>
      <Field label="Estilo">
        <select value={car.style ?? "historia"} onChange={(e) => upd((c) => (e.target.value === "historia" ? delete c.style : (c.style = e.target.value)))} style={{ width: "auto" }}>
          <option value="historia">história (um tema contado)</option>
          <option value="lista">lista (itens numerados, para guardar)</option>
          <option value="cronologia">cronologia (uma data por slide, linha do tempo)</option>
        </select>
      </Field>
      {car.slides.map((s: any, i: number) => (
        <div className="seg" key={i}>
          <div className="seg-h">
            <Pill s="neutral">slide {i + 1}</Pill>
            <span className="grow" />
            {i > 0 ? (
              <button className="small ghost" onClick={() => upd((c) => ([c.slides[i - 1], c.slides[i]] = [c.slides[i], c.slides[i - 1]]))}>
                ↑
              </button>
            ) : null}
            <button className="small danger" onClick={() => upd((c) => c.slides.splice(i, 1))}>
              Remover
            </button>
          </div>
          <div className="grid g4">
            <Field label="Kicker">
              <input value={s.kicker ?? ""} onChange={(e) => upd((c) => (c.slides[i].kicker = e.target.value))} />
            </Field>
            <Field label="Imagem">
              <ImageSelect value={s.image} images={images} onChange={(v) => upd((c) => (v ? (c.slides[i].image = v) : delete c.slides[i].image))} />
            </Field>
            <Field label="Enquadramento">
              <select value={s.fit ?? "cover"} onChange={(e) => upd((c) => (c.slides[i].fit = e.target.value))}>
                <option value="cover">cover</option>
                <option value="contain">contain (fundo azul)</option>
              </select>
            </Field>
            <label className="f inline" style={{ gap: 6, alignSelf: "end" }}>
              <input type="checkbox" style={{ width: "auto" }} checked={!!s.big} onChange={(e) => upd((c) => (e.target.checked ? (c.slides[i].big = true) : delete c.slides[i].big))} /> texto grande (gancho)
            </label>
            <label className="f inline" style={{ gap: 6, alignSelf: "end" }}>
              <input type="checkbox" style={{ width: "auto" }} checked={!!s.summary} onChange={(e) => upd((c) => (e.target.checked ? (c.slides[i].summary = true) : delete c.slides[i].summary))} /> resumo
            </label>
          </div>
          <div style={{ marginTop: 8 }}>
            <Text value={s.text ?? ""} onChange={(v) => upd((c) => (c.slides[i].text = v))} rows={3} />
          </div>
          <div style={{ marginTop: 8 }}>
            <Field label="Pergunta (só no último slide)">
              <input value={s.question ?? ""} onChange={(e) => upd((c) => (e.target.value ? (c.slides[i].question = e.target.value) : delete c.slides[i].question))} />
            </Field>
          </div>
        </div>
      ))}
      <button onClick={() => upd((c) => c.slides.push({ kicker: "", text: "" }))}>+ Slide</button>
      <div className="card" style={{ marginTop: 12 }}>
        <h3>Pergunta da descrição do carrossel</h3>
        <div className="grid g3">
          {["kea", "pt", "en"].map((l) => (
            <Field key={l} label={l}>
              <Text value={car.question?.[l] ?? ""} onChange={(v) => upd((c) => (c.question = { kea: "", pt: "", en: "", ...c.question, [l]: v }))} />
            </Field>
          ))}
        </div>
      </div>
    </>
  );
}

// ---------- facts and sources

function Facts({ post, setPost, consts, ask }: { post: any; setPost: (p: any) => void; consts: any; ask: (p: string, l: string) => void }) {
  const upd = (fn: (p: any) => void) => {
    const p = clone(post);
    fn(p);
    setPost(p);
  };
  const ids = post.sources.map((s: any) => s.id);
  const details = post.facts.filter((f: any) => f.detail).length;
  return (
    <>
      <div className="card row between">
        <span>
          {post.facts.length} factos · {details} pormenor(es) humanos (mínimo 2 nos reels) · {post.sources.length} fontes
        </span>
        <button className="small claude" onClick={() => ask(`Procura uma fonte institucional cabo-verdiana ou académica para os factos de content/posts/${post.slug}/post.json que só têm imprensa ou sites gerais (começa por npm run sources). Só acrescentes fontes cujo URL abriste e cujo conteúdo confirmaste, com type e accessed.`, "Procurar melhores fontes")}>
          Procurar melhores fontes com Claude
        </button>
      </div>
      <h2>Factos</h2>
      {post.facts.map((f: any, i: number) => (
        <div className="seg" key={i}>
          <div className="seg-h">
            <Pill s={f.sources.length >= 2 ? "ok" : "err"}>{f.sources.length} fonte(s)</Pill>
            <label className="f inline small" style={{ gap: 4 }}>
              <input type="checkbox" style={{ width: "auto" }} checked={!!f.detail} onChange={(e) => upd((p) => (e.target.checked ? (p.facts[i].detail = true) : delete p.facts[i].detail))} /> pormenor humano
            </label>
            <label className="f inline small" style={{ gap: 4 }}>
              <input type="checkbox" style={{ width: "auto" }} checked={!!f.presentLink} onChange={(e) => upd((p) => (e.target.checked ? (p.facts[i].presentLink = true) : delete p.facts[i].presentLink))} /> ligação ao presente
            </label>
            <span className="grow" />
            <button className="small danger" onClick={() => upd((p) => p.facts.splice(i, 1))}>
              Remover
            </button>
          </div>
          <Text value={f.claim} onChange={(v) => upd((p) => (p.facts[i].claim = v))} rows={2} />
          <div className="row small" style={{ marginTop: 6 }}>
            {ids.map((id: string) => (
              <label key={id} className="f inline" style={{ gap: 4, fontWeight: 400 }}>
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={f.sources.includes(id)}
                  onChange={(e) => upd((p) => (p.facts[i].sources = e.target.checked ? [...f.sources, id] : f.sources.filter((x: string) => x !== id)))}
                />
                {id}
              </label>
            ))}
          </div>
          <input style={{ marginTop: 6 }} placeholder="notas (versões diferentes, o que ficou de fora…)" value={f.notes ?? ""} onChange={(e) => upd((p) => (e.target.value ? (p.facts[i].notes = e.target.value) : delete p.facts[i].notes))} />
        </div>
      ))}
      <button onClick={() => upd((p) => p.facts.push({ claim: "", sources: [] }))}>+ Facto</button>

      <h2 style={{ marginTop: 18 }}>Fontes</h2>
      <p className="faint">Regra 8: uma fonte só entra depois de o URL ter sido aberto e o conteúdo confirmado. A Wikipédia nunca é fonte final.</p>
      {post.sources.map((s: any, i: number) => (
        <div className="seg" key={i}>
          <div className="grid g4">
            <Field label="id">
              <input value={s.id} onChange={(e) => upd((p) => (p.sources[i].id = e.target.value))} />
            </Field>
            <Field label="Tipo">
              <select value={s.type ?? ""} onChange={(e) => upd((p) => (p.sources[i].type = e.target.value || undefined))}>
                <option value="">—</option>
                {consts.sourceTypes.map((t: string) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Autor">
              <input value={s.author} onChange={(e) => upd((p) => (p.sources[i].author = e.target.value))} />
            </Field>
            <Field label="Ano">
              <input value={s.year ?? ""} onChange={(e) => upd((p) => (e.target.value ? (p.sources[i].year = Number(e.target.value)) : delete p.sources[i].year))} />
            </Field>
            <div style={{ gridColumn: "span 2" }}>
              <Field label="Título">
                <input value={s.title} onChange={(e) => upd((p) => (p.sources[i].title = e.target.value))} />
              </Field>
            </div>
            <Field label="Editora / publicação">
              <input value={s.publisher ?? ""} onChange={(e) => upd((p) => (p.sources[i].publisher = e.target.value || undefined))} />
            </Field>
            <Field label="Citação na descrição (cite)">
              <input value={s.cite ?? ""} onChange={(e) => upd((p) => (p.sources[i].cite = e.target.value || undefined))} />
            </Field>
            <div style={{ gridColumn: "span 2" }}>
              <Field label="URL">
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <input value={s.url} onChange={(e) => upd((p) => (p.sources[i].url = e.target.value))} />
                  {s.url ? (
                    <a className="btn small" href={s.url} target="_blank" rel="noreferrer">
                      abrir
                    </a>
                  ) : null}
                </div>
              </Field>
            </div>
            <Field label="Consultado em">
              <input type="date" value={s.accessed} onChange={(e) => upd((p) => (p.sources[i].accessed = e.target.value))} />
            </Field>
            <div className="row" style={{ alignSelf: "end" }}>
              <span className="faint">{post.facts.filter((f: any) => f.sources.includes(s.id)).length} facto(s)</span>
              <button className="small danger" onClick={() => upd((p) => p.sources.splice(i, 1))}>
                Remover
              </button>
            </div>
          </div>
        </div>
      ))}
      <button onClick={() => upd((p) => p.sources.push({ id: `f${p.sources.length + 1}`, author: "", title: "", url: "", accessed: new Date().toISOString().slice(0, 10) }))}>+ Fonte</button>
    </>
  );
}

// ---------- images

function Images({ post, setPost, files, slug, run }: { post: any; setPost: (p: any) => void; files: string[]; slug: string; run: (s: string, a?: string[], l?: string) => void }) {
  const [q, setQ] = useState("");
  const upd = (fn: (p: any) => void) => {
    const p = clone(post);
    fn(p);
    setPost(p);
  };
  return (
    <>
      <div className="card row">
        <input placeholder='Procurar no Commons, ex.: "Mindelo 1960"' value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 360 }} />
        <button disabled={!q.trim()} onClick={async () => (await runScript("images:search", [q], `Commons: ${q}`, slug))}>
          Procurar
        </button>
        <span className="faint">os resultados aparecem nas tarefas; copia o "File:…" para uma imagem nova</span>
      </div>
      <div className="grid g2">
        {post.images.map((img: any, i: number) => {
          const file = img.credit?.file && files.includes(img.credit.file) ? `/media/content/posts/${slug}/assets/${img.credit.file}` : null;
          return (
            <div className="card" key={i}>
              <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                {file ? (
                  <div style={{ position: "relative", width: 120, flex: "none" }}>
                    <img src={file} alt="" style={{ width: 120, height: 213, objectFit: "cover", objectPosition: img.focus ? `${img.focus.x}% ${img.focus.y}%` : "center", borderRadius: 8, background: "#000" }} />
                    <div className="faint" style={{ textAlign: "center" }}>
                      corte 9:16
                    </div>
                  </div>
                ) : (
                  <div className="thumb" style={{ width: 120, height: 213, display: "grid", placeItems: "center" }}>
                    <span className="faint">por descarregar</span>
                  </div>
                )}
                <div className="stack grow">
                  <div className="grid g2">
                    <Field label="id">
                      <input value={img.id} onChange={(e) => upd((p) => (p.images[i].id = e.target.value))} />
                    </Field>
                    <Field label="Tipo">
                      <select value={img.kind} onChange={(e) => upd((p) => (p.images[i].kind = e.target.value))}>
                        <option value="period">period (da época)</option>
                        <option value="portrait">portrait (retrato)</option>
                        <option value="modern">modern (foto atual)</option>
                      </select>
                    </Field>
                  </div>
                  <Field label="Commons">
                    <input value={img.commons} onChange={(e) => upd((p) => (p.images[i].commons = e.target.value))} />
                  </Field>
                  <Field label="O que mostra">
                    <input value={img.depicts} onChange={(e) => upd((p) => (p.images[i].depicts = e.target.value))} />
                  </Field>
                  <div className="grid g2">
                    <Field label="Lugar">
                      <input value={img.place} onChange={(e) => upd((p) => (p.images[i].place = e.target.value))} />
                    </Field>
                    <Field label="Data">
                      <input value={img.date} onChange={(e) => upd((p) => (p.images[i].date = e.target.value))} />
                    </Field>
                  </div>
                  <div className="grid g2">
                    <Field label={`Foco horizontal ${img.focus?.x ?? 50}%`}>
                      <input type="range" min={0} max={100} value={img.focus?.x ?? 50} onChange={(e) => upd((p) => (p.images[i].focus = { x: Number(e.target.value), y: img.focus?.y ?? 50 }))} />
                    </Field>
                    <Field label={`Foco vertical ${img.focus?.y ?? 50}%`}>
                      <input type="range" min={0} max={100} value={img.focus?.y ?? 50} onChange={(e) => upd((p) => (p.images[i].focus = { x: img.focus?.x ?? 50, y: Number(e.target.value) }))} />
                    </Field>
                  </div>
                  <Field label="Crédito como (opcional)">
                    <input value={img.creditAs ?? ""} onChange={(e) => upd((p) => (e.target.value ? (p.images[i].creditAs = e.target.value) : delete p.images[i].creditAs))} />
                  </Field>
                  {img.credit ? (
                    <div className="faint">
                      {img.credit.author} · {img.credit.license} · {img.credit.width}x{img.credit.height} ·{" "}
                      <a href={img.credit.sourceUrl} target="_blank" rel="noreferrer">
                        Commons
                      </a>
                      {img.crop ? ` · corte ${img.crop.x},${img.crop.y},${img.crop.w},${img.crop.h}` : ""}
                    </div>
                  ) : null}
                  <div className="row">
                    <button className="small danger" onClick={() => upd((p) => p.images.splice(i, 1))}>
                      Remover
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="row">
        <button onClick={() => upd((p) => p.images.push({ id: `img${p.images.length + 1}`, commons: "File:", kind: "period", depicts: "", place: "", date: "" }))}>+ Imagem</button>
        <button onClick={() => run("images", [], `Imagens ${slug}`)}>Descarregar as novas</button>
        <button onClick={() => run("images", ["--force"], `Imagens ${slug} (todas de novo)`)}>Descarregar todas de novo (aplica cortes)</button>
      </div>
    </>
  );
}

// ---------- descriptions and Facebook

function Descriptions({ post, setPost, data }: { post: any; setPost: (p: any) => void; data: any }) {
  const upd = (fn: (p: any) => void) => {
    const p = clone(post);
    fn(p);
    setPost(p);
  };
  const tags = post.hashtags.join(" ");
  return (
    <>
      <div className="card row between">
        <span>
          Descrição montada (do último guardado): <strong className={data.caption.length > data.captionLimit ? "charcount over" : ""}>{data.caption.length}</strong> / {data.captionLimit} caracteres
        </span>
        <span className="faint">a 1.ª linha do crioulo é o gancho</span>
      </div>
      <div className="card stack">
        <div className="row between">
          <h3>Crioulo de São Vicente (kea)</h3>
          <label className="f inline small" style={{ gap: 6 }}>
            <input type="checkbox" style={{ width: "auto" }} checked={post.descriptions.kea.reviewed} onChange={(e) => upd((p) => (p.descriptions.kea.reviewed = e.target.checked))} />
            revisto pelo Elton
          </label>
        </div>
        <Text value={post.descriptions.kea.text} onChange={(v) => upd((p) => (p.descriptions.kea.text = v))} rows={6} />
        <h3>Português</h3>
        <Text value={post.descriptions.pt.text} onChange={(v) => upd((p) => (p.descriptions.pt.text = v))} rows={5} />
        <h3>Inglês</h3>
        <Text value={post.descriptions.en.text} onChange={(v) => upd((p) => (p.descriptions.en.text = v))} rows={5} />
      </div>
      <div className="card">
        <h3>Pergunta final (convite a partilhar memórias)</h3>
        <div className="grid g3">
          {["kea", "pt", "en"].map((l) => (
            <Field key={l} label={l}>
              <Text value={post.question[l]} onChange={(v) => upd((p) => (p.question[l] = v))} />
            </Field>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="row between">
          <h3>Enquadramento (períodos coloniais, figuras políticas)</h3>
          {post.framing ? (
            <button className="small danger" onClick={() => upd((p) => delete p.framing)}>
              Remover
            </button>
          ) : (
            <button className="small" onClick={() => upd((p) => (p.framing = { kea: "", pt: "", en: "" }))}>
              Acrescentar
            </button>
          )}
        </div>
        {post.framing ? (
          <div className="grid g3">
            {["kea", "pt", "en"].map((l) => (
              <Field key={l} label={l}>
                <Text value={post.framing[l]} onChange={(v) => upd((p) => (p.framing[l] = v))} />
              </Field>
            ))}
          </div>
        ) : (
          <p className="faint">Sem enquadramento.</p>
        )}
      </div>
      <div className="card">
        <Field label={`Hashtags (${post.hashtags.length} de 5)`}>
          <input value={tags} onChange={(e) => upd((p) => (p.hashtags = e.target.value.split(/[\s,]+/).map((h: string) => h.replace(/^#/, "")).filter(Boolean)))} />
        </Field>
      </div>
    </>
  );
}

function Facebook({ post, setPost, data }: { post: any; setPost: (p: any) => void; data: any }) {
  const upd = (fn: (p: any) => void) => {
    const p = clone(post);
    fn(p);
    setPost(p);
  };
  if (!post.facebook)
    return (
      <button onClick={() => upd((p) => (p.facebook = { kea: "", pt: "", keaReviewed: false }))}>Acrescentar texto do Facebook</button>
    );
  const fb = post.facebook;
  return (
    <div className="grid g2" style={{ alignItems: "start" }}>
      <div className="card stack">
        <div className="row between">
          <h3>Crioulo (kea)</h3>
          <label className="f inline small" style={{ gap: 6 }}>
            <input type="checkbox" style={{ width: "auto" }} checked={fb.keaReviewed} onChange={(e) => upd((p) => (p.facebook.keaReviewed = e.target.checked))} />
            revisto pelo Elton
          </label>
        </div>
        <Text value={fb.kea} onChange={(v) => upd((p) => (p.facebook.kea = v))} rows={8} />
        <h3>Português</h3>
        <Text value={fb.pt} onChange={(v) => upd((p) => (p.facebook.pt = v))} rows={8} />
        <h3>Inglês (opcional)</h3>
        <Text value={fb.en ?? ""} onChange={(v) => upd((p) => (v ? (p.facebook.en = v) : delete p.facebook.en))} rows={4} />
        <h3>Convite final (memórias de família)</h3>
        <Field label="kea">
          <Text value={fb.invite?.kea ?? ""} onChange={(v) => upd((p) => (p.facebook.invite = { kea: v, pt: fb.invite?.pt ?? "" }))} />
        </Field>
        <Field label="pt">
          <Text value={fb.invite?.pt ?? ""} onChange={(v) => upd((p) => (p.facebook.invite = { kea: fb.invite?.kea ?? "", pt: v }))} />
        </Field>
      </div>
      <div className="card">
        <h3>Como fica (do último guardado)</h3>
        <div className="pre" style={{ maxHeight: 640 }}>
          {data.facebook}
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <span className="faint">{data.facebook?.length ?? 0} caracteres</span>
          <button className="small" onClick={() => copy(data.facebook ?? "", "Texto do Facebook")}>
            Copiar
          </button>
        </div>
      </div>
    </div>
  );
}

function RawJson({ slug, value, onSaved }: { slug: string; value: any; onSaved: (d: any) => void }) {
  const [text, setText] = useState(JSON.stringify(value, null, 2));
  useEffect(() => setText(JSON.stringify(value, null, 2)), [value]);
  const save = async () => {
    try {
      onSaved(await api(`/api/posts/${slug}`, { method: "PUT", body: JSON.parse(text) }));
      toast("post.json guardado");
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <div className="card stack">
      <p className="faint" style={{ margin: 0 }}>
        Edição direta do post.json (validado pelo esquema antes de gravar).
      </p>
      <textarea className="mono" rows={30} value={text} onChange={(e) => setText(e.target.value)} />
      <div>
        <button className="primary" onClick={save}>
          Guardar JSON
        </button>
      </div>
    </div>
  );
}
