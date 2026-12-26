// What a face does: the expression someone chose to wear, feelings that pass
// over it (being hit, winning), and the mouth while they talk. Each is an
// amount of every shape (graphics/faceMoves.ts); this eases between them.

import { FACE_NUMBERS, SHAPES, type Shape } from "../graphics/faceMoves.ts";
import { model } from "../graphics/models.ts";
import { clamp, easing, smooth } from "./ease.ts";
import { mouthAt, type Speech } from "./speech.ts";

type Look = { by: number[]; lids: [number, number] };
type Mix = Partial<Record<Shape, number | [number, number]>> & { lids?: number | [number, number] };

// Feelings: how they look (instead of the usual face), how fast they come on
// and go again (per second).
const FEELINGS = {
  hurt: { mix: { out: 0.7, up: -0.35, part: 0.95, open: 0.1, cheek: 1.1, brow: -0.7, tilt: 0.75, lids: 0.72 }, on: 40, off: 7 },
  effort: { mix: { out: 0.45, up: -0.3, part: 0.7, cheek: 0.5, brow: -0.6, tilt: 0.9, lids: 0.26 }, on: 30, off: 6 },
  casting: { mix: { open: 0.35, pucker: 0.25, brow: -0.35, tilt: 0.7, lids: 0.1 }, on: 26, off: 6 },
  joy: { mix: { out: 1.05, up: 1.05, open: 0.75, cheek: 1.35, brow: 0.45, lids: 0.2 }, on: 10, off: 3 },
  shock: { mix: { out: -0.6, open: 1.15, brow: 1.1, tilt: -0.15, lids: -0.08 }, on: 24, off: 4 },
  sad: { mix: { up: -0.75, brow: 0.35, tilt: -0.7, lids: 0.3 }, on: 6, off: 2.5 },
  laugh: { mix: { out: 1, up: 1.1, open: 0.95, cheek: 1.6, brow: 0.35, lids: 0.6 }, on: 12, off: 4 },
  proud: { mix: { out: 0.6, up: 0.8, cheek: 0.7, brow: 0.35, lids: 0.3 }, on: 8, off: 3 },
  stern: { mix: { press: 0.3, brow: -0.45, tilt: 0.75, lids: 0.2 }, on: 8, off: 3 },
  moan: { mix: { out: -0.35, open: 0.85, brow: 0.3, tilt: -0.55, lids: 0.42 }, on: 6, off: 4 },
  asleep: { mix: { open: 0.12, brow: -0.1, tilt: -0.2, lids: 1 }, on: 3, off: 4 },
  out: { mix: { open: 0.45, up: -0.2, brow: 0.15, tilt: -0.3, lids: 1 }, on: 9, off: 9 },
} satisfies Record<string, { mix: Mix; on: number; off: number }>;
export type Feeling = keyof typeof FEELINGS;

const MOUTH = SHAPES.map((s) => !["cheek", "brow", "tilt"].includes(s));

function numbers(mix: Mix): { by: Float32Array; lids: [number, number] } {
  const by = new Float32Array(FACE_NUMBERS);
  SHAPES.forEach((s, i) => {
    const v = mix[s] ?? 0;
    [by[i * 2], by[i * 2 + 1]] = typeof v === "number" ? [v, v] : v;
  });
  const l = mix.lids ?? 0;
  return { by, lids: typeof l === "number" ? [l, l] : l };
}
const FELT = Object.fromEntries(Object.entries(FEELINGS).map(([k, f]) => [k, numbers(f.mix)])) as Record<Feeling, ReturnType<typeof numbers>>;

export class Face {
  // How much of each shape shows, against how the head is stored: what the
  // shader wants (right, left, right...).
  readonly weights = new Float32Array(FACE_NUMBERS);
  readonly lids: [number, number]; // how far each is down (1: shut)
  private readonly usual: Look;
  private readonly bind: number[];
  private readonly now = new Float32Array(FACE_NUMBERS); // eased
  private feeling: Feeling | null = null;
  private until = 0;
  private strength = 0;
  private fade = 4; // how fast the last one goes
  private speech: Speech | null = null;
  private saidAt = 0;
  private last = 0;
  private odd = Math.random() * 1000;

  constructor(name: string) {
    const { faces, bind } = model("head").extra as { faces: Record<string, Look>; bind: number[] };
    this.usual = faces[name] ?? faces.smile;
    this.bind = bind;
    this.lids = [...this.usual.lids];
    this.now.set(this.usual.by);
    this.write();
  }

  // Something passes over it for a while.
  feel(what: Feeling, now: number, ms: number, strength = 1): void {
    this.feeling = what;
    this.until = now + ms;
    this.strength = strength;
    this.fade = FEELINGS[what].off;
  }

  say(speech: Speech | null, now: number): void {
    this.speech = speech;
    this.saidAt = now;
  }

  // Still in the middle of saying something?
  speaking(now: number): boolean {
    return !!this.speech && now - this.saidAt < this.speech.ms;
  }

  // steady: a feeling for as long as this is given (asleep, knocked out).
  update(now: number, steady: Feeling | null = null): void {
    const dt = clamp((now - this.last) / 1000, 0, 0.25);
    this.last = now;
    if (this.feeling && now > this.until) this.feeling = null;
    const what = steady ?? this.feeling;
    const felt = what ? FELT[what] : null;
    const much = steady ? 1 : this.strength;
    const k = easing(what ? FEELINGS[what].on : this.fade, dt);
    const spoken = !steady && this.speech ? mouthAt(this.speech, now - this.saidAt) : null;
    if (this.speech && now - this.saidAt > this.speech.ms + 400) this.speech = null;
    // Nobody's face is ever quite still: brows and the corners of the mouth
    // drift, and brows go up on the odd word.
    const t = now / 1000 + this.odd;
    const drift = steady ? 0 : Math.sin(t * 0.43) * Math.sin(t * 0.19);
    const stress = spoken ? smooth(Math.sin(t * 2.1) * 2 - 0.7) * 0.4 : 0;
    const quick = easing(26, dt);
    for (let i = 0; i < SHAPES.length; i++) {
      for (let side = 0; side < 2; side++) {
        const n = i * 2 + side;
        let want = felt ? this.usual.by[n] + (felt.by[n] - this.usual.by[n]) * much : this.usual.by[n];
        if (SHAPES[i] === "brow") want += drift * 0.12 + stress;
        else if (SHAPES[i] === "up") want += drift * 0.1;
        // Words shape the mouth; what's felt still tugs at its corners.
        if (spoken && MOUTH[i]) want = want * (1 - spoken.much * (SHAPES[i] === "up" ? 0.45 : 0.85)) + spoken.by[i] * spoken.much;
        this.now[n] += (want - this.now[n]) * (spoken && MOUTH[i] ? quick : k);
      }
    }
    for (let side = 0; side < 2; side++) {
      const usual = this.usual.lids[side];
      const want = felt ? usual + (felt.lids[side] - usual) * much : usual;
      this.lids[side] += (want - this.lids[side]) * k;
    }
    this.write();
  }

  private write(): void {
    for (let i = 0; i < FACE_NUMBERS; i++) this.weights[i] = this.now[i] - this.bind[i];
  }
}
