// How the big ones on two legs move: the golems and the Storm Tyrant. Slow,
// long steps; the whole body drops onto each foot as it lands and sways over
// the one it stands on, and the arms swing late, like the weights they are.

import * as THREE from "three";
import { type Attacks, type Channel, Creature, type Doing, Feet, type Joints, Posture, shortfall, Space, stand, type Stance } from "./creature.ts";
import { clamp, easing, mix, smooth, Spring, table, wrap } from "./ease.ts";

const TAU = Math.PI * 2;

// The gait of someone with legs REF long, by speed; longer legs step slower.
const REF = 0.83;
const cadence = table([[0.2, 0.6], [1.1, 0.9], [2, 1.28], [2.6, 1.5], [3.4, 1.7]]);
const duty = table([[0, 0.66], [1.1, 0.62], [2.5, 0.55], [3.4, 0.5]]);
const TURNS = [0, 0.5]; // left, right

export type Frame = {
  floor: number; // the ground, from its middle
  bones: { upper: number; lower: number; sole: number };
  wide: number; // each foot, out from under the middle
  rest: Stance;
  swing: [number, number]; // how much the right and left arm swing with its steps
  attacks: Attacks;
  wrist?: THREE.Object3D; // turns what it holds
  leaps?: boolean; // it can be in the air
  // A foot (or a blow) comes down here (from its middle), this hard: dust and a thud.
  thud?: (x: number, z: number, hard: number) => void;
  backMs?: number;
};

const DOWN: Record<string, boolean> = { slam: true, leap: true };

export class Giant extends Creature {
  private o: Frame;
  private pose: Posture;
  private feet: Feet;
  private long: number;
  private space = new Space();
  private legs: { leg: THREE.Object3D; knee: THREE.Object3D; foot: THREE.Object3D; side: number }[];
  private weight = new Spring(120, 13); // the body, dropping onto its feet
  private drop = 0;
  private air = 0;
  private flying = false;
  private struck = true;
  private facing = 0; // the hips, against the way it faces: they turn later
  private lastYaw: number | null = null;

  constructor(joints: Joints, o: Frame) {
    super(joints, o.backMs ?? 750);
    this.o = o;
    this.pose = new Posture(this.act, o.attacks, o.rest);
    this.long = o.bones.upper + o.bones.lower;
    this.feet = new Feet([[-o.wide, 0], [o.wide, 0]], o.floor, this.long * 0.62);
    this.legs = [["L", -1], ["R", 1]].map(([n, side]) => ({ leg: joints[`leg${n}`], knee: joints[`knee${n}`], foot: joints[`foot${n}`], side: side as number }));
  }

  protected move(d: Doing): void {
    const { act, j, t, feet, o, long } = this;
    const { dt } = d;
    const slow = Math.sqrt(REF / long);
    const pace = this.speed * slow; // as fast as this would be with ordinary legs

    // In the air?
    const below = o.leaps ? (d.ground?.(d.x, d.y + o.floor, d.z, 1, 60) ?? null) : null;
    const high = below === null ? 0 : d.y + o.floor - below;
    const flying = high > 0.5 || (this.flying && high > 0.15);
    if (this.flying && !flying) {
      feet.reset();
      this.weight.v -= long * 3.2;
      o.thud?.(0, 0, 1);
    }
    this.flying = flying;
    if (flying) act.sustain(d.now);
    this.air += ((flying ? 1 : 0) - this.air) * easing(flying ? 9 : 22, dt);
    const { air } = this;

    const dut = duty(pace);
    if (!flying) feet.update(d, { cadence: cadence(pace) * slow, duty: dut, lift: long * mix(0.1, 0.17, clamp(pace / 2.5, 0, 1)), turns: TURNS }, this.turn);
    for (const i of feet.landed) {
      const hard = 0.25 + 0.3 * clamp(pace / 2.5, 0, 1);
      this.weight.v -= long * hard * 1.1;
      o.thud?.(feet.spots[i].x, feet.spots[i].z, hard);
    }
    // The end of a slam.
    if (act.since(d.now) < 0.08) this.struck = false;
    else if (!this.struck) {
      this.struck = true;
      if (DOWN[act.kind] && act.hit > 0.5) {
        this.weight.v -= long * 1.4;
        o.thud?.(0, -long * 1.6, 1);
      }
    }

    const go = feet.go * (1 - air);
    const at = TAU * feet.phase;
    const over = Math.cos(at - Math.PI * dut) * go; // 1: over its left foot, -1: over its right one
    const wave = Math.cos(at) * go; // 1: left foot and right arm forward
    const late = Math.cos(at - 0.7) * go;
    const breath = Math.sin(t * 1.3);
    this.pose.step(dt);
    const P = (ch: Channel, sway = 0) => this.pose.get(ch, sway);

    // The hips turn after the rest of it, with its feet.
    if (this.lastYaw !== null) this.facing = clamp(this.facing - wrap(d.yaw - this.lastYaw), -0.7, 0.7);
    this.lastYaw = d.yaw;
    this.facing -= this.facing * easing(4, dt);

    const b = j.body;
    this.weight.step(0, dt);
    const reach = smooth(Math.abs(over)) * 0.02 * long;
    b.position.set(-0.07 * long * over, this.weight.x + reach + breath * 0.006 * long - (0.03 + P("sink")) * long - this.drop, -P("go") * long);
    b.rotation.set(clamp(-this.pushF * 0.012 - this.fwd * 0.012, -0.16, 0.16) * (1 - air), 0, 0.055 * over);
    j.hips.rotation.set(0, this.facing - 0.17 * wave, -0.05 * over);
    j.chest.rotation.set(P("cx") + 0.015 * breath + this.jolt.x * 0.35 - 0.1 * this.weight.x * (1 - air), P("cy") + 0.2 * wave + this.facing * 0.35, P("cz") - 0.07 * over);
    const tip = b.rotation.x + j.chest.rotation.x;
    // It looks where it's turning before it gets there.
    const idle = (1 - go) * (1 - Math.max(act.up, act.hit)) * 0.35 * Math.sin(t * 0.4) * Math.sin(t * 0.17);
    j.head.rotation.set(clamp(-tip * 0.75, -0.7, 0.7) + this.jolt.x * 0.8, clamp(this.turn * 0.18, -0.4, 0.4) - j.chest.rotation.y * 0.6 + idle, 0);
    if (j.jaw) j.jaw.rotation.x = -(0.02 + 0.32 * Math.max(act.up * 0.8, act.hit));

    // Arms.
    const [swingR, swingL] = o.swing;
    j.armR.rotation.set(P("rx", 0.34 * late * swingR), P("ry"), P("rz", 0.03 * breath + 0.25 * air));
    j.armL.rotation.set(P("lx", -0.34 * late * swingL), -P("ly"), -P("lz", 0.03 * breath + 0.35 * air));
    j.elbowR.rotation.x = Math.max(0.02, P("re", 0.14 * Math.max(0, late) * swingR));
    j.elbowL.rotation.x = Math.max(0.02, P("le", 0.14 * Math.max(0, -late) * swingL));
    if (o.wrist) o.wrist.rotation.x = -Math.PI / 2 - P("rw");

    // A tabard, pushed out by the legs.
    if (j.clothF) {
      const [l, r] = feet.spots;
      const front = clamp((-Math.min(l.z, r.z) / long) * 0.55, 0, 0.6);
      const back = clamp((Math.max(l.z, r.z) / long) * 0.55, 0, 0.6);
      j.clothF.rotation.x += (front - b.rotation.x + 0.02 * breath - 0.5 * air - j.clothF.rotation.x) * easing(9, dt);
      j.clothB.rotation.x += (-back - b.rotation.x + 0.02 * breath - 0.5 * air - j.clothB.rotation.x) * easing(9, dt);
    }

    // Legs: on the ground, or drawn up under it in a leap.
    if (air > 0.002) {
      for (const [i, { side }] of this.legs.entries()) {
        const spot = feet.spots[i];
        const hang = smooth(clamp((-this.climb + 2) / 8, 0, 1)); // reaching for the ground on the way down
        spot.x = mix(spot.x, side * o.wide, air);
        spot.y = mix(spot.y, o.floor + long * mix(side > 0 ? 0.5 : 0.3, 0.06, hang), air);
        spot.z = mix(spot.z, long * mix(side > 0 ? -0.35 : 0.35, side > 0 ? -0.18 : 0.1, hang), air);
      }
    }
    this.space.of(b, j.hips);
    const short = flying ? -1 : shortfall(this.space, this.legs.map(({ leg }, i) => ({ leg, spot: feet.spots[i], load: feet.load(i) })), long, o.bones.sole);
    const lower = clamp(this.drop + short, 0, long * 0.35);
    this.drop += (lower - this.drop) * easing(lower > this.drop ? 24 : 7, dt);
    for (const [i, { leg, knee, foot, side }] of this.legs.entries()) {
      stand(this.space, leg, knee, foot, feet.spots[i], o.bones, this.facing * 0.7 - side * 0.14, true, -mix(0.4 * feet.hang(i), 0.6, air));
    }
  }

  // Its knees give, and it topples forward.
  fall(ms: number, floor: number, thick: number): void {
    const { j, long } = this;
    const buckle = smooth(ms / 380);
    const k = clamp((ms - 260) / 620, 0, 1);
    const over = k * k;
    const bounce = k >= 1 ? 0.03 * Math.sin(clamp((ms - 880) / 240, 0, 1) * Math.PI) : 0;
    j.body.rotation.x = -(over - bounce) * (Math.PI / 2) * 0.96;
    j.body.rotation.z = 0.06 * buckle;
    const tall = -floor - long * 0.4 * buckle * (1 - over); // its middle, above its feet
    j.body.position.set(0, floor + Math.max(thick, tall * Math.cos(j.body.rotation.x)), -tall * Math.sin(-j.body.rotation.x) * 0.9);
    for (const { leg, knee, foot } of this.legs) {
      leg.rotation.set(0.9 * buckle * (1 - over), 0, 0);
      knee.rotation.set(-1.7 * buckle * (1 - over), 0, 0);
      foot.rotation.set(0.7 * buckle * (1 - over) - 0.5 * over, 0, 0);
    }
    const fling = Math.sin(k * Math.PI);
    j.armR.rotation.set(1.3 * fling, 0, 0.3 + 0.5 * over);
    j.armL.rotation.set(1.5 * fling, 0, -0.3 - 0.4 * over);
    const loose = easing(4.5, this.passed(ms));
    j.elbowR.rotation.x -= (j.elbowR.rotation.x - 0.15) * loose;
    j.elbowL.rotation.x -= (j.elbowL.rotation.x - 0.15) * loose;
    if (this.o.wrist) this.o.wrist.rotation.x += (-Math.PI - this.o.wrist.rotation.x) * loose; // (what it held falls flat)
    j.head.rotation.set(-0.35 * buckle * (1 - over) + 0.2 * over, 0.3 * over, 0);
  }
}

// ---- The golems ----

const GOLEM_ATTACKS: Attacks = {
  // Both fists up over its head, and down.
  slam: {
    up: { rx: 2.75, ry: 0.12, rz: 0.1, re: 0.6, lx: 2.75, ly: 0.12, lz: 0.1, le: 0.6, cx: 0.3, sink: 0.06, go: -0.08 },
    hit: { rx: 1.12, ry: 0.22, rz: -0.02, re: 0.12, lx: 1.12, ly: 0.22, lz: -0.02, le: 0.12, cx: -0.74, sink: 0.3, go: 0.3 },
  },
  // A handful of rocks, thrown.
  throw: {
    up: { rx: 2.5, re: 1.3, cy: -0.4, cx: 0.15 },
    hit: { rx: 1.5, re: 0.08, lx: 1.35, le: 0.15, cx: -0.3, cy: 0.3, go: 0.15 },
  },
};

export const golem = (joints: Joints, size: number, wide: number, thud?: Frame["thud"]): Giant =>
  new Giant(joints, {
    floor: -1.4 * size,
    bones: { upper: 0.43 * size, lower: 0.4 * size, sole: 0.17 * size },
    wide: 0.36 * size * wide,
    rest: { rx: 0.05, rz: 0.12, re: 0.28, lx: 0.05, lz: 0.12, le: 0.28, cx: -0.08 },
    swing: [1, 1],
    attacks: GOLEM_ATTACKS,
    thud,
  });

// ---- The Storm Tyrant ----

const TYRANT_ATTACKS: Attacks = {
  // The maul, up over its head in both hands, and down.
  slam: {
    up: { rx: 2.85, ry: 0.15, rz: 0, re: 0.7, rw: -0.7, lx: 2.6, ly: 0.75, lz: 0, le: 0.95, cx: 0.3, sink: 0.05, go: -0.08 },
    hit: { rx: 1.15, ry: 0.25, rz: 0, re: 0.12, rw: 0.75, lx: 1.1, ly: 0.75, lz: 0, le: 0.35, cx: -0.62, sink: 0.3, go: 0.28 },
  },
  // Down, to jump; then up.
  leap: {
    up: { rx: -0.45, rz: 0.35, re: 1.1, rw: -0.35, lx: -0.7, lz: 0.35, le: 0.5, cx: -0.5, sink: 0.42 },
    hit: { rx: 2.6, re: 0.5, rw: -0.3, lx: 2.2, lz: 0.4, le: 0.3, cx: 0.18, sink: -0.05 },
  },
  throw: {
    up: { lx: -0.6, le: 1.4, cy: 0.5 },
    hit: { lx: 1.6, ly: 0.15, le: 0.05, cx: -0.25, cy: -0.5, go: 0.15 },
  },
  // Arms drawn in, then flung wide.
  cast: {
    up: { rx: 1.3, ry: 0.7, re: 1.9, rw: 0.2, lx: 1.3, ly: 0.8, le: 1.9, cx: -0.3, sink: 0.12 },
    hit: { rx: 1.0, ry: -0.3, rz: 1.1, re: 0.2, rw: 1.0, lx: 1.0, ly: -0.3, lz: 1.2, le: 0.1, cx: 0.28 },
  },
  // The maul held up to the sky.
  call: {
    up: { rx: 2.7, rz: 0.15, re: 0.25, rw: 1.2, lx: 0.9, lz: 0.9, le: 0.6, cx: 0.26 },
    hit: { rx: 2.95, rz: 0.1, re: 0.02, rw: 1.45, lx: 1.2, lz: 1.15, le: 0.3, cx: 0.34, sink: -0.02 },
  },
};

export const tyrant = (joints: Joints, thud: Frame["thud"]): Giant =>
  new Giant(joints, {
    floor: -3,
    bones: { upper: 1.08, lower: 1.0, sole: 0.34 },
    wide: 0.78,
    // The maul rests on its shoulder.
    rest: { rx: 0.2, ry: 0.05, rz: 0.22, re: 1.95, rw: -0.42, lx: 0.02, lz: 0.16, le: 0.35, cx: -0.04 },
    swing: [0.2, 1.15],
    attacks: TYRANT_ATTACKS,
    wrist: joints.grip,
    leaps: true,
    thud,
    backMs: 700,
  });
