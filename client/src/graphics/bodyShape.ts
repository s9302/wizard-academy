// Bodies of different builds, all bent from the one that every outfit is made
// for: a boy's (as it's made), a girl's, and Hagrid's. Whatever people wear is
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
};
const BENDS: Record<Exclude<Build, "boy">, Bend> = {
  // Narrow shoulders and a slim waist over wider hips.
  girl: {
    trunk: [[-0.9, 1.1, 1.06, 1.08], [-0.12, 1.12, 1.04, 1.1], [-0.02, 1, 0.95, 1.02], [0.09, 0.77, 0.86, 0.88], [0.18, 0.77, 0.9, 0.85], [0.3, 0.81, 0.97, 0.85], [0.42, 0.83, 0.93, 0.88], [0.5, 0.86, 0.9, 0.9], [0.58, 0.89, 0.92, 0.92]],
    arm: 0.84,
    hand: 0.9,
    leg: 0.95,
    skirt: 1.09,
  },
  // Like a wardrobe, with a belly.
  giant: {
    trunk: [[-0.9, 1.3, 1.3, 1.2], [-0.15, 1.36, 1.5, 1.3], [0.02, 1.42, 1.85, 1.35], [0.14, 1.46, 1.95, 1.35], [0.28, 1.46, 1.65, 1.38], [0.42, 1.44, 1.4, 1.4], [0.5, 1.38, 1.3, 1.35], [0.58, 1.25, 1.2, 1.25]],
    arm: 1.45,
    hand: 1.35,
    leg: 1.35,
    skirt: 1.3,
  },
};

const smooth = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

// Looked up for every corner of the mesh, so it's worked out beforehand.
const LOW = -0.95;
const HIGH = 0.8;
const STEPS = 350;
const STEP = (HIGH - LOW) / STEPS;
const WRIST = SHOULDER_Y - UPPER_ARM - FOREARM + 0.08;

export type Limbs = { arm: number; leg: number; head: number; side: number }; // how much of a corner hangs from each; side: 1 right, -1 left

export class BodyShape {
  readonly shoulders: number; // how far each is from the middle
  readonly hand: number;
  readonly skirt: number;
  private readonly bend: Bend;
  private readonly table = new Float32Array((STEPS + 1) * 3);

  constructor(build: Exclude<Build, "boy">) {
    const b = (this.bend = BENDS[build]);
    this.hand = b.hand;
    this.skirt = b.skirt;
    for (let i = 0; i <= STEPS; i++) {
      const y = LOW + i * STEP;
      const k = Math.max(1, b.trunk.findIndex((r) => r[0] >= y));
      const [lo, hi] = y >= b.trunk[b.trunk.length - 1][0] ? [b.trunk[b.trunk.length - 1], b.trunk[b.trunk.length - 1]] : [b.trunk[k - 1], b.trunk[k]];
      const t = hi === lo ? 0 : smooth((y - lo[0]) / (hi[0] - lo[0]));
      for (let c = 0; c < 3; c++) this.table[i * 3 + c] = lo[c + 1] + (hi[c + 1] - lo[c + 1]) * t;
    }
    this.shoulders = SHOULDER_X * this.wide(SHOULDER_Y, 0);
  }

  // what: 0 sideways, 1 in front, 2 behind.
  private wide(y: number, what: number): number {
    const at = Math.max(0, Math.min(STEPS - 0.001, (y - LOW) / STEP));
    const i = Math.floor(at);
    const a = this.table[i * 3 + what];
    return a + (this.table[i * 3 + 3 + what] - a) * (at - i);
  }

  // Moves a corner, and turns the way it faces (n). on: what it hangs from.
  apply(v: THREE.Vector3, n: THREE.Vector3 | null, on: Limbs): void {
    const { x, y, z } = v;
    const trunk = 1 - on.arm - on.leg - on.head;
    const deep = z < 0 ? 1 : 2;
    const [tx, tz] = [this.wide(y, 0), this.wide(y, deep)];
    // Down an arm, thinner or thicker round its own middle; then the hand.
    const arm = this.bend.arm + (this.bend.hand - this.bend.arm) * smooth((WRIST + 0.04 - y) / 0.08);
    const leg = this.bend.leg;
    const hip = on.side * HIP_X;
    v.x = x * (tx * trunk + on.head) + on.arm * (on.side * this.shoulders + (x - on.side * SHOULDER_X) * arm) + on.leg * (hip + (x - hip) * leg);
    v.z = z * (tz * trunk + on.head + arm * on.arm + leg * on.leg);
    if (!n) return;
    // (Where it gets narrower going up, the side of it looks up a little.)
    const kx = tx * trunk + on.head + arm * on.arm + leg * on.leg;
    const kz = tz * trunk + on.head + arm * on.arm + leg * on.leg;
    const sx = (x * trunk * (this.wide(y + STEP, 0) - this.wide(y - STEP, 0))) / (2 * STEP);
    const sz = (z * trunk * (this.wide(y + STEP, deep) - this.wide(y - STEP, deep))) / (2 * STEP);
    n.set(n.x / kx, n.y - (n.x * sx) / kx - (n.z * sz) / kz, n.z / kz).normalize();
  }
}

const shapes = new Map<Build, BodyShape>();
// (null: a body as it's made.)
export function bodyShape(build: Build | undefined): BodyShape | null {
  if (!build || !(build in BENDS)) return null;
  let s = shapes.get(build);
  if (!s) shapes.set(build, (s = new BodyShape(build as Exclude<Build, "boy">)));
  return s;
}
