import { AbsoluteFill } from "remotion";
import { stripAudioTags } from "./text";
import { fontFamily } from "./theme";

// English subtitle for a whole sentence, smaller and under the Portuguese word-by-word captions,
// so the narration and its captions stay the main thing (collab posts with an English-speaking partner).
// Kept above the Instagram/Facebook caption area (bottom ~20%) and clear of the right-hand buttons.
export const EnglishLine = ({ text }: { text: string }) => (
  <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1395 }}>
    <div
      style={{
        maxWidth: 820,
        marginRight: 80,
        padding: "10px 22px",
        borderRadius: 16,
        background: "rgba(10,12,18,0.55)",
        textAlign: "center",
        fontFamily,
        fontWeight: 600,
        fontSize: 40,
        lineHeight: 1.2,
        color: "rgba(255,255,255,0.92)",
      }}
    >
      {stripAudioTags(text)}
    </div>
  </AbsoluteFill>
);
