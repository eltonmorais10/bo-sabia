import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

// Closing "follow us" card shared by every reel. The square brand image sits on its own
// flag blue so it is never cropped; it is placed high so the captions fall below the stripes.
const FLAG_BLUE = "#003893";

export const FollowCard = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const scale = interpolate(frame, [0, durationInFrames], [1, 1.04]);

  return (
    <AbsoluteFill style={{ backgroundColor: FLAG_BLUE }}>
      <Img
        src={staticFile("brand/follow.png")}
        style={{ position: "absolute", top: 200, left: 0, width: 1080, height: 1080, transform: `scale(${scale})` }}
      />
    </AbsoluteFill>
  );
};
