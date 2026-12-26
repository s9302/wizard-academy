// Bodies of different builds, all bent from the one that every outfit is made
// for: a boy's (as it's made), a girl's, and Hagrid's, each of them skinnier or
// more muscular (the Wardrobe's Buffness slider). Whatever people wear is
// bent along with them, so all clothes fit everybody. Heads stay as they are,
// and everyone is as tall as before (and as easy to hit).
//
// (In meters from the middle of the body, standing straight, arms hanging
// down: y up, looking toward -z. The skeleton is in motion/rig.ts.)

import * as THREE from "three";
import type { Build } from "../../../shared/src/appearance.ts";
import { FOREARM, HIP_X, SHOULDER_X, SHOULDER_Y, UPPER_ARM } from "../motion/rig.ts";

// From the bottom up: [height, how wide (1: as it's made), how deep in front, and behind].
type Trunk = readonly (readonly [number, number, number, number])[];
type Bend = {
  trunk: Trunk;
  arm: number; // how thick
  hand: number;
  leg: number;
  skirt: number; // how wide a robe hangs by itself
  chest?: number; // how far a grown woman's stands out under her clothes (m)
};
// Narrow shoulders and a slim waist over wider hips.
const GIRL: Bend = {
  trunk: [[-0.9, 1.1, 1.06, 1.08], [-0.12, 1.12, 1.04, 1.1], [-0.02, 1, 0.95, 1.02], [0.09, 0.77, 0.86, 0.88], [0.18, 0.77, 0.9, 0.85], [0.3, 0.81, 0.97, 0.85], [0.42, 0.83, 0.93, 0.88], [0.5, 0.86, 0.9, 0.9], [0.58, 0.89, 0.92, 0.92]],
  arm: 0.84,
  hand: 0.9,
  leg: 0.95,
  skirt: 1.09,
};
const BENDS: Record<Build, Bend> = {
  boy: { trunk: [[-0.9, 1, 1, 1], [0.58, 1, 1, 1]], arm: 1, hand: 1, leg: 1, skirt: 1 },
  girl: { ...GIRL, chest: 0.034 },
  pupil: GIRL,
  // Like a wardrobe, with a belly.
  giant: {
    trunk: [[-0.9, 1.3, 1.3, 1.2], [-0.15, 1.36, 1.5, 1.3], [0.02, 1.42, 1.85, 1.35], [0.14, 1.46, 1.95, 1.35], [0.28, 1.46, 1.65, 1.38], [0.42, 1.44, 1.4, 1.4], [0.5, 1.38, 1.3, 1.35], [0.58, 1.25, 1.2, 1.25]],
    arm: 1.45,
    hand: 1.35,
    leg: 1.35,
    skirt: 1.3,
  },
};

// All the way buff, or skinny: how much is added to that (0.2: a fifth). Muscle
// goes on the shoulders, chest and arms, and hardly any on the waist.
// upper, fore: the thickest spot of the upper arm and the forearm.
type Muscle = Omit<Bend, "arm" | "chest"> & { arm: number; upper: number; fore: number };
const BUFF: Muscle = {
  trunk: [[-0.9, 0.05, 0.05, 0.05], [-0.1, 0.05, 0.04, 0.12], [0.08, 0.05, 0.03, 0.06], [0.2, 0.13, 0.12, 0.13], [0.34, 0.23, 0.3, 0.24], [0.44, 0.24, 0.27, 0.27], [0.5, 0.24, 0.22, 0.28], [0.58, 0.2, 0.18, 0.2]],
  arm: 0.14,
  upper: 0.42,
  fore: 0.24,
  hand: 0.08,
  leg: 0.2,
  skirt: 0.05,
};
const SKINNY: Muscle = {
  trunk: [[-0.9, -0.05, -0.05, -0.05], [-0.1, -0.09, -0.08, -0.12], [0.08, -0.13, -0.14, -0.12], [0.2, -0.14, -0.14, -0.13], [0.34, -0.12, -0.13, -0.12], [0.44, -0.1, -0.1, -0.1], [0.58, -0.08, -0.08, -0.08]],
  arm: -0.2,
  upper: -0.06,
  fore: 0,
  hand: -0.06,
  leg: -0.16,
  skirt: -0.06,
};

const bump = (y: number, middle: number, long: number): number => Math.exp(-(((y - middle) / long) ** 2));
const smooth = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

// Looked up for every corner of the mesh, so it's worked out beforehand.
const LOW = -0.95;
const HIGH = 0.8;
const STEPS = 350;
const STEP = (HIGH - LOW) / STEPS;
const COLUMNS = 4;
const ARM = 3;
const WRIST = SHOULDER_Y - UPPER_ARM - FOREARM + 0.08;

export type Limbs = { arm: number; leg: number; head: number; side: number }; // how much of a corner hangs from each; side: 1 right, -1 left

export class BodyShape {
  readonly shoulders: number; // how far each is from the middle
  readonly hand: number;
  readonly skirt: number;
  private readonly leg: number;
  private readonly chest: number;
  // At every height: how wide, deep in front, deep behind, and how thick an arm is.
  private readonly table = new Float32Array((STEPS + 1) * COLUMNS);

  // buff: -1 (skinny) to 1.
  constructor(build: Build, buff: number) {
    const b = BENDS[build];
    const m = buff < 0 ? SKINNY : BUFF;
    const much = Math.abs(buff);
    this.hand = b.hand * (1 + m.hand * much);
    this.chest = b.chest ?? 0;
    this.leg = b.leg * (1 + m.leg * much);
    this.skirt = b.skirt * (1 + m.skirt * much);
    for (let i = 0; i <= STEPS; i++) {
      const y = LOW + i * STEP;
      for (let c = 0; c < 3; c++) this.table[i * COLUMNS + c] = along(b.trunk, y, c + 1) * (1 + along(m.trunk, y, c + 1) * much);
      // Down an arm; then the hand.
      const arm = b.arm * (1 + (m.arm + m.upper * bump(y, 0.32, 0.11) + m.fore * bump(y, 0.09, 0.07)) * much);
      this.table[i * COLUMNS + ARM] = arm + (this.hand - arm) * smooth((WRIST + 0.04 - y) / 0.08);
    }
    this.shoulders = SHOULDER_X * this.at(SHOULDER_Y, 0);
  }

  private at(y: number, what: number): number {
    const at = Math.max(0, Math.min(STEPS - 0.001, (y - LOW) / STEP));
    const i = Math.floor(at);
    const a = this.table[i * COLUMNS + what];
    return a + (this.table[(i + 1) * COLUMNS + what] - a) * (at - i);
  }

  private slope(y: number, what: number): number {
    return (this.at(y + STEP, what) - this.at(y - STEP, what)) / (2 * STEP);
  }

  // Moves a corner, and turns the way it faces (n). on: what it hangs from.
  apply(v: THREE.Vector3, n: THREE.Vector3 | null, on: Limbs): void {
    const { x, y, z } = v;
    const trunk = 1 - on.arm - on.leg - on.head;
    const deep = z < 0 ? 1 : 2;
    // Arms and legs get thicker round their own middle.
    const arm = this.at(y, ARM);
    const shoulder = on.side * SHOULDER_X;
    const hip = on.side * HIP_X;
    const kx = this.at(y, 0) * trunk + on.head + arm * on.arm + this.leg * on.leg;
    const kz = this.at(y, deep) * trunk + on.head + arm * on.arm + this.leg * on.leg;
    v.x = x * kx + on.arm * (on.side * this.shoulders - shoulder * arm) + on.leg * hip * (1 - this.leg);
    v.z = z * kz;
    // (Cloth hangs over it in one soft curve.)
    const out = z < 0 ? this.chest * trunk * smooth(-z / 0.08) : 0;
    const swells = out > 0 && y > 0.1 && y < 0.6;
    if (swells) v.z -= out * chestAt(v.x, y);
    if (!n) return;
    // (Where it gets narrower going up, the side of it looks up a little.)
    const swell = on.arm ? this.slope(y, ARM) * on.arm : 0;
    const sx = x * trunk * this.slope(y, 0) + (x - shoulder) * swell;
    const sz = z * (trunk * this.slope(y, deep) + swell);
    n.set(n.x / kx, n.y - (n.x * sx) / kx - (n.z * sz) / kz, n.z / kz);
    if (swells) {
      const e = 0.004;
      n.x += ((chestAt(v.x + e, y) - chestAt(v.x - e, y)) / (2 * e)) * out * n.z;
      n.y += ((chestAt(v.x, y + e) - chestAt(v.x, y - e)) / (2 * e)) * out * n.z;
    }
    n.normalize();
  }
}

// 0..1: slopes gently from above, rounder below, and nearly level across.
function chestAt(x: number, y: number): number {
  const side = Math.abs(x);
  const across = side > 0.06 ? bump(side, 0.06, 0.06) : 1 - 0.18 * (1 - side / 0.06) ** 2;
  return across * bump(y, 0.325, y > 0.325 ? 0.095 : 0.065);
}

// One column of a trunk at some height.
function along(trunk: Trunk, y: number, c: number): number {
  if (y <= trunk[0][0]) return trunk[0][c];
  const k = trunk.findIndex((r) => r[0] >= y);
  if (k < 0) return trunk[trunk.length - 1][c];
  const [lo, hi] = [trunk[k - 1], trunk[k]];
  return lo[c] + (hi[c] - lo[c]) * smooth((y - lo[0]) / (hi[0] - lo[0]));
}

// buff: -100 to 100. (null: a body as it's made.)
export function bodyShape(build: Build = "boy", buff = 0): BodyShape | null {
  if (!(build in BENDS) || (build === "boy" && !buff)) return null;
  return new BodyShape(build, Math.max(-1, Math.min(1, buff / 100)));
}
