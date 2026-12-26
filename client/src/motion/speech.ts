// What a mouth does while saying a line of text. The letters are turned into
// sounds, and the sounds into mouth shapes ("visemes"), by lipsync-en.js from
// the TalkingHead project; this gives each its moment and blends them.

import { SHAPES, type Shape } from "../graphics/faceMoves.ts";
import { type Heard, LOUD_MS } from "../audio/voice.ts";
import { LipsyncEn, type Viseme } from "../lib/lipsync-en.js";

const MOUTHS: Record<Viseme, Partial<Record<Shape, number>>> = {
  aa: { open: 0.85, part: 0.1 },
  E: { open: 0.45, part: 0.2, out: 0.3 },
  I: { open: 0.18, part: 0.35, out: 0.5 },
  O: { open: 0.6, pucker: 0.65 },
  U: { open: 0.22, pucker: 1 },
  PP: { press: 1 },
  SS: { open: 0.06, part: 0.5, out: 0.25 },
  TH: { open: 0.28, part: 0.2 },
  DD: { open: 0.22, part: 0.25 },
  FF: { open: 0.08, part: 0.25, tuck: 1 },
  kk: { open: 0.35, part: 0.1 },
  nn: { open: 0.2, part: 0.2 },
  RR: { open: 0.22, pucker: 0.45 },
  CH: { open: 0.12, part: 0.4, pucker: 0.55 },
};
const VOWELS: Viseme[] = ["aa", "E", "I", "O", "U"];
const SOUND = 74; // ms for an average one
const STOP = 330; // the breath after a sentence
const COMMA = 170;

type Moment = { at: number; ms: number; shape: Float32Array | null }; // (null: a pause)
export type Speech = { ms: number; moments: Moment[]; next: number; loud: Float32Array | null };

const SHAPED = Object.fromEntries(Object.entries(MOUTHS).map(([v, mix]) => [v, Float32Array.from(SHAPES, (s) => mix[s] ?? 0)])) as Record<Viseme, Float32Array>;
let reader: LipsyncEn | null = null;

// heard: the recording it goes with. The words are spread over as long as that
// takes, and the mouth opens as far as it is loud.
export function speak(text: string, heard: Heard | null = null): Speech {
  reader ??= new LipsyncEn();
  const moments: Moment[] = [];
  let at = 60;
  // (Stage directions, *yawns*, aren't said.)
  const said = reader.preProcessText(text.replace(/\*[^*]*\*/g, " ").replace(/[‘’]/g, "'"));
  for (const [piece] of said.matchAll(/[\p{L}\p{M}']+|[.!?…]+|[,;:—–]|\.{3}/gu)) {
    if (/^[.!?…]/.test(piece) || /^[,;:—–]/.test(piece)) {
      const ms = /^[,;:—–]/.test(piece) ? COMMA : STOP;
      moments.push({ at, ms, shape: null });
      at += ms;
      continue;
    }
    const { visemes, durations } = reader.wordsToVisemes(piece);
    visemes.forEach((v, i) => {
      // (The last vowel of a word is drawn out a little.)
      const ms = durations[i] * SOUND * (i >= visemes.length - 2 && VOWELS.includes(v) ? 1.25 : 1);
      moments.push({ at, ms, shape: SHAPED[v] ?? null });
      at += ms;
    });
    at += 22;
  }
  while (moments.length && !moments[moments.length - 1].shape) at = moments.pop()!.at;
  if (!moments.length) at = 0;
  if (heard && at) {
    const slower = heard.ms / at;
    for (const m of moments) {
      m.at *= slower;
      m.ms *= slower;
    }
    at = heard.ms;
  }
  return { ms: at, moments, next: 0, loud: heard?.loud ?? null };
}

// The mouth this long into it: how much of each shape, and how much it's
// talking at all (0 in a pause). Asked for in order, so it keeps its place.
const mouth = { by: new Float32Array(SHAPES.length), much: 0 };
export function mouthAt(s: Speech, ms: number): typeof mouth {
  mouth.by.fill(0);
  mouth.much = 0;
  if (ms >= s.ms || ms < 0) return mouth;
  if (s.next && s.moments[s.next - 1].at > ms) s.next = 0;
  while (s.next < s.moments.length && s.moments[s.next].at + s.moments[s.next].ms * 1.4 < ms) s.next++;
  // Each comes on before the last is gone: mouths are always on their way to
  // the next sound.
  let sum = 0;
  for (let i = s.next; i < s.moments.length && s.moments[i].at - 45 < ms; i++) {
    const m = s.moments[i];
    const k = Math.min((ms - m.at + 45) / 60, (m.at + m.ms * 1.4 - ms) / (m.ms * 0.4 + 30));
    if (k <= 0) continue;
    const w = Math.min(1, k);
    sum += w;
    if (!m.shape) continue;
    mouth.much += w;
    for (let j = 0; j < SHAPES.length; j++) mouth.by[j] += m.shape[j] * w;
  }
  if (sum > 0) {
    if (mouth.much > 0) for (let j = 0; j < SHAPES.length; j++) mouth.by[j] /= mouth.much;
    mouth.much /= Math.max(1, sum);
  }
  if (s.loud) mouth.much *= Math.min(1, (s.loud[Math.floor(ms / LOUD_MS)] ?? 0) * 1.6);
  return mouth;
}
