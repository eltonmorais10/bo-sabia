import { interpolate, useCurrentFrame } from "remotion";
import type { Post } from "../../scripts/lib/schema";
import { Icon } from "./Icons";
import { ROUTES } from "./route";
import { BLUE, fontFamily, INK, YELLOW } from "./theme";

// "diaspora" theme (post.theme): same colours and type as every post, plus the week's tag and a
// Cabo Verde → destination route. Only words, a dashed line and icons: never a map or a coastline.

export const isDiaspora = (post?: Pick<Post, "theme">) => post?.theme?.name === "diaspora";

const destination = (post: Pick<Post, "theme">) =>
  ROUTES["diaspora-2026"]!.find((s) => s.id === post.theme?.to)?.label ?? "o mundo";

export const DiasporaTag = ({ scale = 1 }: { scale?: number }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 14 * scale,
      background: BLUE,
      border: `${3 * scale}px solid ${YELLOW}`,
      color: YELLOW,
      fontFamily,
      fontWeight: 800,
      fontSize: 34 * scale,
      letterSpacing: 2 * scale,
      padding: `${8 * scale}px ${24 * scale}px`,
      borderRadius: 999,
      boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
    }}
  >
    <Icon name="suitcase" size={38 * scale} color={YELLOW} />
    SEMANA DA DIÁSPORA
  </div>
);

// `draw` (0–1) grows the dashed line from Cabo Verde to the destination; 1 is the finished route.
export const RouteChip = ({ post, draw = 1, scale = 1 }: { post: Pick<Post, "theme">; draw?: number; scale?: number }) => {
  const line = 260 * scale;
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 18 * scale,
        background: "white",
        color: INK,
        fontFamily,
        fontWeight: 800,
        fontSize: 40 * scale,
        padding: `${12 * scale}px ${30 * scale}px`,
        borderRadius: 22 * scale,
        boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
      }}
    >
      <span>Cabo Verde</span>
      <div style={{ position: "relative", width: line, height: 44 * scale }}>
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: 0,
            width: (line - 44 * scale) * draw,
            borderTop: `${5 * scale}px dashed ${BLUE}`,
          }}
        />
        {/* The plane flies along the line and lands just short of the destination's name. */}
        <div style={{ position: "absolute", top: 0, left: (line - 44 * scale) * draw, transform: "rotate(90deg)" }}>
          <Icon name="plane" size={44 * scale} color={BLUE} />
        </div>
      </div>
      <span style={{ color: BLUE }}>{destination(post)}</span>
    </div>
  );
};

// Reels and covers: the tag and the route at the top, clear of the Instagram header.
// In the reel the route draws itself during the first second and a half.
export const DiasporaHeader = ({ post, animate = false }: { post: Pick<Post, "theme">; animate?: boolean }) => {
  const frame = useCurrentFrame();
  const draw = animate ? interpolate(frame, [6, 45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  return (
    <div style={{ position: "absolute", top: 150, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <DiasporaTag />
      <RouteChip post={post} draw={draw} />
    </div>
  );
};
