// How the monsters on foot move: slimes hop, wolves trot and gallop, skeletons
// march and slash, zombies shamble after you with their arms out.
//
// Game-dev note: the server slides every monster along at an even speed. What
// makes it look alive is all in here: a slime stays where it landed until it
// jumps again, and a wolf's back bends and stretches with each bound.

import * as THREE from "three";
import { type Extras, Motion, type Style } from "./avatarMotion.ts";
import type { Clip, Hold, Pose } from "./clips.ts";
import { Creature, type Doing, Feet, type Joints, shortfall, Space, stand, Tail } from "./creature.ts";
import { clamp, easing, mix, smooth, Spring, table } from "./ease.ts";
import { fallDown, poseOf } from "./fall.ts";
import type { Joints as Person } from "./rig.ts";

const TAU = Math.PI * 2;

// ---- Slime ----

const TOUCH = 0.3; // how much of a hop it's on the ground

export class Slime extends Creature {
  private hop = 0; // 0..1: on the ground first, then in the air
  private go = 0;
  private shape = new Spring(300, 13); // how much taller than usual (it wobbles)
  private tipF = new Spring(130, 9); // jelly leans the wrong way
  private tipR = new Spring(130, 9);

  constructor(joints: Joints) {
    super(joints, 420);
  }

  protected move(d: Doing): void {
    const { act, j, t } = this;
    const { dt } = d;
    const moving = this.speed > 0.35;
    this.go += ((moving ? 1 : 0) - this.go) * easing(moving ? 12 : 6, dt);
    const pace = mix(1.5, 2.05, clamp(this.speed / 3.4, 0, 1));
    // (It finishes a hop it has begun.)
    if (moving || this.hop > 0) {
      this.hop += pace * dt;
      if (this.hop >= 1) {
        this.hop = moving ? this.hop - 1 : 0;
        this.shape.v -= 1.5 + this.go * 2.2; // splat
      }
    }
    const air = clamp((this.hop - TOUCH) / (1 - TOUCH), 0, 1);
    const up = 4 * air * (1 - air);
    // It stays where it landed until it jumps, then catches up in the air.
    const stay = (this.speed * TOUCH) / pace;
    const along = (this.hop < TOUCH ? 0.5 - this.hop / TOUCH : air - 0.5) * stay * this.go;
    const push = this.hop < TOUCH ? -0.3 * Math.sin((this.hop / TOUCH) * Math.PI) : 0.16 * (1 - up) + 0.05;
    const quiver = act.up * 0.03 * Math.sin(t * 55);
    this.shape.step(act.mix(push * this.go + Math.sin(t * 2.3) * 0.03, -0.42, 0.3) + quiver, dt);
    const tall = clamp(1 + this.shape.x, 0.4, 1.7);
    const wide = 1 / Math.sqrt(tall);
    // The jump at you: forward and up, and it bounces back.
    const leap = act.hit;
    const since = act.since(d.now);
    const arc = since < 0.36 ? 4 * (since / 0.36) * (1 - since / 0.36) : 0;
    const inside = Math.hypot(this.fwd, this.right) || 1;
    j.body.position.set((this.right / inside) * along, up * (0.08 + 0.11 * this.speed) * this.go + arc * 0.45, -(this.fwd / inside) * along - leap * 0.8 + act.up * 0.12);
    j.goo.scale.set(wide, tall, wide);
    j.goo.rotation.x = clamp(this.tipF.step(this.pushF * 0.018 + act.mix(0, 0.16, -0.3) + this.jolt.x * 0.6, dt), -0.5, 0.5);
    j.goo.rotation.z = clamp(this.tipR.step(this.pushR * 0.018, dt), -0.5, 0.5);
    j.core.position.set(0.06 - this.tipR.x * 0.3, 0.5 + 0.05 * Math.sin(t * 1.9), 0.08 + this.tipF.x * 0.3);
    j.core.rotation.y += dt * 0.6;
    j.face.position.y = 0.68 + this.shape.x * 0.08;
    // It blinks.
    j.face.scale.y = Math.sin(t * 0.9) > 0.995 ? 0.15 : mix(1, 0.55, Math.max(act.up, act.hit));
  }

  // A puddle.
  fall(ms: number): void {
    const { j } = this;
    const k = 1 - (1 - clamp(ms / 380, 0, 1)) ** 3;
    j.body.position.y *= 1 - k;
    const tall = mix(1, 0.09, k) * (1 + 0.25 * Math.sin(ms / 60) * Math.max(0, 1 - ms / 500));
    j.goo.scale.set(mix(1, 1.75, k), tall, mix(1, 1.75, k));
  }
}

// ---- Wolf ----

const PAWS: [number, number][] = [[-0.17, -0.42], [0.17, -0.42], [-0.17, 0.44], [0.17, 0.44]]; // front left, front right, back left, back right
const PAW_DOWN = -0.7;
const TROT = [0, 0.5, 0.5, 0]; // opposite legs together
const GALLOP = [0.46, 0.56, 0, 0.1]; // both back legs, then both front ones
const wolfCadence = table([[0.3, 1.1], [1.5, 1.7], [3, 2.15], [4.5, 2.5], [6.6, 2.8]]);
const wolfDuty = table([[0, 0.66], [1.5, 0.56], [3, 0.44], [4.8, 0.3], [6.6, 0.25]]);
const wolfLift = table([[0.3, 0.06], [3, 0.12], [6.6, 0.17]]);
const WOLF_BONES = { upper: 0.34, lower: 0.35, sole: 0.045 };

export class Wolf extends Creature {
  private feet = new Feet(PAWS, PAW_DOWN, 0.42);
  private gallop = 0;
  private drop = 0;
  private turns = [...TROT];
  private tail: Tail;
  private onChest = new Space();
  private onHips = new Space();
  private legs: { leg: THREE.Object3D; knee: THREE.Object3D; paw: THREE.Object3D }[];

  constructor(joints: Joints) {
    super(joints, 380);
    this.tail = new Tail([joints.tail1, joints.tail2, joints.tail3], 11);
    this.legs = ["FL", "FR", "BL", "BR"].map((n) => ({ leg: joints[`leg${n}`], knee: joints[`knee${n}`], paw: joints[`paw${n}`] }));
  }

  protected move(d: Doing): void {
    const { act, j, t, feet, speed } = this;
    const { dt } = d;
    const g = (this.gallop += (smooth((speed - 3.6) / 1.5) - this.gallop) * easing(6, dt));
    for (let i = 0; i < 4; i++) this.turns[i] = mix(TROT[i], GALLOP[i], g);
    feet.update(d, { cadence: wolfCadence(speed), duty: wolfDuty(speed), lift: wolfLift(speed), turns: this.turns }, this.turn);
    const { go } = feet;
    const at = TAU * feet.phase;
    const bound = g * go;
    // Each bound: legs gathered under it with a round back, then stretched out.
    const curl = Math.cos(at - TAU * 0.87) * 0.27 * bound;
    const rock = Math.cos(at - TAU * 0.2) * 0.1 * bound;
    const breath = Math.sin(t * 2.6);
    const rise = 0.05 * bound * Math.cos(at - TAU * 0.87) + 0.014 * (1 - g) * go * Math.cos(2 * at) + 0.004 * breath;
    const b = j.body;
    b.position.set(0, rise - 0.03 * g - act.mix(0, 0.15, -0.1) - this.drop, act.mix(0, 0.12, -0.42));
    b.rotation.set(rock + clamp(this.pushF * 0.008, -0.14, 0.14) + act.mix(0, -0.12, 0.2) + this.jolt.x * 0.5, 0, clamp(-this.pushR * 0.016, -0.24, 0.24));
    // Its back bends into a turn.
    const bend = clamp(this.turn * 0.07, -0.3, 0.3);
    j.chest.rotation.set(-curl * 0.75, bend, 0.02 * Math.sin(at) * go * (1 - g));
    j.hips.rotation.set(curl, -bend, -0.03 * Math.sin(at) * go * (1 - g));

    // The head stays level: low and stretched out at a run, else up and about.
    const fierce = smooth((speed - 2.5) / 2.5);
    const carry = act.mix(mix(0.3, -0.12, fierce), 0.62, -0.32);
    const tilt = b.rotation.x + j.chest.rotation.x;
    const look = (1 - go) * (1 - Math.max(act.up, act.hit)) * Math.sin(t * 0.55) * Math.sin(t * 0.23) * 0.55;
    j.neck.rotation.set(carry - tilt * 0.7, bend * 0.8 + look * 0.6, 0);
    j.head.rotation.set(-carry * 0.85 - tilt * 0.25 + act.mix(0, -0.1, 0.12) + 0.02 * breath + this.jolt.x, look * 0.6, look * 0.15);
    // Panting; open wide on the way to you, then: snap.
    const bite = act.hit * (1 - clamp((act.since(d.now) - 0.09) / 0.05, 0, 1));
    j.jaw.rotation.x = -(0.07 + 0.04 * go * Math.sin(t * 14) + 0.35 * act.up + 0.75 * bite);
    this.tail.update(dt, act.mix(mix(0.36, 0.05, smooth(speed / 5)), 0.02, 0.1) - rock * 0.5, -this.turn * 0.07, 0.05 + 0.07 * go, at * (g > 0.5 ? 1 : 2) + t);

    // Legs. (In the bite, its front paws are off the ground.)
    for (const i of [0, 1]) {
      feet.spots[i].y += act.hit * (0.24 + 0.05 * i);
      feet.spots[i].z -= act.hit * 0.34;
    }
    this.onChest.of(b, j.chest);
    this.onHips.of(b, j.hips);
    const L = WOLF_BONES.upper + WOLF_BONES.lower;
    const spots = this.legs.map(({ leg }, i) => ({ leg, spot: feet.spots[i], load: feet.load(i) * (i > 1 ? 1 : 1 - act.hit) }));
    // (No higher than its standing legs reach.)
    const short = Math.max(shortfall(this.onChest, spots.slice(0, 2), L, WOLF_BONES.sole), shortfall(this.onHips, spots.slice(2), L, WOLF_BONES.sole));
    const lower = clamp(this.drop + short, 0, 0.22);
    this.drop += (lower - this.drop) * easing(lower > this.drop ? 35 : 9, dt);
    for (const [i, { leg, knee, paw }] of this.legs.entries()) {
      const front = i < 2;
      stand(front ? this.onChest : this.onHips, leg, knee, paw, feet.spots[i], WOLF_BONES, 0, front, -0.6 * feet.hang(i));
    }
  }

  // Over onto its side, legs going stiff.
  fall(ms: number, floor: number, thick: number): void {
    super.fall(ms, floor, thick);
    const k = easing(9, this.passed(ms));
    for (const { leg, knee } of this.legs) {
      leg.rotation.x -= leg.rotation.x * k;
      knee.rotation.x -= knee.rotation.x * k;
    }
    this.j.jaw.rotation.x = -0.3;
  }
}

// ---- Skeletons and zombies: a person's skeleton, moved like a person ----

// Raised over `ms`, and held there until the blow comes.
const raise = (ms: number, pose: Pose): Clip => ({ ms: ms * 3, keys: [{ at: 0.24, pose, shape: "out" }, { at: 0.62, pose }] });

// And down again, with nothing done.
const LOWER: Clip = { ms: 380, keys: [] };

type Way = Style & { reach?: Hold; up: Pose; blow: Clip }; // reach: arms out, once it's after someone

const UNDEAD: Record<"skeleton" | "zombie", Way> = {
  skeleton: {
    hold: { pose: { rx: 0.2, ry: 0.05, rz: 0.2, re: 1.3, rw: 0.25, lx: 0.1, le: 0.45, lz: 0.16 }, run: { rx: -0.05, rz: 0.3, re: 1.2, rw: -0.1, lx: -0.1, le: 1.1 }, swing: [0.35, 0.95], side: -0.25, stagger: 0.1 },
    limp: 0,
    lurch: 0.025,
    stoop: 0.12,
    up: { rx: 2.55, ry: -0.55, rz: 0.25, re: 1.5, rw: -0.35, cx: 0.2, cy: -0.45, lx: 0.55, le: 0.8, go: -0.05 },
    blow: {
      ms: 640,
      keys: [
        { at: 0.13, pose: { rx: 1.05, ry: 0.55, rz: 0, re: 0.15, rw: 1.1, cx: -0.3, cy: 0.45, lx: -0.4, le: 0.9, go: 0.22, down: 0.08 }, shape: "hit" },
        { at: 0.32, pose: { rx: 0.75, ry: 0.95, re: 0.35, rw: 1, cx: -0.28, cy: 0.52, lx: -0.45, go: 0.22, down: 0.08 }, shape: "out" },
      ],
    },
  },
  zombie: {
    hold: { pose: { rx: 0.25, ry: 0.1, rz: 0.1, re: 0.35, lx: 0.05, lz: 0.1, le: 0.2 }, swing: [0.35, 0.5], side: 0, stagger: 0.05 },
    reach: { pose: { rx: 1.38, ry: 0.12, rz: 0.04, re: 0.28, lx: 1.12, ly: 0.04, lz: 0.1, le: 0.55, cx: -0.02 }, swing: [0.12, 0.18], side: 0, stagger: 0.07 },
    limp: 0.72,
    lurch: 0.1,
    stoop: 0.2,
    up: { rx: 2.45, ry: -0.1, rz: 0.3, re: 0.7, lx: 2.25, lz: 0.35, le: 0.9, cx: 0.3, go: -0.08 },
    blow: {
      ms: 950,
      keys: [
        { at: 0.1, pose: { rx: 1.15, ry: 0.3, rz: 0, re: 0.1, lx: 1.05, ly: 0.3, lz: 0, le: 0.15, cx: -0.42, go: 0.3, down: 0.1 }, shape: "hit" },
        { at: 0.32, pose: { rx: 0.75, ry: 0.3, re: 0.2, lx: 0.7, ly: 0.3, le: 0.3, cx: -0.5, go: 0.3, down: 0.12 }, shape: "out" },
      ],
    },
  },
};

export class Undead extends Creature {
  private motion = new Motion();
  private way: Way;
  private hunting: Style; // arms out
  private at = new THREE.Object3D(); // where it stands (Motion reads it like a player's)
  private after = 0; // seconds it goes on reaching for you
  private extras: Extras;
  private pose: THREE.Quaternion[] | null = null;
  private ran = false;

  constructor(kind: "skeleton" | "zombie", joints: Joints) {
    super(joints);
    this.way = UNDEAD[kind];
    this.motion.style = this.way;
    this.hunting = { ...this.way, hold: this.way.reach ?? this.way.hold };
    this.extras = { gripL: joints.gripL, gripR: joints.gripR, shield: new THREE.Group(), skirt: null, dangles: [] };
  }

  draw(kind: string, ms: number, now: number): void {
    super.draw(kind, ms, now);
    this.motion.play(raise(ms, this.way.up), now);
  }

  land(now: number): boolean {
    const real = super.land(now);
    this.motion.play(real ? this.way.blow : LOWER, now);
    return real;
  }

  flinch(): void {
    super.flinch();
    this.motion.flinch();
  }

  protected move(d: Doing): void {
    const { j, t, act } = this;
    const { reach } = this.way;
    this.after = this.speed > 1.35 || act.up > 0.1 || act.hit > 0.1 ? 2.5 : this.after - d.dt;
    this.motion.style = this.after > 0 ? this.hunting : this.way;
    this.at.position.set(d.x, d.y - 0.04, d.z);
    this.at.rotation.y = d.yaw;
    this.motion.update(this.at, j as unknown as Person, this.extras, d.now, { vx: d.vx, vy: d.vy, vz: d.vz, floor: d.ground }, null);
    this.ran = this.speed > 3;
    const busy = Math.max(act.up, act.hit);
    if (reach) {
      // A head too heavy for its neck, and a jaw to match.
      j.head.rotation.z += 0.24 * Math.sin(t * 0.9) * (1 - busy * 0.7) + 0.1;
      j.head.rotation.x += 0.1 * Math.sin(t * 1.3) - 0.06;
      j.jaw.rotation.x = -(0.22 + 0.1 * Math.sin(t * 1.7) + 0.35 * busy);
    } else {
      // Rattling along.
      const rattle = smooth(this.speed / 3) * 0.02 * Math.sin(t * 38);
      j.head.rotation.z += rattle + 0.05 * Math.sin(t * 0.8);
      j.chest.rotation.y += rattle * 0.8;
      j.jaw.rotation.x = -(0.05 + 0.16 * smooth(this.speed / 4) * Math.abs(Math.sin(t * 11)) + 0.3 * busy);
    }
  }

  fall(ms: number): void {
    const rig = this.j as unknown as Person;
    this.pose ??= poseOf(rig);
    fallDown(rig, ms, this.ran, this.pose);
  }
}
