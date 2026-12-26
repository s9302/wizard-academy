// What each emote looks like. Some are clips, like an attack's (clips.ts);
// the others were recorded: takes.json, worked out for our skeleton from
// Quaternius' Universal Animation Library (CC0) by scripts/takes.ts.

import * as THREE from "three";
import type { EmoteId } from "../../../shared/src/emotes.ts";
import type { Clip, Key } from "./clips.ts";
import type { Feeling } from "./face.ts";
import takes from "./takes.json";

export type Take = { ms: number; loop: boolean; frames: number[][] };
// nod: the head goes down this far; wag: the right hand, from side to side (radians).
export type Emote = { clip?: Clip; take?: Take; nod?: number; wag?: number; feel: Feeling; much: number; say?: string };

const times = (n: number, from: number, to: number, pair: (at: number, k: number) => Key[]): Key[] => Array.from({ length: n }, (_, i) => pair(from + ((to - from) * i) / n, (to - from) / n)).flat();

const UP = { rx: 2.35, rz: 0.5, re: 0.75, cz: -0.05 };
const BELLY = { rx: 0.22, ry: 0.85, re: 1.4, rz: 0.1, lx: 0.1, ly: 0.8, le: 1.55, lz: 0.1 };
const ARMS_UP = { rx: 2.75, lx: 2.75, rz: 0.3, lz: 0.3 };
const BOWED = { cx: -0.95, go: -0.1, rx: 0.95, ry: 0.85, re: 1.35, lx: -0.35, lz: 0.55, le: 0.25 };

export const EMOTE_MOVES: Record<EmoteId, Emote> = {
  wave: {
    clip: { ms: 1900, keys: [{ at: 0.16, pose: { ...UP, ry: 0.05 }, shape: "out" }, { at: 0.84, pose: { ...UP, ry: 0.05 } }] },
    wag: 0.5, feel: "joy", much: 0.7, say: "Hello!",
  },
  bow: { clip: { ms: 2300, keys: [{ at: 0.32, pose: BOWED }, { at: 0.62, pose: BOWED }] }, nod: 0.95, feel: "proud", much: 0.8 },
  cheer: {
    clip: { ms: 2100, keys: [{ at: 0.1, pose: { down: 0.1, rx: 0.9, lx: 0.9, re: 1.5, le: 1.5 } }, ...times(3, 0.1, 0.88, (at, k) => [{ at: at + k * 0.4, pose: { ...ARMS_UP, re: 0.1, le: 0.1, down: -0.03, cx: 0.12 }, shape: "out" }, { at: at + k, pose: { ...ARMS_UP, rx: 2.3, lx: 2.3, re: 1.1, le: 1.1, down: 0.08, cx: 0 } }])] },
    nod: -0.2, feel: "joy", much: 1, say: "Woo-hoo! Yes!",
  },
  laugh: {
    clip: { ms: 2600, keys: [{ at: 0.12, pose: { ...BELLY, cx: 0.14 }, shape: "out" }, ...times(6, 0.12, 0.88, (at, k) => [{ at: at + k * 0.5, pose: { ...BELLY, cx: -0.16, down: 0.03 } }, { at: at + k, pose: { ...BELLY, cx: 0.02, down: 0 } }])] },
    nod: -0.18, feel: "laugh", much: 1, say: "Ha ha ha! Ha ha ha ha!",
  },
  dance: { take: takes.dance, feel: "joy", much: 0.7 },
  yes: { take: takes.yes, feel: "proud", much: 0.8 },
  no: { take: takes.no, feel: "stern", much: 0.8 },
  arms: { take: takes.arms, feel: "stern", much: 0.6 },
  zombie: { take: takes.zombie, feel: "moan", much: 1, say: "Brains... Braaains..." },
};

// A moment of a take, between two of its poses. (The numbers are in the order
// scripts/takes.ts writes them.)
export class Stance {
  readonly place = new THREE.Vector3(); // the hips, from where they stand
  // hips, chest, head, then for the left arm and the right: arm, elbow, hand.
  readonly turns = Array.from({ length: 9 }, () => new THREE.Quaternion());
  readonly feet = [0, 1].map(() => ({ at: new THREE.Vector3(), pitch: 0, heading: 0 })); // (up from the ground)

  read(t: Take, ms: number): void {
    const last = t.frames.length - 1;
    const x = (t.loop ? (ms % t.ms) / t.ms : Math.min(1, ms / t.ms)) * last;
    const i = Math.min(last - 1, Math.floor(x));
    const [a, b, f] = [t.frames[i], t.frames[i + 1], x - i];
    const at = (k: number) => (a[k] + (b[k] - a[k]) * f) / 1000;
    this.place.set(at(0), at(1), at(2));
    this.turns.forEach((q, n) => q.set(at(3 + n * 4), at(4 + n * 4), at(5 + n * 4), at(6 + n * 4)).normalize());
    this.feet.forEach((foot, n) => {
      const k = 39 + n * 5;
      foot.at.set(at(k), at(k + 1), at(k + 2));
      foot.pitch = at(k + 3);
      foot.heading = at(k + 4);
    });
  }
}
