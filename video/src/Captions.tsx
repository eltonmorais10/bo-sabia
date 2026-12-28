import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { Word } from "../../scripts/lib/schema";
import { fontFamily, YELLOW } from "./theme";

const MAX_WORDS = 3;
const PAUSE_BREAK = 0.3; // seconds of silence that start a new caption

type Chunk = { words: Word[]; start: number; end: number };

function chunk(words: Word[]): Chunk[] {
  const chunks: Chunk[] = [];
  let cur: Word[] = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    const endsPhrase = /[.,;:!?…]$/.test(w.text);
    if (!next || endsPhrase || cur.length >= MAX_WORDS || next.start - w.end > PAUSE_BREAK) {
      chunks.push({ words: cur, start: cur[0]!.start, end: w.end });
      cur = [];
    }
  });
  // Keep each caption until the next one starts, so the text does not flicker between words.
  return chunks.map((c, i) => ({ ...c, end: Math.max(c.end, (chunks[i + 1]?.start ?? c.end + 0.4) - 0.02) }));
}

// Short word-by-word captions that pop in, kept clear of the Instagram/Facebook UI
// (bottom ~20% and the right-hand button column).
export const Captions = ({ words }: { words: Word[] }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = frame / fps;
  const current = chunk(words).find((c) => now >= c.start && now <= c.end);
  if (!current) return null;
  const pop = spring({ frame: frame - Math.round(current.start * fps), fps, config: { damping: 12, stiffness: 260, mass: 0.5 } });

  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1160 }}>
      <div
        style={{
          width: 840,
          marginRight: 80,
          textAlign: "center",
          fontFamily,
          fontWeight: 800,
          fontSize: 86,
          lineHeight: 1.1,
          color: "white",
          transform: `scale(${0.8 + 0.2 * pop})`,
          // Shadows only: -webkit-text-stroke traces Inter's overlapping glyph contours and draws
          // little boxes inside letters like R and e.
          textShadow: "0 5px 20px rgba(0,0,0,0.9), 0 0 5px rgba(0,0,0,0.9), 0 2px 2px rgba(0,0,0,0.8)",
        }}
      >
        {current.words.map((w, i) => (
          <span key={i} style={{ color: now >= w.start ? YELLOW : "white" }}>
            {w.text}
            {i < current.words.length - 1 ? " " : ""}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
