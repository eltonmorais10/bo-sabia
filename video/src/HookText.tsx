import { AbsoluteFill } from "remotion";
import { stripAudioTags } from "./text";
import { fontFamily, YELLOW } from "./theme";

// The hook sentence in big type. Fully visible from frame 0 (no fade or pop), so the first
// frame and the cover already say the surprise. Words written in CAPITALS are highlighted.
// "bottom" keeps the box between the face (upper third) and the Instagram caption area (bottom ~25%).
// `en`: optional smaller English line under the Portuguese one (collab posts with an English-speaking partner).
export const HookText = ({ text, en, at = "bottom", scale = 1 }: { text: string; en?: string; at?: "top" | "bottom"; scale?: number }) => {
  const words = stripAudioTags(text).split(/\s+/);
  const long = text.length > 60;
  return (
    <AbsoluteFill style={{ alignItems: "center", ...(at === "top" ? { paddingTop: 330 } : { justifyContent: "flex-end", paddingBottom: 500 }) }}>
      <div
        style={{
          width: 940,
          transform: `scale(${scale})`,
          background: "rgba(10,12,18,0.72)",
          borderRadius: 36,
          padding: "40px 46px",
          boxShadow: "0 18px 60px rgba(0,0,0,0.5)",
          textAlign: "center",
          fontFamily,
          fontWeight: 800,
          fontSize: long ? 84 : 100,
          lineHeight: 1.12,
          color: "white",
          letterSpacing: -1,
        }}
      >
        <Highlighted words={words} />
        {en ? (
          <div style={{ marginTop: 22, paddingTop: 18, borderTop: "2px solid rgba(255,255,255,0.25)", fontSize: 46, fontWeight: 600, lineHeight: 1.15, letterSpacing: 0, color: "rgba(255,255,255,0.88)" }}>
            <Highlighted words={stripAudioTags(en).split(/\s+/)} />
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

// Words written in CAPITALS in yellow.
const Highlighted = ({ words }: { words: string[] }) => (
  <>
    {words.map((w, i) => {
      const caps = /\p{Lu}{2,}/u.test(w) && w === w.toUpperCase();
      return (
        <span key={i} style={{ color: caps ? YELLOW : undefined }}>
          {w}
          {i < words.length - 1 ? " " : ""}
        </span>
      );
    })}
  </>
);
