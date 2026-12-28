import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import type { Post } from "../../scripts/lib/schema";
import { creditName } from "../../scripts/lib/credit";
import { DiasporaTag, isDiaspora, RouteChip } from "./Diaspora";
import { Icon } from "./Icons";
import { BLUE, fontFamily, INK, YELLOW } from "./theme";

// One carousel slide per frame (1080x1350, 4:5). Content comes from content/posts/<slug>/carousel.json.
export type CarouselSlide = {
  image?: string; // id from post.json images[]
  fit?: "cover" | "contain"; // contain: whole photo framed on dark (small/wide period photos)
  focus?: { x: number; y: number };
  // Small photos (e.g. a 150 px portrait) shown as framed prints over the slide photo, never blown up past 2x.
  insets?: string[]; // ids from post.json images[]
  kicker: string; // short label: a date, a place, a number
  text: string; // one fact; *words between asterisks* are highlighted in yellow
  big?: boolean; // the hook: slide 1, and slide 2 as the second hook (Instagram re-shows a carousel from slide 2)
  question?: string; // last slide: the call to comment
  summary?: boolean; // penultimate slide: the summary (not numbered in a lista)
};
export type Carousel = {
  slides: CarouselSlide[];
  question?: { kea: string; pt: string; en: string };
  planItem?: string;
  theme?: Post["theme"];
  // historia (default) tells one story; lista numbers the items; cronologia draws a timeline with the year of each slide.
  style?: "historia" | "lista" | "cronologia";
  timeline?: { from: number; to: number }; // cronologia: ends of the line (default: first and last year in the kickers)
};
export type SlideProps = { slug: string; post?: Post; carousel?: Carousel };

const IMAGE_H = 860;
const yearOf = (kicker: string) => {
  const m = kicker.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return m ? Number(m[1]) : undefined;
};

// Cronologia: in the footer, in place of the progress dots, a line from the first to the last year with a dot
// per dated slide; the current one is big and yellow.
const Timeline = ({ carousel, frame }: { carousel: Carousel; frame: number }) => {
  const years = carousel.slides.map((s) => yearOf(s.kicker));
  const known = years.filter((y): y is number => y !== undefined);
  const from = carousel.timeline?.from ?? Math.min(...known);
  const to = carousel.timeline?.to ?? Math.max(...known);
  const x = (y: number) => (to === from ? 0 : ((y - from) / (to - from)) * 100);
  const here = years[frame];
  const label = { fontSize: 24, fontWeight: 800, color: "rgba(255,255,255,0.8)" } as const;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <span style={label}>{from}</span>
      <div style={{ position: "relative", width: 300, height: 26 }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 11, height: 4, background: "rgba(255,255,255,0.35)", borderRadius: 2 }} />
        {known.map((y, i) => (
          <div key={i} style={{ position: "absolute", left: `${x(y)}%`, top: 7, width: 12, height: 12, marginLeft: -6, borderRadius: 6, background: "rgba(255,255,255,0.6)" }} />
        ))}
        {here !== undefined ? (
          <div style={{ position: "absolute", left: `${x(here)}%`, top: 0, width: 26, height: 26, marginLeft: -13, borderRadius: 13, background: YELLOW, border: `4px solid ${BLUE}` }} />
        ) : null}
      </div>
      <span style={label}>{to}</span>
    </div>
  );
};
const hasTimeline = (c: Carousel) => c.style === "cronologia" && c.slides.filter((s) => yearOf(s.kicker) !== undefined).length >= 2;
const IMAGE_H_WITH_QUESTION = 780;

// Highlight is explicit (*like this*), so acronyms such as LATI or EUA stay white.
const Words = ({ text }: { text: string }) => (
  <>
    {text.split(/(\*[^*]+\*)/).map((part, i) =>
      part.startsWith("*") ? (
        <span key={i} style={{ color: YELLOW }}>
          {part.slice(1, -1)}
        </span>
      ) : (
        <span key={i}>{part}</span>
      ),
    )}
  </>
);

export const Slide = ({ slug, post, carousel }: SlideProps) => {
  const frame = useCurrentFrame();
  if (!post || !carousel) return <AbsoluteFill style={{ backgroundColor: BLUE }} />;
  const slide = carousel.slides[frame]!;
  const n = carousel.slides.length;
  const last = frame === n - 1;
  // Lista: the items between the hooks and the closing slide are numbered ("3 / 8 · Benoliel").
  const listItems = carousel.slides.map((s, i) => (!s.big && !s.question && !s.summary ? i : -1)).filter((i) => i >= 0);
  const listNo = carousel.style === "lista" ? listItems.indexOf(frame) : -1;
  const kicker = listNo >= 0 ? `${listNo + 1} / ${listItems.length} · ${slide.kicker}` : slide.kicker;
  // "desliza →" on both hooks: Instagram may show the carousel again starting on slide 2.
  const swipe = frame === 0 || (frame === 1 && slide.big);
  const img = slide.image ? post.images.find((i) => i.id === slide.image) : undefined;
  if (slide.image && !img?.credit) throw new Error(`Imagem ${slide.image} sem ficheiro`);
  // Long cover hooks and closing questions need more room for text, so the photo gets shorter.
  const imageH = slide.question || (slide.big && slide.text.length > 60) ? IMAGE_H_WITH_QUESTION - 40 : IMAGE_H;
  const contain = slide.fit === "contain";
  const diaspora = isDiaspora(post);
  const creditOf = (im: Post["images"][number]) =>
    im.credit!.permission
      ? creditName(im) // the holder's own wording, as they asked for it
      : `${creditName(im)} · ${im.date}${im.kind === "modern" ? " · foto atual" : ""} · ${/public domain/i.test(im.credit!.license) ? "domínio público" : im.credit!.license} · ${im.credit!.site ?? "Wikimedia Commons"}`;
  const credit = img?.credit ? creditOf(img) : null;
  const insets = (slide.insets ?? []).map((id) => {
    const im = post.images.find((i) => i.id === id);
    if (!im?.credit) throw new Error(`Imagem ${id} sem ficheiro`);
    return im;
  });
  // Credits of the framed prints: one line, joined when they share author, licence and site.
  const insetCredit = [...new Set(insets.map((im) => creditOf(im).replace(` · ${im.date}`, "")))].join(" ; ");

  return (
    <AbsoluteFill style={{ backgroundColor: BLUE, fontFamily }}>
      {img?.credit ? (
        // Small/wide photos (contain) sit on the brand blue, never on black bands.
        <div style={{ position: "absolute", top: 0, left: 0, width: 1080, height: imageH, overflow: "hidden", backgroundColor: contain ? BLUE : "#0b0f17" }}>
          <Img
            src={staticFile(`posts/${slug}/assets/${img.credit.file}`)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: slide.fit ?? "cover",
              objectPosition: slide.focus ? `${slide.focus.x}% ${slide.focus.y}%` : "center",
            }}
          />
          {contain ? null : (
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, transparent 65%, rgba(0,56,147,0.95) 100%)" }} />
          )}
          {insets.length ? <div style={{ position: "absolute", inset: 0, background: "rgba(0,20,60,0.45)" }} /> : null}
          {insets.length ? (
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 46, paddingBottom: 40 }}>
              {insets.map((im, i) => {
                const w = im.credit!.width ?? 150;
                const h = im.credit!.height ?? 200;
                // As big as fits, but never more than 2x the file, so a small photo stays sharp enough.
                const scale = Math.min(2, (imageH - 200) / h, (1000 - 46 * (insets.length - 1)) / insets.length / (w + 28));
                return (
                  <div
                    key={im.id}
                    style={{
                      background: "white",
                      padding: "14px 14px 44px",
                      boxShadow: "0 18px 40px rgba(0,0,0,0.55)",
                      transform: `rotate(${insets.length === 1 ? -2 : i % 2 ? 3 : -3}deg)`,
                    }}
                  >
                    <Img src={staticFile(`posts/${slug}/assets/${im.credit!.file}`)} style={{ display: "block", width: w * scale, height: h * scale, objectFit: "cover" }} />
                  </div>
                );
              })}
            </div>
          ) : null}
          <div style={{ position: "absolute", left: 40, right: 40, bottom: 18, fontSize: 20, color: "rgba(255,255,255,0.75)", fontWeight: 800 }}>
            {insetCredit ? <div>Fotos: {insetCredit}</div> : null}
            <div>{credit}</div>
          </div>
        </div>
      ) : null}

      {diaspora && frame === 0 ? (
        // Diaspora theme: the week's tag and the route sit on the first slide's photo.
        <div style={{ position: "absolute", top: 40, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <DiasporaTag scale={0.85} />
          <RouteChip post={post} scale={0.85} />
        </div>
      ) : null}

      <div
        style={{
          position: "absolute",
          left: 70,
          right: 70,
          top: img ? imageH + 30 : 300,
          display: "flex",
          flexDirection: "column",
          gap: 26,
        }}
      >
        <div
          style={{
            alignSelf: "flex-start",
            background: YELLOW,
            color: INK,
            fontWeight: 800,
            fontSize: img ? 40 : 96,
            padding: img ? "6px 22px" : "12px 36px",
            borderRadius: 16,
          }}
        >
          {kicker}
        </div>
        <div style={{ color: "white", fontWeight: 800, fontSize: slide.big ? (slide.text.length > 60 ? 60 : 70) : img ? 46 : 60, lineHeight: 1.18, letterSpacing: -0.5, whiteSpace: "pre-line" }}>
          <Words text={slide.text} />
        </div>
        {slide.question ? <div style={{ color: YELLOW, fontWeight: 800, fontSize: 42, lineHeight: 1.2 }}>{slide.question}</div> : null}
      </div>

      <div style={{ position: "absolute", bottom: 34, left: 70, right: 70, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {last ? (
          // Closing slide: ask for the save (what pushes a carousel beyond the followers).
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: YELLOW, fontWeight: 800, fontSize: 28 }}>
            <Icon name="bookmark" size={30} color={YELLOW} />
            Guarda para mais tarde
          </div>
        ) : diaspora ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "rgba(255,255,255,0.8)", fontWeight: 800, fontSize: 28 }}>
            <Icon name="suitcase" size={30} color={YELLOW} />
            Bô Sabia · Semana da Diáspora
          </div>
        ) : (
          <div style={{ color: "rgba(255,255,255,0.8)", fontWeight: 800, fontSize: 28 }}>Bô Sabia · Cabo Verde</div>
        )}
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {swipe ? <span style={{ color: YELLOW, fontWeight: 800, fontSize: 28, marginRight: 12 }}>desliza →</span> : null}
          {hasTimeline(carousel) && !swipe ? <Timeline carousel={carousel} frame={frame} /> : Array.from({ length: n }, (_, i) => (
            <div key={i} style={{ width: i === frame ? 30 : 12, height: 12, borderRadius: 6, background: i === frame ? YELLOW : "rgba(255,255,255,0.4)" }} />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
