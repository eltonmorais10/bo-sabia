import { AbsoluteFill, Html5Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { segmentsOf, type Alignment, type Overlay, type Post } from "../../scripts/lib/schema";
import { HookText } from "./HookText";
import { Captions } from "./Captions";
import { EnglishLine } from "./EnglishLine";
import { DiasporaHeader, DiasporaTag, isDiaspora } from "./Diaspora";
import { Enter, ENTER_FRAMES } from "./Enter";
import { FollowCard } from "./FollowCard";
import { KenBurns } from "./KenBurns";
import { OverlayView } from "./Overlays";
import { YELLOW } from "./theme";
import { wordTime } from "./timing";

// `alignment` arrives already scaled to the video's tempo (see Root.tsx).
export type ReelProps = { slug: string; post?: Post; alignment?: Alignment };

const SLOT: Record<Overlay["type"], string> = {
  badge: "top-right",
  pin: "top-right",
  route: "top-left",
  counter: "center",
  icon: "center",
  planes: "center",
};

// The route card (left) is wide enough to touch the centred icons, so those two replace each other.
const CLASHES: Record<string, string[]> = {
  "top-right": ["top-right"],
  "top-left": ["top-left", "center"],
  center: ["center", "top-left"],
};

const ProgressBar = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ position: "absolute", top: 0, left: 0, height: 10, width: `${(frame / durationInFrames) * 100}%`, background: YELLOW }} />
  );
};

export const Reel = ({ slug, post, alignment }: ReelProps) => {
  const { fps, durationInFrames } = useVideoConfig();
  if (!post || !alignment) return <AbsoluteFill style={{ backgroundColor: "black" }} />;

  const images = new Map(post.images.map((i) => [i.id, i]));
  const script = segmentsOf(post);
  const hookIndex = script.findIndex((s) => s.role === "hook");
  // Each segment is on screen from its first word until the next segment's first word.
  const cuts = alignment.segments.map((s, i) => (i === 0 ? 0 : Math.round(s.start * fps)));
  const span = (i: number) => {
    const from = Math.max(0, (cuts[i] ?? 0) - (i === 0 ? 0 : ENTER_FRAMES));
    const to = cuts[i + 1] ?? durationInFrames;
    return { from, durationInFrames: Math.max(1, to - from) };
  };

  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {script.map((seg, i) => {
        if (seg.cta) return null;
        const img = seg.image ? images.get(seg.image) : undefined;
        if (!img?.credit) throw new Error(`Imagem ${seg.image} sem ficheiro: corre npm run images -- ${slug}`);
        return (
          <Sequence key={seg.id} {...span(i)} name={`${seg.id} · ${img.id}`}>
            <Enter type={i === 0 ? "none" : (seg.transition ?? "fade")}>
              <KenBurns src={staticFile(`posts/${slug}/assets/${img.credit.file}`)} focus={img.focus} index={i} fit={img.fit} />
            </Enter>
          </Sequence>
        );
      })}
      <AbsoluteFill
        style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.25) 0%, transparent 25%, transparent 45%, rgba(0,0,0,0.55) 70%, rgba(0,0,0,0.7) 100%)" }}
      />
      {script.map((seg, i) =>
        seg.cta ? (
          <Sequence key={seg.id} {...span(i)} name={`${seg.id} · seguir`}>
            <Enter type="zoom">
              <FollowCard />
            </Enter>
          </Sequence>
        ) : null,
      )}
      {script.flatMap((seg, i) =>
        (seg.overlays ?? []).map((o, k, all) => {
          const from = Math.round(wordTime(alignment, i, o.at) * fps);
          // An overlay stays until the segment ends or the next one that would cover it pops in.
          const next = all.slice(k + 1).find((n) => (CLASHES[SLOT[o.type]] ?? []).includes(SLOT[n.type]));
          const to = next ? Math.round(wordTime(alignment, i, next.at) * fps) : (cuts[i + 1] ?? durationInFrames);
          return (
            <Sequence key={`${seg.id}-o${k}`} from={from} durationInFrames={Math.max(1, to - from)} name={`${seg.id} · ${o.type}`}>
              <OverlayView overlay={o} />
            </Sequence>
          );
        }),
      )}
      {hookIndex >= 0 ? (
        <Sequence from={0} durationInFrames={cuts[hookIndex + 1] ?? durationInFrames} name="gancho">
          <HookText text={script[hookIndex]!.screenText ?? script[hookIndex]!.text} en={script[hookIndex]!.en} at={script[hookIndex]!.textAt} />
        </Sequence>
      ) : null}
      {isDiaspora(post) ? (
        <>
          {/* Diaspora theme: tag and route over the hook, then only the small tag until the follow card. */}
          <Sequence from={0} durationInFrames={cuts[hookIndex + 1] ?? cuts[1] ?? durationInFrames} name="diáspora · rota">
            <DiasporaHeader post={post} animate />
          </Sequence>
          {(() => {
            const from = cuts[hookIndex + 1] ?? cuts[1] ?? durationInFrames;
            const ctaIndex = script.findIndex((s) => s.cta);
            const to = ctaIndex >= 0 ? (cuts[ctaIndex] ?? durationInFrames) : durationInFrames;
            return to > from ? (
              <Sequence from={from} durationInFrames={to - from} name="diáspora · selo">
                <div style={{ position: "absolute", top: 150, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
                  <DiasporaTag scale={0.75} />
                </div>
              </Sequence>
            ) : null;
          })()}
        </>
      ) : null}
      {/* During the hook the big text replaces the word-by-word captions. */}
      <Captions words={hookIndex >= 0 ? alignment.words.filter((w) => w.start >= (alignment.segments[hookIndex + 1]?.start ?? 0) - 0.01) : alignment.words} />
      {script.map((seg, i) =>
        seg.en && seg.role !== "hook" ? (
          <Sequence key={`${seg.id}-en`} from={cuts[i] ?? 0} durationInFrames={Math.max(1, (cuts[i + 1] ?? durationInFrames) - (cuts[i] ?? 0))} name={`${seg.id} · en`}>
            <EnglishLine text={seg.en} />
          </Sequence>
        ) : null,
      )}
      <ProgressBar />
      <Html5Audio src={staticFile(`posts/${slug}/assets/narration.mp3`)} playbackRate={post.narration?.tempo ?? 1} />
    </AbsoluteFill>
  );
};
