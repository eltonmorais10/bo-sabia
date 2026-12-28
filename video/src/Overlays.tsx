import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import type { Overlay } from "../../scripts/lib/schema";
import { Icon } from "./Icons";
import { ROUTES } from "./route";
import { BLUE, fontFamily, INK, RED, YELLOW } from "./theme";

// Rendered inside a <Sequence> that starts when the cue word is spoken and ends with the segment,
// so frame 0 here is the moment the element pops in.

const EXIT_FRAMES = 6;

function usePop() {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 11, stiffness: 190, mass: 0.6 } });
  const exit = interpolate(frame, [durationInFrames - EXIT_FRAMES, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return { frame, fps, pop, exit };
}

const shadow = "0 10px 30px rgba(0,0,0,0.45)";

const Badge = ({ text }: { text: string }) => {
  const { pop, exit } = usePop();
  return (
    <div
      style={{
        position: "absolute",
        top: 250,
        right: 110,
        transform: `scale(${pop}) rotate(${interpolate(pop, [0, 1], [-14, -4])}deg)`,
        opacity: exit,
        background: YELLOW,
        color: INK,
        fontFamily,
        fontWeight: 800,
        fontSize: 92,
        padding: "14px 40px",
        borderRadius: 26,
        boxShadow: shadow,
      }}
    >
      {text}
    </div>
  );
};

const Counter = ({ to, suffix }: { to: number; suffix?: string }) => {
  const { frame, fps, pop, exit } = usePop();
  const value = Math.round(
    interpolate(frame, [0, fps * 1.1], [0, to], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }),
  );
  // Long labels ("6000 chegadas", "90% mulheres") shrink to stay inside the 1080 px frame.
  const label = `${to.toLocaleString("pt-PT")}${suffix ?? ""}`;
  const fontSize = Math.min(170, Math.floor(980 / (label.length * 0.6)));
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 440, opacity: exit }}>
      <div
        style={{
          transform: `scale(${pop})`,
          fontFamily,
          fontWeight: 800,
          fontSize,
          whiteSpace: "nowrap",
          textAlign: "center",
          color: YELLOW,
          letterSpacing: -4,
          textShadow: "0 8px 30px rgba(0,0,0,0.7), 0 0 6px rgba(0,0,0,0.6)",
        }}
      >
        {value.toLocaleString("pt-PT")}
        {suffix}
      </div>
    </AbsoluteFill>
  );
};

const Pin = ({ label }: { label: string }) => {
  const { frame, fps, pop, exit } = usePop();
  const drop = interpolate(spring({ frame, fps, config: { damping: 9, stiffness: 160 } }), [0, 1], [-160, 0]);
  return (
    <div
      style={{
        position: "absolute",
        top: 250,
        right: 100,
        display: "flex",
        alignItems: "center",
        gap: 10,
        opacity: exit * Math.min(1, pop * 2),
        transform: `translateY(${drop}px)`,
      }}
    >
      <Icon name="pin" size={120} color={RED} />
      <div
        style={{
          background: "white",
          color: INK,
          fontFamily,
          fontWeight: 800,
          fontSize: 64,
          padding: "10px 28px",
          borderRadius: 20,
          boxShadow: shadow,
          transform: `scale(${pop})`,
          transformOrigin: "left center",
        }}
      >
        {label}
      </div>
    </div>
  );
};

const IconPop = ({ name, label }: { name: string; label?: string }) => {
  const { frame, pop, exit } = usePop();
  const wobble = Math.sin(frame / 4) * 4 * Math.max(0, 1 - frame / 40);
  const bg = name === "cross" || name === "fire" ? RED : name === "check" ? "#1F9D55" : BLUE;
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 450, opacity: exit }}>
      <div style={{ transform: `scale(${pop}) rotate(${wobble}deg)`, display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <div
          style={{
            width: 230,
            height: 230,
            borderRadius: "50%",
            background: bg,
            border: `10px solid ${YELLOW}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: shadow,
          }}
        >
          <Icon name={name} size={130} color="white" />
        </div>
        {label ? (
          <div style={{ background: YELLOW, color: INK, fontFamily, fontWeight: 800, fontSize: 60, padding: "8px 26px", borderRadius: 18, boxShadow: shadow }}>
            {label}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

const Planes = ({ lost }: { lost: number }) => {
  const { frame, fps, exit } = usePop();
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 480, opacity: exit }}>
      <div style={{ display: "flex", gap: 36 }}>
        {[0, 1, 2].map((i) => {
          const p = spring({ frame: frame - i * 8, fps, config: { damping: 11, stiffness: 190, mass: 0.6 } });
          const crossed = i < lost;
          const mark = spring({ frame: frame - 14 - i * 8, fps, config: { damping: 12, stiffness: 220 } });
          return (
            <div
              key={i}
              style={{
                position: "relative",
                width: 210,
                height: 210,
                borderRadius: 36,
                background: crossed ? "rgba(20,24,31,0.75)" : BLUE,
                border: `8px solid ${crossed ? "rgba(255,255,255,0.4)" : YELLOW}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transform: `scale(${p})`,
                boxShadow: shadow,
              }}
            >
              <Icon name="plane" size={130} color={crossed ? "rgba(255,255,255,0.45)" : "white"} />
              <div style={{ position: "absolute", transform: `scale(${mark})` }}>
                <Icon name={crossed ? "cross" : "check"} size={190} color={crossed ? RED : YELLOW} />
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const CARD_W = 440;
const CARD_H = 700;
const PAD = 60;

const Route = ({ route, to, from }: { route: string; to: string; from?: string }) => {
  const { frame, fps, pop, exit } = usePop();
  const stops = ROUTES[route] ?? [];
  const lats = stops.map((s) => s.lat);
  const lons = stops.map((s) => s.lon);
  const [minLat, maxLat, minLon, maxLon] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const pt = (s: { lat: number; lon: number }) => ({
    x: PAD + ((s.lon - minLon) / (maxLon - minLon)) * (CARD_W - 2 * PAD),
    y: PAD + ((maxLat - s.lat) / (maxLat - minLat)) * (CARD_H - 2 * PAD),
  });
  const pts = stops.map(pt);
  const iTo = Math.max(0, stops.findIndex((s) => s.id === to));
  const iFrom = from ? Math.max(0, stops.findIndex((s) => s.id === from)) : Math.max(0, iTo - 1);

  // Progress along the legs iFrom..iTo, by distance.
  const legs = pts.slice(iFrom, iTo + 1);
  const lens = legs.slice(1).map((p, i) => Math.hypot(p.x - legs[i]!.x, p.y - legs[i]!.y));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  const t = interpolate(frame, [6, 6 + fps * 1.3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  let remaining = t * total;
  const drawn = [legs[0]!];
  let head = legs[0]!;
  let angle = 0;
  for (let i = 0; i < lens.length; i++) {
    const a = legs[i]!;
    const b = legs[i + 1]!;
    angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90;
    if (remaining >= lens[i]!) {
      drawn.push(b);
      head = b;
      remaining -= lens[i]!;
    } else {
      const f = remaining / lens[i]!;
      head = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      drawn.push(head);
      break;
    }
  }
  const arrived = interpolate(frame, [6 + fps * 1.3, 6 + fps * 1.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const before = pts.slice(0, iFrom + 1);
  const line = (ps: { x: number; y: number }[]) => ps.map((p) => `${p.x},${p.y}`).join(" ");
  const reached = (i: number) => i <= iFrom || (i <= iTo && t >= 0.999) || (i > iFrom && i <= iTo && drawn.length > i - iFrom);

  return (
    <div
      style={{
        position: "absolute",
        top: 190,
        left: 60,
        width: CARD_W,
        height: CARD_H,
        borderRadius: 34,
        background: "rgba(0,56,147,0.82)",
        border: `6px solid ${YELLOW}`,
        boxShadow: shadow,
        transform: `scale(${pop})`,
        transformOrigin: "top left",
        opacity: exit,
      }}
    >
      <svg width={CARD_W} height={CARD_H} style={{ position: "absolute", inset: 0 }}>
        <polyline points={line(pts)} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={4} strokeDasharray="10 12" />
        <polyline points={line(before)} fill="none" stroke={YELLOW} strokeWidth={7} strokeLinecap="round" />
        <polyline points={line(drawn)} fill="none" stroke={YELLOW} strokeWidth={7} strokeLinecap="round" />
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={i === iTo ? 13 : 9} fill={reached(i) ? YELLOW : "rgba(255,255,255,0.45)"} />
        ))}
      </svg>
      {stops.map((s, i) =>
        reached(i) && (i === 0 || i === iTo || i === stops.length - 1) ? (
          <div
            key={s.id}
            style={{
              position: "absolute",
              left: pts[i]!.x + 20,
              top: pts[i]!.y - 22,
              fontFamily,
              fontWeight: 800,
              fontSize: i === iTo ? 38 : 28,
              color: "white",
              whiteSpace: "nowrap",
              textShadow: "0 2px 8px rgba(0,0,0,0.6)",
            }}
          >
            {s.label}
          </div>
        ) : null,
      )}
      <div
        style={{
          position: "absolute",
          left: head.x - 32,
          top: head.y - 32,
          transform: `rotate(${angle}deg) scale(${1 - arrived})`,
        }}
      >
        <Icon name="plane" size={64} color="white" />
      </div>
    </div>
  );
};

export const OverlayView = ({ overlay }: { overlay: Overlay }) => {
  switch (overlay.type) {
    case "badge":
      return <Badge text={overlay.text} />;
    case "counter":
      return <Counter to={overlay.to} suffix={overlay.suffix} />;
    case "pin":
      return <Pin label={overlay.label} />;
    case "icon":
      return <IconPop name={overlay.name} label={overlay.label} />;
    case "planes":
      return <Planes lost={overlay.lost} />;
    case "route":
      return <Route route={overlay.route} to={overlay.to} from={overlay.from} />;
  }
};
