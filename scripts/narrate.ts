import "dotenv/config";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { assetsDir, hasFlag, loadPost, narrationText, ROOT, slugArg, stripAudioTags } from "./lib/post.ts";
import { actualSeconds, estimateSeconds, formatOf, measuredRate, wordCount, wordsOff } from "./lib/duration.ts";
import { FORMATS, isStructured, segmentsOf, type Alignment, type Word } from "./lib/schema.ts";

// Generates the narration with ElevenLabs and the start/end time of every spoken word and of
// every script segment (for image cuts). The API output is kept as narration.raw.mp3 +
// alignment.raw.json; narration.mp3 + alignment.json are that audio with long silences cut down
// to `narration.maxPause`. Skips the API call when text, voice and settings have not changed
// (use --force), so changing maxPause only re-cuts the audio.

const API = "https://api.elevenlabs.io/v1";
const key = process.env.ELEVENLABS_API_KEY;
if (!key) {
  console.error("Falta ELEVENLABS_API_KEY no .env (ver .env.example)");
  process.exit(1);
}

const post = loadPost(slugArg());
const dir = assetsDir(post.slug);
const mp3 = path.join(dir, "narration.mp3");
const alignmentFile = path.join(dir, "alignment.json");
const rawMp3 = path.join(dir, "narration.raw.mp3");
const rawAlignmentFile = path.join(dir, "alignment.raw.json");

const written = narrationText(post);
// narration.say: the voice reads the spoken form; the captions get the written words back below.
const say = Object.entries(post.narration?.say ?? {});
const applySay = (t: string) => say.reduce((acc, [w, spoken]) => acc.split(w).join(spoken), t);
const text = applySay(written);
if (say.length) console.log(`→ pronúncia: ${say.map(([w, s]) => `${w} → ${s}`).join(", ")}`);
const writtenWords = stripAudioTags(written).split(/\s+/).filter(Boolean);
// How many spoken words each written word becomes ("B.Léza" → "Bê Léza" is 2).
const spokenCounts = writtenWords.map((w) => applySay(w).split(/\s+/).filter(Boolean).length);
// Put the written form back on the aligned words, merging the spoken words of each written one.
function restoreWritten(words: Word[]): Word[] {
  if (!say.length) return words;
  const expected = spokenCounts.reduce((a, b) => a + b, 0);
  if (words.length !== expected) {
    console.warn(`! ${words.length} palavras no áudio, ${expected} esperadas: as legendas ficam com a forma dita`);
    return words;
  }
  let i = 0;
  return writtenWords.map((w, k) => {
    const group = words.slice(i, i + spokenCounts[k]!);
    i += spokenCounts[k]!;
    return { text: w, start: group[0]!.start, end: group.at(-1)!.end };
  });
}
if (!stripAudioTags(text)) {
  console.error("O guião está vazio.");
  process.exit(1);
}
if (text.length > 3000) console.warn(`! ${text.length} caracteres: o eleven_v3 pode recusar textos longos.`);

// Reel rules: check the estimated length before paying for the audio (--ignore-duration skips it).
const structured = isStructured(post);
if (structured) {
  const fmt = formatOf(post);
  const { min, max } = FORMATS[fmt];
  const est = estimateSeconds(post);
  const { rate, samples } = measuredRate();
  console.log(
    `≈ ${est.toFixed(1)} s estimados (${wordCount(post)} palavras a ${rate.toFixed(2)} p/s, ${samples} narrações medidas; formato ${fmt}: ${min}–${max} s)`,
  );
  const off = wordsOff(post, est);
  if (off > 0 && !hasFlag("ignore-duration")) {
    console.error(`✗ demasiado longo para o formato ${fmt}: corta cerca de ${off} palavras (ou usa "format": "story").`);
    process.exit(1);
  }
  if (off < 0) console.warn(`! curto para o formato ${fmt}: faltam cerca de ${-off} palavras.`);
}
if (!post.narration) {
  console.error("Este post não tem narração (é um carrossel?).");
  process.exit(1);
}
const maxPause = post.narration.maxPause ?? (structured ? 0.3 : undefined);

const { model, voiceId, stability } = post.narration;
const textHash = crypto
  .createHash("sha256")
  .update(`${model}|${voiceId}|${stability ?? ""}|${text}`)
  .digest("hex")
  .slice(0, 16);


type CharAlignment = {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
};

async function tts(): Promise<{ audio: Buffer; alignment?: CharAlignment }> {
  const res = await fetch(`${API}/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key!, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: model,
      ...(stability !== undefined && { voice_settings: { stability } }),
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs TTS ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { audio_base64: string; alignment?: CharAlignment | null };
  return { audio: Buffer.from(data.audio_base64, "base64"), alignment: data.alignment ?? undefined };
}

// Character timings -> word timings. Audio tags ([pause], [whispers]...) are not words.
function wordsFromChars(a: CharAlignment): Word[] {
  const words: Word[] = [];
  let cur: Word | null = null;
  let depth = 0;
  a.characters.forEach((ch, i) => {
    if (ch === "[") depth++;
    const inTag = depth > 0;
    if (ch === "]") depth = Math.max(0, depth - 1);
    if (inTag || /\s/.test(ch)) {
      if (cur) words.push(cur);
      cur = null;
      return;
    }
    const start = a.character_start_times_seconds[i] ?? 0;
    const end = a.character_end_times_seconds[i] ?? start;
    if (cur) {
      cur.text += ch;
      cur.end = end;
    } else cur = { text: ch, start, end };
  });
  if (cur) words.push(cur);
  return words;
}

// Fallback when the TTS response has no timestamps.
async function forcedAlignment(audio: Buffer): Promise<Word[]> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: "audio/mpeg" }), "narration.mp3");
  form.append("text", stripAudioTags(text));
  const res = await fetch(`${API}/forced-alignment`, { method: "POST", headers: { "xi-api-key": key! }, body: form });
  if (!res.ok) throw new Error(`ElevenLabs forced alignment ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { words: Word[] };
  return data.words.map((w) => ({ ...w, text: w.text.trim() })).filter((w) => w.text);
}

function segmentTimes(words: Word[]): Alignment["segments"] {
  const script = segmentsOf(post);
  const counts = script.map((s) => stripAudioTags(s.text).split(/\s+/).filter(Boolean).length);
  const total = counts.reduce((a, b) => a + b, 0);
  if (total !== words.length) {
    console.warn(`! ${words.length} palavras no áudio, ${total} no guião: cortes de imagem aproximados`);
  }
  const scale = words.length / total;
  let idx = 0;
  return script.map((s, i) => {
    const n = Math.max(1, Math.round(counts[i]! * scale));
    const first = words[Math.min(idx, words.length - 1)]!;
    const last = words[Math.min(idx + n - 1, words.length - 1)]!;
    idx += n;
    return { id: s.id, start: first.start, end: last.end };
  });
}

// Cut every pause longer than maxPause down to maxPause, keeping a little air on both sides.
function tighten(raw: Alignment, maxPause: number | undefined): Alignment {
  if (!maxPause) {
    fs.copyFileSync(rawMp3, mp3);
    return raw;
  }
  const AFTER = maxPause * 0.6; // keep after a word ends (tails are often cut early by the timings)
  const BEFORE = maxPause - AFTER;
  const words = raw.words;
  const keep: [number, number][] = [];
  // Structured reels start talking at second 0 (the hook is on screen from frame 0).
  let start = Math.max(0, (words[0]?.start ?? 0) - (structured ? 0.03 : BEFORE));
  for (let i = 0; i < words.length - 1; i++) {
    const gap = words[i + 1]!.start - words[i]!.end;
    if (gap > maxPause) {
      keep.push([start, words[i]!.end + AFTER]);
      start = words[i + 1]!.start - BEFORE;
    }
  }
  keep.push([start, (words.at(-1)?.end ?? 0) + 0.4]);

  // Map a raw timestamp to the cut audio.
  const map = (t: number) => {
    let removed = keep[0]![0];
    for (let k = 0; k < keep.length; k++) {
      const [a, b] = keep[k]!;
      if (t <= b || k === keep.length - 1) return Math.max(0, Math.min(t, b) - removed);
      removed += keep[k + 1]![0] - b;
    }
    return t;
  };

  const parts = keep.map(([a, b], k) => `[0:a]atrim=start=${a.toFixed(3)}:end=${b.toFixed(3)},asetpts=PTS-STARTPTS[p${k}]`);
  const filter = `${parts.join(";")};${keep.map((_, k) => `[p${k}]`).join("")}concat=n=${keep.length}:v=0:a=1[out]`;
  execFileSync(
    "npx",
    ["remotion", "ffmpeg", "-loglevel", "error", "-y", "-i", rawMp3, "-filter_complex", filter, "-map", "[out]", "-c:a", "libmp3lame", "-b:a", "128k", mp3],
    { cwd: ROOT, stdio: "inherit" },
  );
  const cutWords = words.map((w) => ({ ...w, start: map(w.start), end: map(w.end) }));
  const removed = raw.duration - (cutWords.at(-1)?.end ?? 0);
  console.log(`✂ ${keep.length - 1} pausas encurtadas para ${maxPause}s (−${removed.toFixed(1)} s)`);
  return {
    ...raw,
    duration: cutWords.at(-1)?.end ?? 0,
    words: cutWords,
    segments: raw.segments.map((s) => ({ ...s, start: map(s.start), end: map(s.end) })),
  };
}

let raw: Alignment | null = null;
if (!hasFlag("force") && fs.existsSync(rawMp3) && fs.existsSync(rawAlignmentFile)) {
  const prev = JSON.parse(fs.readFileSync(rawAlignmentFile, "utf8")) as Alignment;
  if (prev.textHash === textHash) {
    console.log("= áudio da ElevenLabs já está atualizado (usa --force para gerar de novo)");
    raw = prev;
  }
}

if (!raw) {
  console.log(`→ ElevenLabs ${model}, voz ${voiceId}, ${text.length} caracteres`);
  const { audio, alignment } = await tts();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(rawMp3, audio);

  let words = alignment ? wordsFromChars(alignment) : [];
  if (words.length === 0) {
    console.log("→ sem tempos na resposta; a usar forced alignment");
    words = await forcedAlignment(audio);
  }
  words = restoreWritten(words);
  raw = { textHash, duration: words.at(-1)?.end ?? 0, words, segments: segmentTimes(words) };
  fs.writeFileSync(rawAlignmentFile, JSON.stringify(raw, null, 2) + "\n");
}

const result = tighten(raw, maxPause);
fs.writeFileSync(alignmentFile, JSON.stringify(result, null, 2) + "\n");
console.log(`✓ narration.mp3 + alignment.json: ${result.words.length} palavras, ${result.duration.toFixed(1)} s`);

if (structured) {
  const real = actualSeconds(post)!;
  const { min, max } = FORMATS[formatOf(post)];
  if (real > max + 0.3) {
    console.error(`✗ o vídeo vai ter ${real.toFixed(1)} s, acima dos ${max} s do formato ${formatOf(post)}: encurta o guião.`);
    process.exit(1);
  }
  console.log(`✓ duração do vídeo: ${real.toFixed(1)} s (formato ${formatOf(post)}: ${min}–${max} s)`);
}
