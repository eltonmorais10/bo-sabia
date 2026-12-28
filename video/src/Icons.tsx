// Simple line/solid icons on a 24x24 grid. The plane is Material Icons "flight" (Apache 2.0).
const PATHS: Record<string, { d: string; stroke?: boolean }> = {
  plane: {
    d: "M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z",
  },
  star: { d: "M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" },
  fuel: { d: "M12 2.5S5 10.2 5 15a7 7 0 0 0 14 0c0-4.8-7-12.5-7-12.5z" },
  pin: { d: "M12 2a7 7 0 0 0-7 7c0 5.3 7 13 7 13s7-7.7 7-13a7 7 0 0 0-7-7zm0 9.6a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2z" },
  wave: { d: "M2 8c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 13c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 18c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0", stroke: true },
  cross: { d: "M5 5l14 14M19 5L5 19", stroke: true },
  fire: { d: "M12 2c.8 3.2 4.8 5.3 4.8 10.2A4.8 4.8 0 0 1 12 17a4.8 4.8 0 0 1-4.8-4.8c0-2.3 1.2-3.7 2.4-4.8-.1 1.9.8 3.2 2 3.6-.6-3.1.4-6.1.4-9zM7 19h10v2H7z" },
  check: { d: "M4 12.5l5 5L20 6.5", stroke: true },
  // Diaspora week: the suitcase, the packet ship and the letter home.
  suitcase: { d: "M8.5 7V5.2c0-.9.7-1.7 1.7-1.7h3.6c.9 0 1.7.8 1.7 1.7V7M4 7h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM8 7v13M16 7v13", stroke: true },
  ship: { d: "M3 14.5h18l-2.2 4.5H5.2zM6 14.5V10h12v4.5M9.5 10V6.5h5V10M12 6.5V3", stroke: true },
  letter: { d: "M3 6h18v12H3zM3 6l9 7 9-7", stroke: true },
  // Carousels: the save (bookmark) on the closing slide.
  bookmark: { d: "M6.5 3.5h11v17L12 16l-5.5 4.5z", stroke: true },
};

export const Icon = ({ name, size, color }: { name: keyof typeof PATHS | string; size: number; color: string }) => {
  const p = PATHS[name] ?? PATHS.star!;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      {p.stroke ? (
        <path d={p.d} fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d={p.d} fill={color} />
      )}
    </svg>
  );
};
