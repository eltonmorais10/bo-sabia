import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

type Props = {
  src: string;
  focus?: { x: number; y: number };
  index: number; // alternates the direction of the movement
  fit?: "cover" | "blur";
};

// Slow zoom + pan over a full-screen image. "cover" crops to 9:16; "blur" shows the whole image
// across the width over a blurred, enlarged copy of itself (for small or very wide period photos).
export const KenBurns = ({ src, focus, index, fit = "cover" }: Props) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = interpolate(frame, [0, durationInFrames], [0, 1], { extrapolateRight: "clamp" });

  const zoomIn = index % 2 === 0;
  const scale = zoomIn ? 1.04 + 0.1 * t : 1.14 - 0.1 * t;
  const dir = index % 4 < 2 ? 1 : -1;
  const x = dir * interpolate(t, [0, 1], [-1.5, 1.5]);

  if (fit === "blur") {
    return (
      <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "black" }}>
        <Img
          src={src}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: "blur(40px) brightness(0.55)",
            transform: "scale(1.2)",
          }}
        />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: 260 }}>
          <Img
            src={src}
            style={{
              width: "100%",
              objectFit: "contain",
              transform: `scale(${scale + 0.06}) translateX(${x}%)`,
              boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Img
        src={src}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: focus ? `${focus.x}% ${focus.y}%` : "center",
          transform: `scale(${scale}) translateX(${x}%)`,
        }}
      />
    </AbsoluteFill>
  );
};
