import type { ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import type { Segment } from "../../scripts/lib/schema";

export const ENTER_FRAMES = 12;

// How a segment's image comes in over the previous one.
export const Enter = ({ type, children }: { type: NonNullable<Segment["transition"]> | "none"; children: ReactNode }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, ENTER_FRAMES], [0, 1], {
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  if (type === "none") return <AbsoluteFill>{children}</AbsoluteFill>;

  let style: React.CSSProperties = {};
  if (type === "fade") style = { opacity: t };
  if (type === "slide") style = { transform: `translateX(${(1 - t) * 100}%)` };
  if (type === "zoom") style = { opacity: t, transform: `scale(${1.35 - 0.35 * t})` };
  if (type === "whip") {
    const w = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
    style = { transform: `translateX(${(1 - w) * -70}%)`, filter: `blur(${(1 - w) * 40}px)` };
  }
  const flash = type === "flash" ? interpolate(frame, [0, 10], [1, 0], { extrapolateRight: "clamp" }) : 0;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill style={style}>{children}</AbsoluteFill>
      {flash > 0 ? <AbsoluteFill style={{ backgroundColor: "white", opacity: flash }} /> : null}
    </AbsoluteFill>
  );
};
