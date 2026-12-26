// How the animals of the Forbidden Forest move: everything on four hooves (or
// two hooves and two claws), centaurs from the waist up, and spiders.
// Grawp is a giant like any other (giants.ts).

import type * as THREE from "three";
import type { WildKind } from "../../../shared/src/levels/forestLife.ts";
import { Creature, type Doing, Feet, type Joints, shortfall, Space, stand, Tail } from "./creature.ts";
import { clamp, easing, mix, smooth, table } from "./ease.ts";
import { Giant, type Frame } from "./giants.ts";

const TAU = Math.PI * 2;

// What it's about, besides walking: 0..1 each. (hub/Wilds.ts says; the body
// gets there in its own time.)
export type Mood = { graze: number; bow: number; rear: number; look: number; talk: number }; // look: how far to the left it turns its head (radians)
export const calm = (): Mood => ({ graze: 0, bow: 0, rear: 0, look: 0, talk: 0 });

// ---- Horses, and what's built like one ----

const HOOVES: [number, number][] = [[-0.17, -0.44], [0.17, -0.44], [-0.17, 0.5], [0.17, 0.5]]; // front left, front right, back left, back right
const FLOOR = -1.15;
const BONES = { upper: 0.44, lower: 0.43, sole: 0.1 };
const LONG = BONES.upper + BONES.lower;
const HIPS = 0.5; // how far back its hips are: it rears and bows round them
const WALK = [0.25, 0.75, 0, 0.5]; // one foot after another
const TROT = [0, 0.5, 0.5, 0]; // opposite ones together
const GALLOP = [0.5, 0.62, 0, 0.12]; // both back ones, then both front ones
const cadence = table([[0.3, 0.55], [1.4, 0.9], [3.2, 1.4], [6, 1.85], [9, 2.2]]);
const duty = table([[0, 0.68], [1.4, 0.62], [3.2, 0.46], [6, 0.32], [9, 0.26]]);
const lift = table([[0.3, 0.07], [1.4, 0.12], [3.2, 0.2], [7, 0.24]]);

export class Horse extends Creature {
  readonly mood = calm();
  private readonly now = calm(); // (eased)
  private feet = new Feet(HOOVES, FLOOR, 0.5);
  private trot = 0;
  private gallop = 0;
  private drop = 0;
  private flap = 0;
  private turns = [...WALK];
  private tail: Tail;
  private onChest = new Space();
  private onHips = new Space();
  private legs: { leg: THREE.Object3D; knee: THREE.Object3D; paw: THREE.Object3D }[];
  private person: boolean; // from the waist up

  constructor(joints: Joints) {
    super(joints, 500);
    this.person = !!joints.waist;
    this.tail = new Tail([joints.tail1, joints.tail2], 7);
    this.legs = ["FL", "FR", "BL", "BR"].map((n) => ({ leg: joints[`leg${n}`], knee: joints[`knee${n}`], paw: joints[`paw${n}`] }));
  }

  protected move(d: Doing): void {
    const { j, t, feet, speed, now } = this;
    const { dt } = d;
    for (const k of ["graze", "bow", "rear", "look", "talk"] as const) now[k] += (this.mood[k] - now[k]) * easing(k === "rear" ? 9 : k === "look" ? 4.5 : 3, dt);
    const { graze, bow, rear, look } = now;
    const w = (this.trot += (smooth((speed - 2) / 1) - this.trot) * easing(5, dt));
    const g = (this.gallop += (smooth((speed - 4.6) / 1.6) - this.gallop) * easing(5, dt));
    for (let i = 0; i < 4; i++) this.turns[i] = mix(mix(WALK[i], TROT[i], w), GALLOP[i], g);
    feet.update(d, { cadence: cadence(speed), duty: duty(speed), lift: lift(speed), turns: this.turns }, this.turn);
    const { go } = feet;
    const at = TAU * feet.phase;
    const bound = g * go;
    const curl = Math.cos(at - TAU * 0.9) * 0.13 * bound;
    const rock = Math.cos(at - TAU * 0.24) * 0.09 * bound;
    const breath = Math.sin(t * 1.7);
    const rise = 0.07 * bound * Math.cos(at - TAU * 0.9) + 0.03 * w * (1 - g) * go * Math.cos(2 * at) + 0.004 * breath;

    // The slope it's on, and what it does round its hips.
    const slope = speed > 0.3 ? clamp(Math.atan2(this.climb, speed), -0.45, 0.45) : 0;
    this.lean += ((speed > 0.3 ? slope : this.lean) - this.lean) * easing(5, dt);
    const tip = 0.62 * rear - 0.26 * bow - 0.1 * graze;
    const b = j.body;
    b.rotation.set(this.lean * 0.8 + rock + tip + clamp(this.pushF * 0.006, -0.1, 0.1) + this.jolt.x * 0.3, 0, clamp(-this.pushR * 0.012, -0.16, 0.16) + 0.012 * Math.sin(at) * go * (1 - g));
    b.position.set(0, rise - 0.035 - 0.05 * g + HIPS * Math.sin(tip) - this.drop, HIPS * (1 - Math.cos(tip)));
    const bend = clamp(this.turn * 0.1, -0.22, 0.22);
    j.chest.rotation.set(-curl, bend, 0.018 * Math.sin(at) * go);
    j.hips.rotation.set(curl, -bend, -0.03 * Math.sin(at) * go * (1 - g));
    const tilt = b.rotation.x + j.chest.rotation.x;

    // It looks about when it has nothing to do.
    const idle = (1 - go) * (1 - Math.max(graze, bow, rear)) * (this.mood.look ? 0 : 1) * Math.sin(t * 0.41) * Math.sin(t * 0.19) * 0.5;
    if (this.person) this.upper(tilt, look + idle, bend, go, at);
    else {
      const nod = 0.045 * go * Math.cos(2 * at + 0.6) * (1 - g) - 0.07 * bound * Math.cos(at);
      const chew = graze > 0.5 ? 0.03 * Math.sin(t * 7) : 0;
      const carry = mix(0.04, -0.34, smooth((speed - 4) / 4)) + 0.25 * rear - 0.75 * bow - 1.95 * graze;
      j.neck.rotation.set(carry - tilt * 0.8 + nod + this.jolt.x * 0.3, clamp((look + idle) * 0.6, -0.9, 0.9) + bend, 0);
      j.head.rotation.set(-carry * 0.42 - nod * 0.5 + chew + 0.012 * breath + 0.1 * bow, clamp((look + idle) * 0.5, -0.7, 0.7), idle * 0.2);
      if (j.jaw) j.jaw.rotation.x = -(0.05 + 0.5 * rear * (0.6 + 0.4 * Math.sin(t * 13)));
    }
    // Wings: folded, with a shiver now and then; half open when it rears.
    if (j.wingR) {
      const shiver = Math.max(0, Math.sin(t * 0.37)) ** 24;
      this.flap += (Math.max(rear, 0.25 * smooth((speed - 5) / 2)) - this.flap) * easing(6, dt);
      const open = this.flap * (0.75 + 0.3 * Math.sin(t * 11)) + shiver * 0.16 * (1 + Math.sin(t * 24));
      for (const wing of [j.wingR, j.wingL]) wing.rotation.set(0.1 * open, -0.35 * open, 0.9 * open);
    }
    this.tail.update(dt, 0.06 * breath - 0.35 * smooth(speed / 7) + (this.person ? 0 : 0.1 * graze), -this.turn * 0.1, 0.07 + 0.1 * go, at + t * 1.1);

    // Rearing, its front legs paw the air.
    if (rear > 0.01) {
      for (const i of [0, 1]) {
        const paw = Math.sin(t * 9 + i * 2.4);
        feet.spots[i].y = mix(feet.spots[i].y, 0.12 + 0.17 * paw, rear);
        feet.spots[i].z = mix(feet.spots[i].z, -0.78 - 0.12 * paw, rear);
      }
    }
    this.onChest.of(b, j.chest);
    this.onHips.of(b, j.hips);
    const spots = this.legs.map(({ leg }, i) => ({ leg, spot: feet.spots[i], load: feet.load(i) * (i > 1 ? 1 : 1 - smooth(rear * 3)) }));
    const short = Math.max(shortfall(this.onChest, spots.slice(0, 2), LONG, BONES.sole), shortfall(this.onHips, spots.slice(2), LONG, BONES.sole));
    const lower = clamp(this.drop + short, 0, 0.3);
    this.drop += (lower - this.drop) * easing(lower > this.drop ? 30 : 8, dt);
    for (const [i, { leg, knee, paw }] of this.legs.entries()) {
      const front = i < 2;
      stand(front ? this.onChest : this.onHips, leg, knee, paw, feet.spots[i], BONES, 0, front, -0.75 * feet.hang(i) - (front ? 0.8 * rear : 0));
    }
  }
  private lean = 0;

  // A centaur's own back, arms and head.
  private upper(tilt: number, look: number, bend: number, go: number, at: number): void {
    const { j, t, now } = this;
    const { rear, bow, talk } = now;
    const breath = Math.sin(t * 1.5);
    const swing = Math.sin(at) * go;
    j.waist.rotation.set(-tilt * 0.85 - 0.06 * smooth(this.speed / 5) - 0.45 * bow + 0.012 * breath + this.jolt.x * 0.4, clamp(look * 0.35, -0.6, 0.6) + bend + 0.05 * swing, 0);
    j.head.rotation.set(-0.3 * bow + 0.03 * talk * Math.sin(t * 5.1) + 0.01 * breath, clamp(look * 0.6, -1, 1), 0.05 * talk * Math.sin(t * 2.3));
    // One hand rests, the other explains the stars.
    const tell = talk * (0.6 + 0.4 * Math.sin(t * 1.9));
    j.armR.rotation.set(0.1 + 0.28 * swing + 1.05 * tell + 1.9 * rear + 0.5 * bow, 0.1 * tell - 0.3 * bow, 0.1 + 0.018 * breath + 0.25 * tell + 0.4 * rear);
    j.armL.rotation.set(0.1 - 0.28 * swing + 0.2 * talk + 1.6 * rear, 0, -(0.1 + 0.018 * breath + 0.45 * rear));
    j.elbowR.rotation.x = 0.28 + 0.2 * Math.max(0, swing) + 0.85 * tell + 0.5 * rear + 1.1 * bow;
    j.elbowL.rotation.x = 0.3 + 0.2 * Math.max(0, -swing) + 0.25 * talk + 0.6 * rear;
    j.handR.rotation.set(0.15 * tell * Math.sin(t * 2.7), 0, 0.2 * tell);
  }
}

// ---- Spiders ----

const LEGS = [-0.27, -0.1, 0.07, 0.23]; // where they grow from (z), front to back
const TIPS: [number, number][] = [[0.78, -1.22], [1.16, -0.46], [1.14, 0.36], [0.84, 1.12]]; // and where they stand (out, back)
const SPIDER_FLOOR = -0.55;
const SPIDER_BONES = { upper: 0.66, lower: 0.96, sole: 0 };
// Two sets of four take turns, each leg a little after the one behind it.
const RIPPLE = [0.12, 0.56, 0.04, 0.5];
const scuttle = table([[0.2, 0.8], [1, 1.5], [3, 2.9], [6, 4.4]]);

export class Spider extends Creature {
  private feet: Feet;
  private space = new Space();
  private legs: { leg: THREE.Object3D; knee: THREE.Object3D; way: number }[] = [];
  private crouch = 0;
  private belly = 0;

  constructor(joints: Joints) {
    super(joints, 320);
    const homes: [number, number][] = [];
    const turns: number[] = [];
    for (const [side, n] of [[1, "R"], [-1, "L"]] as const) {
      for (let i = 0; i < 4; i++) {
        const [out, back] = TIPS[i];
        homes.push([side * out, back]);
        turns.push((RIPPLE[i] + (side > 0 ? 0 : 0.5)) % 1);
        this.legs.push({ leg: joints[`leg${i}${n}`], knee: joints[`knee${i}${n}`], way: Math.atan2(-side * (out - 0.24), -(back - LEGS[i])) });
      }
    }
    this.turns = turns;
    this.feet = new Feet(homes, SPIDER_FLOOR, 0.55);
  }
  private turns: number[];

  protected move(d: Doing): void {
    const { j, t, act, feet, speed } = this;
    const { dt } = d;
    feet.update(d, { cadence: scuttle(speed), duty: 0.6, lift: 0.17, turns: this.turns }, this.turn);
    const { go } = feet;
    const at = TAU * feet.phase;
    const breath = Math.sin(t * 1.9);
    this.crouch += (smooth((speed - 1.5) / 3) - this.crouch) * easing(4, dt);
    const b = j.body;
    // Rearing up, fangs apart, then down on you.
    b.position.set(0.02 * Math.sin(at) * go, 0.012 * breath + 0.025 * go * Math.cos(2 * at) - 0.1 * this.crouch + act.mix(0, 0.26, -0.12), act.mix(0, 0.22, -0.5));
    b.rotation.set(act.mix(0, 0.55, -0.22) + clamp(this.climb * 0.12, -0.35, 0.35) * go + this.jolt.x * 0.5, 0.04 * Math.sin(at) * go, 0.03 * Math.sin(at) * go);
    this.belly += (-this.turn * 0.06 - this.belly) * easing(5, dt);
    j.belly.rotation.set(0.05 * breath - act.mix(0, 0.3, -0.15), this.belly, 0);
    const gape = 0.1 + 0.08 * Math.max(0, Math.sin(t * 2.7)) + 0.5 * act.up;
    const shut = act.hit * 0.2;
    j.fangR.rotation.set(gape * 0.8 - shut, 0, gape * 0.4);
    j.fangL.rotation.set(gape * 0.8 - shut, 0, -gape * 0.4);
    for (const [s, feel] of [[1, j.feelR], [-1, j.feelL]] as const) feel.rotation.set(0.15 * Math.sin(t * 5.3 + s) + 0.5 * act.up, 0.14 * Math.sin(t * 3.1 + s * 2), 0);

    // Its front legs, high up in the air; then down with it.
    for (const [first, side] of [[0, 1], [4, -1]] as const) {
      const wave = 0.12 * Math.sin(t * 12 + side);
      const spot = feet.spots[first];
      spot.x = mix(mix(spot.x, side * 0.62, act.up), side * 0.4, act.hit);
      spot.y = mix(mix(spot.y, 0.95 + wave, act.up), -0.35, act.hit);
      spot.z = mix(mix(spot.z, -0.95, act.up), -1.35, act.hit);
    }
    this.space.of(b);
    for (const [i, { leg, knee, way }] of this.legs.entries()) stand(this.space, leg, knee, null, feet.spots[i], SPIDER_BONES, way, true);
  }
}

// ---- Grawp ----

export const grawp = (joints: Joints, thud: Frame["thud"]): Giant =>
  new Giant(joints, {
    floor: -2.475,
    bones: { upper: 1.155, lower: 1.045, sole: 0.22 },
    wide: 0.36,
    rest: { rx: 0.05, rz: 0.1, re: 0.3, lx: 0.02, lz: 0.12, le: 0.35, cx: -0.1 },
    swing: [1, 0.9],
    attacks: {
      // Hello, up there. (Or: hello, down here.)
      wave: { up: { rx: 2.6, rz: 0.35, re: 0.9, cx: 0.05 }, hit: { rx: 2.75, rz: 0.75, re: 0.35, cx: 0.08 } },
      reach: { up: { lx: 0.9, le: 1.2, cx: -0.2 }, hit: { lx: 1.25, ly: 0.2, le: 0.2, cx: -0.55, sink: 0.2, go: 0.15 } },
    },
    thud,
    backMs: 900,
  });

export function moverFor(kind: WildKind, joints: Joints, thud?: Frame["thud"]): Creature {
  return kind === "spider" ? new Spider(joints) : kind === "grawp" ? grawp(joints, thud) : new Horse(joints);
}
