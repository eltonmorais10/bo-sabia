import type { Alignment, Word } from "../../scripts/lib/schema";

export const normWord = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// Words spoken inside one segment.
export function segmentWords(alignment: Alignment, segmentIndex: number): Word[] {
  const seg = alignment.segments[segmentIndex];
  const next = alignment.segments[segmentIndex + 1];
  if (!seg) return [];
  return alignment.words.filter((w) => w.start >= seg.start - 0.01 && (!next || w.start < next.start - 0.01));
}

// Time (s) at which the narrator starts saying `at` in this segment; segment start if not found.
export function wordTime(alignment: Alignment, segmentIndex: number, at: string): number {
  const target = normWord(at);
  const hit = segmentWords(alignment, segmentIndex).find((w) => normWord(w.text).startsWith(target));
  return hit?.start ?? alignment.segments[segmentIndex]?.start ?? 0;
}

// Narration played faster in the video: every timestamp shrinks by the same factor.
export function scaleAlignment(a: Alignment, tempo: number): Alignment {
  if (tempo === 1) return a;
  const s = (t: number) => t / tempo;
  return {
    ...a,
    duration: s(a.duration),
    words: a.words.map((w) => ({ ...w, start: s(w.start), end: s(w.end) })),
    segments: a.segments.map((g) => ({ ...g, start: s(g.start), end: s(g.end) })),
  };
}

// Silence kept after the last word: short reels end almost on the voice.
export const tailSeconds = (post: { format?: string }) => (post.format ? 0.8 : 1.5);
