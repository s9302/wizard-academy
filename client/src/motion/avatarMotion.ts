// How people move: every frame this turns "going this fast, looking there,
// holding a sword" into a pose for the skeleton (rig.ts).
//
// Game-dev notes:
// - Nothing here is a recorded animation; it's worked out live ("procedural").
//   The gait has a clock (phase) that runs faster the faster you go, and tells
//   each foot when to lift and when to land.
// - A foot on the ground stays exactly where it landed, in the world, until it
//   steps again, so feet never slide, whichever way you walk or turn. The
//   landing spot is where the hip will be by then, plus half a step. Each foot
//   times its own step (hurrying to keep up with the clock), so when you turn
//   back or stop dead, a foot in the air finishes its step instead of jumping.
// - Legs go where you're going, eyes and arms where you're aiming: the hips
//   turn toward the way you walk, up to a point, and past sideways you walk
//   backward.
// - The rest is weight: leaning into a start, a stop or a turn, shoulders
//   turning against the hips, knees giving when you land.
// - Everything eases by time, not per frame, so it looks the same at 30 and
//   at 144 frames a second.

import * as THREE from "three";
import { MANEUVER_MS, type Maneuver } from "../../../shared/src/protocol.ts";
import { type GunId, isGun } from "../../../shared/src/guns.ts";
import { LOOK_OF } from "../guns/models.ts";
import { CHANNELS, type Channel, type Clip, CLIPS, type Held, type Hold, HOLDS, sample } from "./clips.ts";
import { clamp, easing, mix, smooth, table, wrap } from "./ease.ts";
import { type Emote, Stance } from "./emotes.ts";
import { elbowHinge, FOREARM, HIP_X, type Joints, reach, SHIN, SHOULDER_Y, SOLE, THIGH, UPPER_ARM } from "./rig.ts";
import type { Leg, Skirt } from "./skirt.ts";

// The ground's height under a point: up to `up` m above it, or `down` below
// (null: nothing there).
export type Ground = (x: number, y: number, z: number, up?: number, down?: number) => number | null;

export type Moves = {
  // How fast it's moving (m/s). Leave out to work it out from where it goes.
  vx?: number;
  vy?: number;
  vz?: number;
  pitch?: number; // looking up (+) or down (radians)
  crouch?: boolean;
  air?: boolean; // jumping or falling
  ladder?: boolean;
  swim?: number; // how far under water the middle of them is (m; left out: on dry land)
  broom?: boolean;
  still?: boolean; // being turned on a turntable: the feet stay under it
  talk?: boolean; // in conversation: hands move
  glance?: number; // turn just the head this far (radians, + left)
  maneuver?: Maneuver; // short dash or broom roll
  floor?: Ground; // to put the feet on stairs and slopes
  sit?: number; // on something this high (m; 0 or left out: standing)
  lie?: boolean; // flat on their back, where they are, head toward their own +z
  busy?: "eat" | "read" | "work"; // what their hands do
  asleep?: boolean; // eyes shut, head down
};

// Someone who isn't quite a person (a skeleton, a zombie): how they hold
// themselves instead of by what's in their hands. limp: how much less the right
// foot lifts (0..1). lurch: swaying over each foot (radians). stoop: bent forward.
export type Style = { hold: Hold; limp: number; lurch: number; stoop: number };

// What hangs from the skeleton and moves on its own (set by Avatar.ts).
export type Extras = {
  gripL: THREE.Object3D; // what each hand holds
  gripR: THREE.Object3D;
  shield: THREE.Object3D; // on the left arm, always facing forward
  skirt: Skirt | null;
  dangles: Dangle[];
  stick?: Stick; // the broom they're on
};
// Where the hands go on a broomstick: a spot (in the broom's own space) and
// which way the stick runs there; left, then right.
export type Stick = [at: THREE.Vector3, along: THREE.Vector3][];
// How far down the stick (z), left and right. And how a broom sits under its
// rider (in the space of their body): below the seat, its nose a little up.
export const GRIPS_AT = [-0.33, -0.44];
export const SEAT = new THREE.Matrix4().makeRotationX(0.12).setPosition(0, -0.155, -0.05);
// Something that swings from its top: a cape, a ponytail. back: it hangs this
// far back at a run (radians); most: and never swings further.
export type Dangle = { o: THREE.Object3D; rest: number; back: number; most: number; loose: number; x: number; vx: number; z: number; vz: number };

const FLOOR = -0.91; // the ground, from the middle of a standing person
const LEG = THIGH + SHIN;
const TAU = Math.PI * 2;

// Hit the lunge quickly, then give the body time to recover.
export function dashLean(ms: number): number {
  return smooth(ms / 65) * (1 - smooth((ms - 115) / (MANEUVER_MS.dash - 115)));
}

// The gait, by speed (m/s).
export const cadence = table([[0.3, 0.8], [1.3, 1.08], [2.25, 1.35], [4.5, 1.75], [8, 2.25], [11, 2.55]]); // full cycles (two steps) a second
const duty = table([[0, 0.64], [1.3, 0.6], [2.25, 0.46], [4.5, 0.28], [8, 0.22], [11, 0.2]]); // how much of it each foot is on the ground
const lift = table([[0.3, 0.04], [1.3, 0.07], [2.25, 0.1], [4.5, 0.2], [8, 0.36], [11, 0.42]]); // how high a foot swings (m)
const sit = table([[0, 0.012], [1.3, 0.03], [4.5, 0.05], [8, 0.066]]); // knees bent: how much lower
const toeOff = table([[0.3, 0.2], [1.3, 0.55], [4.5, 0.85], [8, 1.05]]); // the heel comes up before the foot does (radians)
const heel = table([[0.3, 0.1], [1.3, 0.3], [4.5, 0.12], [8, 0.02]]); // toes up as it lands
const armSwing = table([[0, 0], [1.3, 0.34], [2.25, 0.42], [4.5, 0.58], [8, 0.8]]);

// A 0..1 that eases in as well as out: it follows something that follows what's wanted.
class Blend {
  private mid = 0;
  at = 0;
  toward(want: number, rate: number, dt: number): number {
    const k = easing(rate, dt);
    this.mid += (want - this.mid) * k;
    return (this.at += (this.mid - this.at) * k);
  }
}

type Foot = {
  side: -1 | 1;
  // Where it is, in the world: under the ankle, on the ground (or above it, mid-step).
  x: number;
  y: number;
  z: number;
  yaw: number;
  from: { x: number; y: number; z: number; yaw: number }; // where this step began
  goal: { x: number; y: number; z: number }; // and where it's going
  step: number; // 0..1 through a step; -1: standing on it
  up: number; // how high this step goes
  stood: number; // seconds since it landed
  pitch: number; // toes up (+) or down, against the ground
  // The ankle, from the middle of the body (its own forward is -z).
  ankle: THREE.Vector3;
  heading: number;
  hung: THREE.Vector3; // ...and where it was when it left the ground
};
const foot = (side: -1 | 1): Foot => ({ side, x: 0, y: 0, z: 0, yaw: 0, from: { x: 0, y: 0, z: 0, yaw: 0 }, goal: { x: 0, y: 0, z: 0 }, step: -1, up: 0, stood: 1, pitch: 0, ankle: new THREE.Vector3(), heading: 0, hung: new THREE.Vector3(side * 0.1, FLOOR + SOLE, 0) });

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const hinge = new THREE.Vector3();
const gunTurn = new THREE.Euler();
const xAxis = new THREE.Vector3(1, 0, 0);
const elbowOut = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const m2 = new THREE.Matrix4();
const grab = new THREE.Vector3();
const along = new THREE.Vector3();
const down = new THREE.Vector3();
const qHand = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, "YXZ");
const armTurn = new THREE.Euler();

export class Motion {
  private last = -1;
  private placed = false;
  private at = new THREE.Vector3();
  private v = new THREE.Vector3(); // m/s, eased
  private slow = new THREE.Vector3(); // the same, a moment behind: the difference is how hard it's speeding up
  private phase = 0; // the gait's clock, 0..1: the left foot lands at 0, the right at 0.5
  private gait = 0; // the speed the gait is for (m/s), a moment behind
  private going = false; // walking (else standing, or shuffling around)
  private go = 0; // eased
  private feet: [Foot, Foot] = [foot(-1), foot(1)];
  private hips = 0; // which way the hips and the chest face, in the world
  private chest = 0;
  private lastAim = 0;
  private turnRate = 0;
  private backward = false;
  private turning = false;
  private leanF = 0;
  private leanR = 0;
  private drop = 0; // the hips, lower to reach the ground: a spring
  private dropV = 0;
  private squash = 0; // knees giving on landing: a spring
  private squashV = 0;
  private jolt = { x: 0, vx: 0, z: 0, vz: 0 }; // flinching: a spring
  private fallSpeed = 0;
  private wasAir = false;
  // 0..1 each: how much of these it's doing.
  private crouch = 0;
  private air = 0;
  private falling = 0; // (the second half of a jump)
  private ladder = 0;
  private broom = 0;
  private swimming = 0;
  private stretched = 0; // ...lying in the water, on the way somewhere (0: treading it)
  private under = 0;
  private strokes = 0; // the arms' clock, in full strokes
  private armed = 0;
  private sitting = 0;
  private seat = 0.5; // how high the last thing they sat on was
  private talking = 0;
  private nod = 0; // the head, down over a book or in their sleep
  private hands = { eat: 0, read: 0, work: 0 };
  private readonly blends = { crouch: new Blend(), air: new Blend(), falling: new Blend(), ladder: new Blend(), broom: new Blend(), swim: new Blend(), sit: new Blend() };
  private climbed = 0; // cycles, up a ladder
  private emote: Emote | null = null;
  private emoteAt = 0;
  private performing = 0; // 0..1: how much of the pose is the emote's
  private readonly stance = new Stance();
  private readonly odd = Math.random() * 100; // so a crowd doesn't breathe in step
  // The pose as numbers (see clips.ts), and the attack playing over it.
  private readonly now: Record<Channel, number> = Object.fromEntries(CHANNELS.map((c) => [c, 0])) as Record<Channel, number>;
  private readonly before = { ...this.now };
  private readonly hold = { ...this.now }; // eased between weapons
  private clip: Clip | null = null;
  private clipAt = 0;
  private combo = 0;
  private side = 0;
  private stagger = 0;
  // Steps taken so far (for footstep sounds).
  steps = 0;
  style: Style | null = null;

  // Attack with what's in hand.
  attack(weapon: Held | null, now: number): void {
    const list = CLIPS[weapon ?? "none"];
    // One after the other within a moment: the next in the combo.
    this.combo = this.clip && now - this.clipAt < this.clip.ms + 500 ? this.combo + 1 : 0;
    this.play(list[this.combo % list.length], now);
  }

  play(clip: Clip, now: number): void {
    this.clip = clip;
    this.clipAt = now;
    this.perform(null, now);
    Object.assign(this.before, this.now);
  }

  // Do something to be seen (null: stop).
  perform(e: Emote | null, now: number): void {
    if (e) [this.emote, this.emoteAt] = [e, now];
    else if (this.emote) this.emoteAt = Math.min(this.emoteAt, -1e12); // (over)
  }

  // Still at it? (Walking off, or being hit, ends it.)
  emoting(now: number): Emote | null {
    const e = this.emote;
    if (!e || now < this.emoteAt - 100) return null;
    return e.take?.loop || now - this.emoteAt < (e.clip?.ms ?? e.take!.ms) ? (this.emoteAt < -1e11 ? null : e) : null;
  }

  // How far through its attack it is, 0..1 (or null).
  attacking(now: number): number | null {
    if (!this.clip) return null;
    const k = (now - this.clipAt) / this.clip.ms;
    return k >= 0 && k < 1 ? k : null;
  }

  // How fast it's going the way it faces (m/s).
  get forward(): number {
    return -(this.v.x * Math.sin(this.lastAim) + this.v.z * Math.cos(this.lastAim));
  }

  // A bow held down out of the way while sprinting: 0 aiming, 1 lowered.
  get lowered(): number {
    return clamp((1.5 - this.now.rx) / 0.8, 0, 1);
  }

  // Both hands are on something: a ladder's rungs, a broomstick.
  get clinging(): boolean {
    return Math.max(this.ladder, this.broom, this.swimming) > 0.5;
  }

  // Hit by something.
  flinch(): void {
    this.perform(null, 0);
    this.jolt.vx += 4.4;
    this.jolt.vz += Math.random() < 0.5 ? 3 : -3;
  }

  // Dead, or knocked out: someone else poses the body, but its clothes still hang from it.
  limp(j: Joints, extras: Extras, now: number): void {
    const dt = this.last < 0 ? 1 / 60 : clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    this.v.multiplyScalar(1 - easing(6, dt));
    for (const grip of [extras.gripL, extras.gripR]) grip.rotation.x += (-Math.PI + 0.07 - grip.rotation.x) * easing(6, dt); // what's in hand drops
    this.trail(j, extras, 0, 0, dt, -5);
  }

  // Start over (standing up again somewhere else).
  reset(): void {
    this.placed = false;
    this.clip = null;
    this.emote = null;
    this.performing = 0;
    this.squash = this.squashV = this.drop = this.dropV = 0;
  }

  update(group: THREE.Object3D, j: Joints, extras: Extras, now: number, m: Moves, weapon: Held | null): void {
    const dt = this.last < 0 ? 1 / 60 : clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    if (dt <= 0) return;
    const p = group.position;
    const size = group.scale.x || 1;
    const aim = group.rotation.y;
    const t = now / 1000 + this.odd;

    // ---- How it's moving ----
    const far = p.distanceTo(this.at);
    if (!this.placed || (far > 1.2 && far > 45 * dt)) this.place(p, aim, size); // new here, or teleported
    const given = m.vx !== undefined;
    const kv = easing(given ? 30 : 14, dt);
    this.v.x += ((given ? m.vx! : (p.x - this.at.x) / dt) - this.v.x) * kv;
    this.v.y += ((given ? (m.vy ?? 0) : (p.y - this.at.y) / dt) - this.v.y) * kv;
    this.v.z += ((given ? m.vz! : (p.z - this.at.z) / dt) - this.v.z) * kv;
    this.at.copy(p);
    const v = this.v;
    const sin = Math.sin(aim);
    const cos = Math.cos(aim);
    const speed = Math.hypot(v.x, v.z) / size;
    const run = smooth((speed - 3.2) / 4.2);
    this.turnRate += (wrap(aim - this.lastAim) / dt - this.turnRate) * easing(10, dt);
    this.lastAim = aim;

    if (this.emote && (speed > 0.7 || m.air || m.broom || m.ladder || m.swim !== undefined || m.crouch || m.sit || m.lie)) this.perform(null, now);
    const emote = this.emoting(now);
    this.performing += ((emote ? 1 : 0) - this.performing) * easing(emote ? 11 : 9, dt);
    if (!emote && this.performing < 0.004) this.emote = null;
    const flying = !!m.broom;
    const climbing = !!m.ladder && !flying;
    const wet = m.swim !== undefined && !climbing && !flying;
    const air = !!m.air && !climbing && !flying && !wet;
    this.crouch = this.blends.crouch.toward(m.crouch && !flying ? 1 : 0, 24, dt);
    this.air = this.blends.air.toward(air ? 1 : 0, air ? 24 : 32, dt);
    this.falling = this.blends.falling.toward(air ? smooth((2 - v.y) / 8) : 0, 26, dt);
    this.ladder = this.blends.ladder.toward(climbing ? 1 : 0, 20, dt);
    this.broom = this.blends.broom.toward(flying ? 1 : 0, 15, dt);
    this.swimming = this.blends.swim.toward(wet ? 1 : 0, 13, dt);
    this.under += ((wet && m.swim! > 0.85 ? 1 : 0) - this.under) * easing(5, dt);
    this.sitting = this.blends.sit.toward(m.sit ? 1 : 0, 11, dt);
    if (m.sit) this.seat = m.sit / size;
    this.gait += (speed - this.gait) * easing(18, dt);
    const gait = this.gait;
    const { style } = this;
    this.armed += ((weapon || style ? 1 : 0) - this.armed) * easing(10, dt);
    const onFoot = !air && !climbing && !flying && !wet;
    const footing0 = onFoot ? 1 : 0;
    const crouch = this.crouch;

    // ---- Which way the hips face ----
    const hold = style?.hold ?? HOLDS[weapon ?? "none"];
    const walking = onFoot && speed > (this.going ? 0.25 : 0.4);
    this.side += (hold.side - this.side) * easing(8, dt);
    this.stagger += (hold.stagger - this.stagger) * easing(8, dt);
    const still = m.still || m.lie;
    if (still) this.hips = this.chest = aim;
    else if (walking) {
      const way = wrap(Math.atan2(-v.x, -v.z) - aim);
      if (Math.abs(way) > 2) this.backward = true;
      else if (Math.abs(way) < 1.35) this.backward = false;
      const twist = clamp(this.backward ? wrap(way - Math.PI) : way, -1, 1);
      this.hips += wrap(aim + twist - this.hips) * easing(11, dt);
      this.turning = false;
    } else {
      // Standing: the feet stay put until you've turned far enough.
      const want = aim + this.side * (1 - this.air);
      const off = wrap(want - this.hips);
      if (Math.abs(off) > 0.75 || !onFoot) this.turning = true;
      if (this.turning) {
        this.hips += off * easing(onFoot ? 9 : 14, dt);
        if (Math.abs(off) < 0.06) this.turning = false;
      }
      // (Spinning faster than the hips follow: they're dragged along.)
      const left = wrap(want - this.hips);
      if (Math.abs(left) > 1.25) this.hips = want - Math.sign(left) * 1.25;
    }
    this.chest += wrap(aim - this.chest) * easing(13, dt);
    const lag = wrap(this.chest - aim);
    if (Math.abs(lag) > 0.6) this.chest = aim + Math.sign(lag) * 0.6;

    // ---- Steps ----
    const steep = speed > 0.5 ? clamp(Math.abs(v.y) / (speed * size), 0, 1) : 0; // (stairs: shorter, quicker steps)
    const cad = cadence(gait) * (1 + 0.15 * crouch) * (1 + 0.4 * steep * footing0);
    const dut = Math.min(0.68, duty(gait) + 0.14 * crouch);
    if (walking) {
      if (!this.going && this.go < 0.4) this.setOff(dut); // (else: only a moment's pause, turning back)
      this.phase = (this.phase + cad * dt) % 1;
    }
    this.going = walking;
    this.go += ((walking ? 1 : 0) - this.go) * easing(walking ? 12 : 9, dt);
    if (air && !this.wasAir) for (const f of this.feet) f.hung.copy(f.ankle);
    if (air) this.fallSpeed = Math.min(0, v.y);
    if (!air && this.wasAir && onFoot) this.land();
    this.wasAir = air;
    if (still) for (const f of this.feet) this.stand(f, p, size);
    else if (onFoot) this.walk(p, size, cad, dut, gait, m, dt);
    this.plantAnkles(p, sin, cos, size, aim, onFoot);

    // ---- The body ----
    // Leaning into speeding up, slowing down and turning.
    const ks = easing(1 / 0.16, dt);
    this.slow.x += (v.x - this.slow.x) * ks;
    this.slow.z += (v.z - this.slow.z) * ks;
    const ax = (v.x - this.slow.x) / 0.16;
    const az = (v.z - this.slow.z) / 0.16;
    const pushF = -(ax * sin + az * cos);
    const pushR = ax * cos - az * sin;
    const goF = -(v.x * sin + v.z * cos) / size;
    const goR = (v.x * cos - v.z * sin) / size;
    const footing = 1 - Math.max(this.air * 0.6, this.ladder, this.broom, this.swimming);
    this.leanF += (clamp(pushF * 0.0105 + goF * mix(0.008, 0.017, run), -0.24, 0.34) * footing - this.leanF) * easing(11, dt);
    this.leanR += (clamp(pushR * 0.0105 + goR * 0.012 * run, -0.24, 0.24) * footing - this.leanR) * easing(11, dt);
    // Knees giving on a landing, and flinching. (In small steps: a spring shakes
    // itself apart at a low frame rate.)
    const f = this.jolt;
    for (let left = dt; left > 1e-6; left -= 1 / 60) {
      const h = Math.min(left, 1 / 60);
      this.squashV += (-this.squash * 150 - this.squashV * 17) * h;
      this.squash = clamp(this.squash + this.squashV * h, -0.36, 0.05);
      f.vx += (-f.x * 190 - f.vx * 17) * h;
      f.vz += (-f.z * 190 - f.vz * 17) * h;
      f.x += f.vx * h;
      f.z += f.vz * h;
    }

    const wave = (cycles: number, off = 0) => Math.cos(TAU * cycles * (this.phase - off));
    const go = this.go;
    const breath = Math.sin(t * 1.7);
    const sway = Math.sin(t * 0.55) * (1 - go) * (1 - crouch * 0.6);
    // Up over the standing foot in a walk; down on it, and off it, at a run.
    const bob = (mix(0.016, -0.03, smooth((gait - 1.8) / 2.4)) * wave(2, dut / 2) - 0.004) * go * (1 - 0.5 * crouch);
    const height = -sit(gait) * mix(0.3, 1, go) + bob - 0.47 * crouch + this.squash + 0.003 * breath;

    this.arms(weapon, speed, run, now, t, dt, m);
    const c = this.now;
    // Hips: turning with the forward leg, dipping on the lifted side.
    const swing = go * mix(0.09, 0.2, run) * (1 - 0.4 * crouch);
    j.body.position.set(sway * 0.014 - 0.018 * wave(1, dut / 2) * go * (1 - run), height - c.down * footing, 0.1 * crouch - c.go * footing);
    j.body.rotation.set(-this.leanF, 0, -this.leanR + (style?.lurch ?? 0) * wave(1, dut / 2) * go);
    j.hips.rotation.set(0, wrap(this.hips - aim) - swing * wave(1), (-0.055 * wave(1, dut / 2) * go + sway * 0.02) * footing);
    const twist = wrap(this.hips - aim);
    const pitch = clamp(m.pitch ?? 0, -1.2, 1.2);
    j.chest.rotation.set(
      pitch * 0.42 * (1 - this.ladder) * (1 - 0.6 * this.broom) - 0.42 * crouch - (style?.stoop ?? 0) + breath * 0.012 + c.cx + this.squash * 0.9 + f.x,
      wrap(this.chest - aim) + twist * mix(0.28, 0.08, this.armed) + swing * 1.05 * wave(1) + c.cy,
      0.03 * wave(1, dut / 2) * go - sway * 0.02 + c.cz + f.z,
    );
    this.offTheGround(j, speed, t, dt, aim);
    if (this.sitting > 0.002) this.sitDown(j);

    // The hips can't be higher than the standing legs reach.
    j.body.updateMatrix();
    j.hips.updateMatrix();
    let short = 0;
    for (const ft of this.feet) {
      if (!onFoot || ft.step >= 0) continue;
      v1.set(ft.side * HIP_X, 0, 0).applyMatrix4(j.hips.matrix).applyMatrix4(j.body.matrix);
      const flat = Math.hypot(ft.ankle.x - v1.x, ft.ankle.z - v1.z);
      const most = ft.ankle.y + Math.sqrt(Math.max(0.02, (LEG - 0.012) ** 2 - flat * flat));
      short = Math.max(short, v1.y - most);
    }
    // (Down in a hurry, up at leisure; in small steps, so it stays put at low frame rates.)
    const pull = short > this.drop ? 45 : 15;
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.dropV += ((Math.min(0.26, short) - this.drop) * pull * pull - this.dropV * 2 * pull) * h;
      this.drop += this.dropV * h;
    }
    j.body.position.y -= this.drop;
    j.body.updateMatrix();

    // ---- The head looks where you look, level ----
    this.nod += ((m.asleep && !m.lie ? 0.62 + breath * 0.03 : m.busy === "read" ? 0.42 : m.busy ? 0.22 : (emote?.nod ?? 0)) - this.nod) * easing(m.asleep ? 2 : 5, dt);
    const eyes = pitch * (1 - this.ladder * 0.3) - this.nod * (1 - Math.min(1, Math.abs(m.glance ?? 0) * 2) * (m.asleep ? 0 : 0.8));
    j.head.rotation.set(
      clamp(eyes - j.chest.rotation.x - j.body.rotation.x + breath * 0.01, -0.95, 0.95) + f.x * 1.3,
      clamp((m.glance ?? 0) - j.chest.rotation.y, -1.2, 1.2),
      -(j.body.rotation.z + j.chest.rotation.z) * 0.85,
    );

    if (m.maneuver?.kind === "dash" && !climbing && !flying) {
      const w = dashLean(m.maneuver.ms);
      const direction = Math.hypot(goF, goR);
      const forward = direction > 0.4 ? goF / direction : 1;
      const right = direction > 0.4 ? goR / direction : 0;
      this.dashPose(j, w, forward, right, onFoot);
    }
    const take = this.performing > 0.002 ? this.emote?.take : undefined;
    if (take) {
      // A recorded one: hips and feet first (the legs reach for those)...
      if (emote) this.stance.read(take, now - this.emoteAt);
      const { place, turns, feet } = this.stance;
      const w = this.performing;
      j.body.position.lerp(place, w);
      j.body.quaternion.slerp(NONE, w);
      [j.hips, j.chest, j.head].forEach((o, i) => o.quaternion.slerp(turns[i], w));
      for (const [i, f] of this.feet.entries()) {
        f.ankle.lerp(v1.copy(feet[i].at).setY(feet[i].at.y + FLOOR), w);
        f.heading += wrap(feet[i].heading - f.heading) * w;
        f.pitch = mix(f.pitch, feet[i].pitch, w);
      }
      j.body.updateMatrix();
      j.hips.updateMatrix();
    }
    this.legs(j);
    this.poseArms(j, extras, weapon, pitch, now);
    // ...then the arms.
    if (take) [j.armL, j.elbowL, j.handL, j.armR, j.elbowR, j.handR].forEach((o, i) => o.quaternion.slerp(this.stance.turns[3 + i], this.performing));
    if (this.emote?.wag) j.elbowR.rotation.z = Math.sin((now - this.emoteAt) * 0.0145) * this.emote.wag * this.performing * smooth((now - this.emoteAt) / 300) * (emote ? 1 : 0.5);
    if (this.performing > 0.5) extras.gripL.visible = extras.gripR.visible = extras.shield.visible = false;

    if (flying && m.maneuver && m.maneuver.kind !== "dash") {
      const progress = m.maneuver.ms / MANEUVER_MS[m.maneuver.kind];
      const sign = m.maneuver.kind === "rollLeft" ? 1 : -1;
      const arc = Math.sin(Math.PI * progress);
      // Rotate the entire riding pose after placing hands and feet so their
      // grip follows the broom all the way through the roll.
      j.body.rotateZ(sign * TAU * smooth(progress));
      j.body.position.x -= sign * 0.23 * arc;
      j.body.position.y += 0.16 * arc;
    }
    this.trail(j, extras, goF, goR, dt, this.swimming > 0.3 ? -5 : undefined);
    if (m.lie) {
      // Everything as if standing up straight, and then the whole of it tipped back.
      j.body.position.applyQuaternion(tipped);
      j.body.quaternion.premultiply(tipped);
      j.body.updateMatrix();
    }
  }

  // On a chair: the hips down on it, knees bent, feet on the floor in front.
  private sitDown(j: Joints): void {
    const w = this.sitting;
    const hips = FLOOR + this.seat + 0.13;
    j.body.position.y = mix(j.body.position.y, hips, w);
    j.body.position.z = mix(j.body.position.z, 0.06, w);
    j.body.rotation.x *= 1 - w;
    j.hips.rotation.y *= 1 - w;
    j.chest.rotation.x += 0.05 * w;
    // (Legs too short for the chair dangle.)
    const sole = Math.max(FLOOR + SOLE, hips - 0.56);
    for (const f of this.feet) {
      v1.set(f.side * (0.13 + this.nod * 0.04), sole, -0.4 + f.side * 0.03);
      f.ankle.lerp(v1, w);
      f.heading = mix(f.heading, -f.side * 0.12, w);
      f.pitch = mix(f.pitch, 0, w);
    }
  }

  private dashPose(j: Joints, w: number, forward: number, right: number, onFoot: boolean): void {
    j.body.position.y -= 0.14 * w;
    j.body.rotation.x = mix(j.body.rotation.x, -0.52 * forward, w);
    j.body.rotation.z = mix(j.body.rotation.z, -0.46 * right, w);
    j.chest.rotation.x -= 0.16 * forward * w;
    j.head.rotation.x += 0.32 * forward * w;
    j.body.updateMatrix();
    for (const f of this.feet) {
      const lead = f.side < 0;
      v1.set(f.side * 0.13, lead ? -0.47 : -0.61, lead ? -0.15 : 0.35).applyMatrix4(j.body.matrix);
      if (onFoot) v1.y = Math.max(v1.y, FLOOR + SOLE);
      f.ankle.lerp(v1, w);
      f.pitch = mix(f.pitch, lead ? -0.15 : -0.65, w);
    }
    const c = this.now;
    c.lx = mix(c.lx, -0.72, w);
    c.rx = mix(c.rx, 0.8, w);
    c.le = mix(c.le, 0.65, w);
    c.re = mix(c.re, 1.35, w);
  }

  // ---- Feet ----

  private place(p: THREE.Vector3, aim: number, size: number): void {
    this.placed = true;
    this.at.copy(p);
    this.slow.copy(this.v);
    this.hips = this.chest = this.lastAim = aim;
    this.going = this.wasAir = false;
    for (const f of this.feet) this.stand(f, p, size);
  }

  // Where a foot belongs under a standing body, in the world.
  private home(f: Foot, p: THREE.Vector3, size: number, go: number, out = v2): THREE.Vector3 {
    const wide = mix(0.115 + Math.abs(this.side) * 0.03, 0.082, go) + 0.05 * this.crouch;
    // A fighter's stance: the foot on the turned-away side goes back.
    const ahead = (this.side > 0 ? f.side : -f.side) * (this.stagger + 0.06 * this.crouch) * (1 - go);
    const [x, z] = [f.side * wide * size, -ahead * size];
    const [s, c] = [Math.sin(this.hips), Math.cos(this.hips)];
    return out.set(p.x + x * c + z * s, p.y + FLOOR * size, p.z - x * s + z * c);
  }

  private toes(f: Foot, go: number): number {
    return this.hips - f.side * mix(0.17, 0.05, go);
  }

  private stand(f: Foot, p: THREE.Vector3, size: number): void {
    const at = this.home(f, p, size, 0);
    [f.x, f.y, f.z] = [at.x, at.y, at.z];
    f.yaw = this.toes(f, 0);
    f.step = -1;
    f.stood = 1;
    f.pitch = 0;
  }

  // Off from standing: the foot that's further behind goes first.
  private setOff(dut: number): void {
    const [l, r] = this.feet;
    const v = this.v;
    const mid = l.step >= 0 ? l : r.step >= 0 ? r : null;
    if (mid) {
      const at = dut + mid.step * (1 - dut);
      this.phase = mid === l ? at : (at + 0.5) % 1;
      return;
    }
    const lead = (l.x - r.x) * v.x + (l.z - r.z) * v.z;
    this.phase = lead <= 0 ? dut : (dut + 0.5) % 1;
  }

  private land(): void {
    this.squashV -= Math.min(5.2, -this.fallSpeed * 0.45);
    this.fallSpeed = 0;
    this.v.y = 0; // (falling isn't going downhill)
    this.placeFromAir = true;
  }
  private placeFromAir = false;

  private walk(p: THREE.Vector3, size: number, cad: number, dut: number, speed: number, m: Moves, dt: number): void {
    const v = this.v;
    const flat = Math.hypot(v.x, v.z);
    const grade = flat > 0.5 ? clamp(v.y / flat, -1, 1) : 0; // uphill or down
    const run = smooth((speed - 3.2) / 4.2);
    const going = this.going;
    const lifts = going ? lift(speed) * size * (1 - 0.35 * this.crouch) : 0.05 * size;
    const stance = dut / cad; // seconds a foot stays down
    // Which way it's going against the way the hips face: toes and heels work
    // the usual way going forward, not at all sideways.
    const onward = flat > 0.1 ? Math.max(0, -(v.x * Math.sin(this.hips) + v.z * Math.cos(this.hips)) / flat) : 0;
    const floorAt = (x: number, z: number): number => {
      const guess = p.y + FLOOR * size + (flat > 0.1 ? (grade * ((x - p.x) * v.x + (z - p.z) * v.z)) / flat : 0);
      const h = m.floor?.(x, guess, z);
      return h !== undefined && h !== null && Math.abs(h - guess) < 0.42 * size ? h : guess;
    };
    // (On a stair, the front of the foot goes on the step and the heel hangs over.)
    const groundAt = (x: number, z: number, yaw: number): number =>
      m.floor ? Math.max(floorAt(x, z), floorAt(x - Math.sin(yaw) * 0.12 * size, z - Math.cos(yaw) * 0.12 * size)) : floorAt(x, z);
    if (this.placeFromAir) {
      // Down where they are, then into step.
      this.placeFromAir = false;
      const hung = this.feet.map((f) => p.y + (f.ankle.y - SOLE) * size);
      for (const f of this.feet) {
        const [s, c] = [Math.sin(this.lastAim), Math.cos(this.lastAim)];
        const [x, z] = [f.ankle.x * size, f.ankle.z * size];
        [f.x, f.z] = [p.x + x * c + z * s, p.z - x * s + z * c];
        f.yaw = this.toes(f, 0);
        f.y = groundAt(f.x, f.z, f.yaw);
        f.step = -1;
        f.stood = 1;
      }
      if (going && dut < 0.5) {
        // Landing at a run: the front foot takes it, the other swings on through.
        const [l, r] = this.feet;
        const front = (l.x - r.x) * v.x + (l.z - r.z) * v.z >= 0 ? 0 : 1;
        this.phase = front ? 0.5 : 0;
        const other = this.feet[1 - front];
        other.y = Math.max(other.y, hung[1 - front]);
        this.liftOff(other, lifts);
      } else if (going) this.setOff(dut);
    }
    for (const [i, f] of this.feet.entries()) {
      const at = (this.phase + (i ? 0.5 : 0)) % 1;
      const due = going && at >= dut ? (at - dut) / (1 - dut) : -1; // how far through a step the clock says it is
      const high = lifts * (f.side > 0 ? 1 - (this.style?.limp ?? 0) : 1);
      const h = this.home(f, p, size, this.go);
      const yaw = this.toes(f, this.go);
      if (f.step < 0) {
        f.stood += dt;
        // Up when it's this foot's turn, or when the body has left it behind.
        const away = Math.hypot(h.x - f.x, h.z - f.z);
        if (going && ((due >= 0 && due < 0.6 && f.stood > stance * 0.4) || away > 0.56 * size)) this.liftOff(f, high);
      }
      if (f.step >= 0) {
        // Swinging: from where it lifted to where it'll land, there when the clock says.
        const usual = going ? cad / (1 - dut) : 1 / 0.24;
        const left = due >= 0 ? (1 - at) / cad : 0;
        const pace = going ? clamp((1 - f.step) / Math.max(left, 1e-3), usual * 0.7, Math.max(usual * 1.9, 6)) : usual;
        f.step = Math.min(1, f.step + pace * dt);
        const ahead = (1 - f.step) / pace + (going ? stance * 0.5 * mix(0.92, 0.78, run) : 0);
        const k = f.stood < 0 ? 1 : easing(16, dt);
        f.stood = 0;
        f.goal.x += (h.x + v.x * ahead - f.goal.x) * k;
        f.goal.z += (h.z + v.z * ahead - f.goal.z) * k;
        f.goal.y += (groundAt(f.goal.x, f.goal.z, yaw) - f.goal.y) * Math.max(k, easing(30, dt));
        f.up += (high - f.up) * easing(14, dt);
        const e = smooth(f.step);
        f.x = mix(f.from.x, f.goal.x, e);
        f.z = mix(f.from.z, f.goal.z, e);
        // (Higher over a step's edge. Up quickly, down slowly.)
        const climb = f.goal.y - f.from.y;
        f.y = f.from.y + climb * e + (f.up + Math.min(0.15, Math.abs(climb) * 0.3)) * Math.sin(Math.PI * f.step * (1.25 - 0.25 * f.step));
        // (But no higher than a knee can fold: running up steep stairs.)
        const over = f.y - (p.y + (FLOOR + 0.4) * size);
        if (over > 0) f.y -= over - 0.12 * size * (1 - Math.exp(-over / (0.12 * size)));
        f.yaw = f.from.yaw + wrap(yaw - f.from.yaw) * e;
        const pitch = going ? onward * mix(-toeOff(speed) * 1.08, heel(speed), smooth(f.step / 0.82)) : 0;
        f.pitch += (pitch - f.pitch) * easing(45, dt);
        if (f.step >= 1) {
          f.step = -1;
          f.y = f.goal.y;
          this.steps++;
        }
      } else {
        const u = at / dut;
        const pitch = going && due < 0 ? onward * (heel(speed) * Math.max(0, 1 - u / 0.2) - toeOff(speed) * smooth((u - 0.5) / 0.5)) : 0;
        f.pitch += (pitch - f.pitch) * easing(going ? 45 : 14, dt);
        // Dragged too far from under the body (a dash, a shove): it slides along.
        const [ox, oz] = [f.x - h.x, f.z - h.z];
        const off = Math.hypot(ox, oz);
        const most = 0.66 * size;
        if (off > most) {
          f.x = h.x + (ox / off) * most;
          f.z = h.z + (oz / off) * most;
          f.y = groundAt(f.x, f.z, f.yaw);
        }
      }
    }
    // Standing around: step back under yourself when you've turned or drifted.
    if (going || this.feet.some((f) => f.step >= 0)) return;
    let worst: Foot | null = null;
    let most = 1;
    for (const f of this.feet) {
      const h = this.home(f, p, size, 0);
      const off = Math.hypot(f.x - h.x, f.z - h.z) / (0.085 * size) + Math.abs(wrap(this.toes(f, 0) - f.yaw)) / 0.42;
      if (off > most) [worst, most] = [f, off];
    }
    if (worst) this.liftOff(worst, lifts);
  }

  private liftOff(f: Foot, up: number): void {
    f.from = { x: f.x, y: f.y, z: f.z, yaw: f.yaw };
    f.goal = { x: f.x, y: f.y, z: f.z };
    f.step = 0;
    f.stood = -1; // (just now)
    f.up = up;
  }

  // Ankles, as seen from the middle of the body.
  private plantAnkles(p: THREE.Vector3, sin: number, cos: number, size: number, aim: number, onFoot: boolean): void {
    for (const f of this.feet) {
      if (!onFoot) continue;
      const [dx, dz] = [(f.x - p.x) / size, (f.z - p.z) / size];
      f.heading = wrap(f.yaw - aim);
      // Up on the toes, or back on the heel: the ankle turns around that.
      const th = f.pitch;
      const pivot = th < 0 ? -0.11 : 0.06;
      const up = SOLE * Math.cos(th) + pivot * Math.sin(th);
      const along = pivot + SOLE * Math.sin(th) - pivot * Math.cos(th);
      const [s, c] = [Math.sin(f.heading), Math.cos(f.heading)];
      f.ankle.set(dx * cos - dz * sin + along * s, (f.y - p.y) / size + up, dx * sin + dz * cos + along * c);
    }
  }

  private legs(j: Joints): void {
    m1.multiplyMatrices(j.body.matrix, j.hips.matrix);
    m2.copy(m1).invert();
    q1.setFromRotationMatrix(m1);
    q2.copy(q1).invert();
    const facing = j.hips.rotation.y;
    for (const [f, leg, knee, ankle] of [
      [this.feet[0], j.legL, j.kneeL, j.footL],
      [this.feet[1], j.legR, j.kneeR, j.footR],
    ] as const) {
      const to = v1.copy(f.ankle).applyMatrix4(m2);
      to.x -= f.side * HIP_X;
      // The knee points between the way the foot and the hips do, a little out.
      const way = facing + wrap(f.heading - facing) * 0.6 - f.side * (0.06 + 0.3 * this.crouch);
      hinge.set(Math.cos(way), 0, -Math.sin(way)).applyQuaternion(q2);
      reach(leg, knee, to, hinge, THIGH, SHIN, true);
      // The foot stays flat on the ground (or pitched), whatever the leg does.
      q3.copy(q1).multiply(leg.quaternion).multiply(knee.quaternion).invert();
      ankle.quaternion.copy(q3).multiply(q1b.setFromEuler(euler.set(f.pitch, f.heading, 0)));
    }
  }

  // ---- In the air, on a ladder, on a broom ----

  private offTheGround(j: Joints, speed: number, t: number, dt: number, aim: number): void {
    const v = this.v;
    if (this.air > 0.002) {
      // Going up: a knee up, the other leg trailing. Coming down: reaching for the ground.
      const down = smooth((3 - v.y) / 7);
      const far = clamp(speed / 6, 0.35, 1);
      const lead = this.phase >= 0.25 && this.phase < 0.75 ? 1 : 0; // whichever foot was coming through
      for (const [i, f] of this.feet.entries()) {
        const first = i === lead;
        const dangle = Math.sin(t * 7 + i * 2.4) * 0.02 * smooth((-v.y - 8) / 8);
        v1.set(
          f.side * mix(0.095, 0.13, down),
          first ? mix(-0.5, -0.77, down) + dangle : mix(-0.7, -0.79, down) - dangle,
          first ? mix(-0.24, -0.15, down) * far : mix(0.26, 0.12, down) * far + dangle,
        );
        if (!this.wasAir) continue; // (landed: they're planted already)
        f.ankle.lerpVectors(f.hung, v1, smooth(this.air));
        f.heading += wrap(this.hips - aim - f.heading) * easing(10, dt);
        const point = first ? mix(-0.3, -0.12, down) : mix(-0.95, -0.45, down);
        f.pitch += (point - f.pitch) * easing(12, dt);
      }
      j.chest.rotation.x += this.air * mix(0.05, -0.12, down);
    }
    if (this.ladder > 0.002) {
      // Hand over hand: each holds its rung while the body goes past it.
      this.climbed += (v.y * dt) / 0.72;
      const w = this.ladder;
      for (const [i, f] of this.feet.entries()) {
        v1.set(f.side * 0.11, -0.6 + rung(this.climbed + (i ? 0.5 : 0)) * 0.4, -0.24);
        f.ankle.lerp(v1, w);
        f.heading = mix(f.heading, 0, w);
        f.pitch = mix(f.pitch, 0.1, w);
      }
      j.body.position.y = mix(j.body.position.y, -0.03, w);
      j.body.position.z = mix(j.body.position.z, 0.02, w);
      j.hips.rotation.y *= 1 - w;
      j.chest.rotation.y = mix(j.chest.rotation.y, 0.09 * Math.sin(TAU * this.climbed), w);
      j.chest.rotation.x = mix(j.chest.rotation.x, -0.06, w);
    }
    if (this.broom > 0.002) {
      // Astride it, leaning into the wind and into turns, feet trailing.
      const w = this.broom;
      const flat = clamp(speed / 14, 0, 1);
      const bank = clamp(this.turnRate * speed * 0.03, -0.55, 0.55);
      const climb = clamp(v.y * 0.045, -0.4, 0.4);
      j.body.rotation.x = mix(j.body.rotation.x, climb - 0.05, w);
      j.body.rotation.z = mix(j.body.rotation.z, bank - this.sideways(aim) * 0.02, w);
      j.body.position.set(0, mix(j.body.position.y, -0.02 + Math.sin(t * 2.1) * 0.025, w), mix(j.body.position.z, 0.06, w));
      j.hips.rotation.y *= 1 - w;
      j.chest.rotation.x = mix(j.chest.rotation.x, -0.52 - 0.26 * flat, w);
      j.chest.rotation.y *= 1 - 0.7 * w;
      j.body.updateMatrix();
      for (const [i, f] of this.feet.entries()) {
        const loose = Math.sin(t * 2.6 + i * 1.7) * 0.02;
        v1.set(f.side * 0.13, mix(-0.62, -0.5, flat) + loose, mix(0.12, 0.42, flat)).applyMatrix4(j.body.matrix);
        f.ankle.lerp(v1, w);
        f.heading = mix(f.heading, -f.side * 0.12, w);
        f.pitch = mix(f.pitch, mix(-0.5, -1, flat), w);
      }
    }
    if (this.swimming > 0.002) this.swim(j, t, dt, aim);
    // (Off the ground, a foot's place in the world goes along with it.)
    if (!this.going && (this.air > 0.5 || this.ladder > 0.5 || this.broom > 0.5 || this.swimming > 0.5)) for (const f of this.feet) f.step = -1;
    if (this.ladder > 0.3 || this.broom > 0.3 || this.swimming > 0.3) {
      this.placeFromAir = true;
      for (const f of this.feet) f.hung.copy(f.ankle);
    }
  }

  // In the water: treading it when still, else stretched out the way it's going.
  // On the surface that's a crawl with the legs fluttering; under it both arms
  // and both legs push at once, with a glide in between.
  private swim(j: Joints, t: number, dt: number, aim: number): void {
    const v = this.v;
    const w = this.swimming;
    const onward = -(v.x * Math.sin(aim) + v.z * Math.cos(aim));
    const pace = Math.hypot(Math.max(0, onward), v.y * this.under);
    this.stretched += (smooth((pace - 0.5) / 1.6) - this.stretched) * easing(5, dt);
    const lie = this.stretched;
    const { under } = this;
    this.strokes += dt * mix(0.55, mix(0.36, 0.3, under) + 0.15 * pace, lie);
    // Head first: level, or up or down the way it goes.
    const climb = Math.atan2(v.y, Math.max(0.4, onward)) * under;
    const tilt = mix(-0.12, clamp(-1.36 + climb, -2.7, 0.1), lie);
    const roll = lie * (1 - under) * 0.34 * Math.sin(TAU * this.strokes);
    j.body.rotation.set(mix(j.body.rotation.x, tilt, w), 0, mix(j.body.rotation.z, 0, w));
    j.body.position.set(0, mix(j.body.position.y, mix(0.03 * Math.sin(t * 1.9), 0.3 * (1 - under), lie), w), mix(j.body.position.z, 0, w));
    j.hips.rotation.y = mix(j.hips.rotation.y, roll * 0.5, w);
    j.chest.rotation.set(mix(j.chest.rotation.x, 0.12 * lie, w), mix(j.chest.rotation.y, roll, w), j.chest.rotation.z * (1 - w));
    j.body.updateMatrix();
    const kick = this.kick();
    for (const f of this.feet) {
      const beat = Math.sin(TAU * this.strokes * 3 + (f.side > 0 ? Math.PI : 0));
      const round = TAU * this.strokes * 1.6 + (f.side > 0 ? Math.PI : 0);
      // Treading: one after the other, round and round, like on a bicycle.
      v1.set(f.side * 0.15, -0.68 + 0.09 * Math.cos(round), -0.08 + 0.17 * Math.sin(round));
      v2.set(f.side * mix(0.08, 0.1 + 0.2 * kick.wide, under), mix(-0.85, -0.86 + 0.34 * kick.tuck, under), mix(0.13 * beat, -0.12 * kick.tuck, under));
      v1.lerp(v2, lie).applyMatrix4(j.body.matrix);
      f.ankle.lerp(v1, w);
      f.heading = mix(f.heading, -f.side * 0.1, w);
      f.pitch = mix(f.pitch, mix(-0.6, tilt - 1 + 0.5 * kick.tuck * under, lie), w);
    }
  }

  // Under water: legs drawn up (tuck), then apart and together; arms the other
  // way round. (Half of the time it glides.)
  private kick(): { tuck: number; wide: number; pull: number } {
    const k = ((this.strokes % 1) + 1) % 1;
    return { tuck: smooth((k - 0.12) / 0.26) * (1 - smooth((k - 0.42) / 0.16)), wide: smooth((k - 0.3) / 0.14) * (1 - smooth((k - 0.48) / 0.2)), pull: smooth(k / 0.24) * (1 - smooth((k - 0.34) / 0.24)) };
  }

  private swimArms(j: Joints): void {
    const w = this.swimming;
    const { stretched: lie, under } = this;
    const { pull } = this.kick();
    for (const [side, arm, elbow] of [[-1, j.armL, j.elbowL], [1, j.armR, j.elbowR]] as const) {
      const turn = TAU * (this.strokes + (side < 0 ? 0.5 : 0));
      // The crawl: reaching ahead, down past the hip, and back over the water.
      const over = Math.max(0, -Math.sin(turn)); // (on the way back)
      const crawl = [2.95 - (((turn % TAU) + TAU) % TAU), 0.12 + 0.35 * over, 0.3 + 1.1 * over];
      const both = [mix(2.95, 1.15, pull), mix(0.06, 0.75, Math.sin(Math.PI * Math.min(1, pull))) + 0.25 * pull, mix(0.05, 1.5, pull)];
      const scull = Math.sin(TAU * this.strokes * 1.1);
      const tread = [0.75, 0.62 + 0.3 * scull, 0.7 - 0.2 * scull];
      const set = (p: number[], o: THREE.Quaternion) => o.setFromEuler(armTurn.set(p[0], 0, side * p[1]));
      set(tread, q1).slerp(set(crawl, q2).slerp(set(both, q3), under), lie);
      arm.quaternion.slerp(q1, w);
      elbow.rotation.set(mix(elbow.rotation.x, mix(tread[2], mix(crawl[2], both[2], under), lie), w), 0, 0);
    }
  }

  private sideways(aim: number): number {
    return this.v.x * Math.cos(aim) - this.v.z * Math.sin(aim);
  }

  // ---- Arms ----

  // The pose's numbers: how the weapon's held, the arms' swing, the attack.
  private arms(weapon: Held | null, speed: number, run: number, now: number, t: number, dt: number, m: Moves): void {
    const h = this.style?.hold ?? HOLDS[weapon ?? "none"];
    const sprint = h.run ? smooth((speed - 4.6) / 3) * this.go : 0;
    const k = easing(12, dt);
    for (const ch of CHANNELS) {
      const want = mix(h.pose[ch] ?? 0, h.run?.[ch] ?? h.pose[ch] ?? 0, sprint);
      this.hold[ch] += (want - this.hold[ch]) * k;
    }
    // The clip.
    let along = -1;
    if (this.clip) {
      along = (now - this.clipAt) / this.clip.ms;
      if (along >= 1.6 || along < 0) this.clip = null;
    }
    const c = this.now;
    const swing = armSwing(speed) * this.go * (1 - 0.5 * this.crouch);
    const wave = Math.cos(TAU * this.phase); // +1: the right arm forward
    const empty = 1 - this.armed;
    const bend = empty * (0.2 + 1.15 * smooth((speed - 2) / 3.6) * this.go);
    const idle = Math.sin(t * 1.7 - 0.6) * 0.02;
    const up = this.falling;
    // Mid-leap: the arm opposite the leg that's forward.
    const leap = this.air * clamp(speed / 6, 0, 1) * (1 - 0.6 * up) * (this.phase >= 0.25 && this.phase < 0.75 ? -0.55 : 0.55);
    const base: Partial<Record<Channel, number>> = {
      rx: this.hold.rx + (wave * swing + leap - 0.1 * run * this.go) * mix(1, h.swing[0], this.armed) + idle,
      lx: this.hold.lx + (-wave * swing - leap - 0.1 * run * this.go) * mix(1, h.swing[1], this.armed) - idle,
      ry: this.hold.ry + empty * run * 0.18 * this.go * (0.6 + wave * 0.6),
      ly: this.hold.ly + empty * run * 0.18 * this.go * (0.6 - wave * 0.6),
      rz: this.hold.rz + empty * 0.17 + this.air * (0.25 + 0.55 * up) * mix(1, 0.35, this.armed),
      lz: this.hold.lz + empty * 0.17 + this.air * (0.25 + 0.55 * up) * mix(1, 0.6, this.armed),
      re: this.hold.re + bend + empty * swing * 0.35 * Math.max(0, wave) + this.air * empty * 0.35,
      le: this.hold.le + bend * mix(1, 0.3, this.armed) + empty * swing * 0.35 * Math.max(0, -wave) + this.air * empty * 0.35,
    };
    // Sitting: hands in the lap. Eating: one of them to the mouth, every so
    // often. A book is held up in both; work is done in front of them.
    const lay = (w: number, pose: Partial<Record<Channel, number>>) => {
      if (w > 0.002) for (const ch of Object.keys(pose) as Channel[]) base[ch] = mix(base[ch] ?? 0, pose[ch]!, w);
    };
    this.talking += ((m.talk ? 1 : 0) - this.talking) * easing(6, dt);
    for (const what of ["eat", "read", "work"] as const) this.hands[what] += ((m.busy === what && !m.talk ? 1 : 0) - this.hands[what]) * easing(5, dt);
    lay(this.sitting, { rx: 0.42, lx: 0.42, re: 0.75, le: 0.75, ry: 0.12, ly: 0.12, rz: 0.06, lz: 0.06 });
    if (this.hands.eat > 0.002) {
      const bite = smooth(Math.sin(t * 1.15) * 2.2 - 0.9);
      const sip = smooth(Math.sin(t * 0.41 + 2) * 3 - 2.2);
      lay(this.hands.eat, { rx: mix(0.75, 1.05, bite), re: mix(0.95, 2.05, bite), ry: mix(0.1, 0.35, bite), lx: mix(0.7, 1.05, sip), le: mix(0.9, 2, sip), ly: mix(0.1, 0.35, sip) });
    }
    lay(this.hands.read, { rx: 0.62, lx: 0.62, re: 1.35, le: 1.35, ry: 0.2, ly: 0.2, rz: 0.02, lz: 0.02 });
    if (this.hands.work > 0.002) lay(this.hands.work, { rx: 0.72 + 0.14 * Math.sin(t * 2.6), re: 0.85 + 0.2 * Math.cos(t * 2.6), ry: 0.12 + 0.2 * Math.sin(t * 1.3), lx: 0.55, le: 0.9 + 0.08 * Math.sin(t * 1.7), ly: 0.15 });
    if (this.talking > 0.002) {
      // Talking with their hands.
      const a = Math.sin(t * 2.3) * Math.sin(t * 0.7);
      lay(this.talking, { rx: 0.35 + a * 0.18, re: 1.25 + Math.sin(t * 3.1) * 0.2, ry: 0.1 + a * 0.2, le: 0.5 + Math.sin(t * 1.9) * 0.12 });
    }
    for (const ch of CHANNELS) {
      const b = base[ch] ?? this.hold[ch];
      c[ch] = this.clip && along < 1 ? sample(this.clip, ch, along, b, this.before[ch]) : b;
      const shown = this.emote?.clip;
      if (shown && this.performing > 0.002) c[ch] = mix(c[ch], sample(shown, ch, clamp((now - this.emoteAt) / shown.ms, 0, 1), c[ch], c[ch]), this.performing);
    }
  }

  private poseArms(j: Joints, x: Extras, weapon: Held | null, pitch: number, now: number): void {
    const c = this.now;
    // Aiming up or down: the chest does part of it, a raised arm the rest.
    const rest = pitch * 0.55;
    j.armR.rotation.set(c.rx + rest * clamp(c.rx / 1.3, 0, 1) * this.armed, c.ry, c.rz);
    j.armL.rotation.set(c.lx + rest * clamp(c.lx / 1.3, 0, 1) * this.armed, -c.ly, -c.lz);
    j.elbowR.rotation.set(Math.max(0, c.re), 0, 0);
    j.elbowL.rotation.set(Math.max(0, c.le), 0, 0);
    j.handR.quaternion.identity();
    j.handL.quaternion.identity();
    x.gripR.rotation.x = -Math.PI / 2 - c.rw;
    x.gripL.rotation.x = -Math.PI / 2 - c.lw;
    if (this.swimming > 0.002) this.swimArms(j);
    const busy = Math.max(this.ladder, this.broom);
    // Armed on a broom, the right hand keeps its weapon and the left one steers,
    // unless it's needed too: for a shield, or for a shot.
    // A wand is put away, and comes out only to cast.
    const cast = weapon === "wand" && this.clip ? smooth((now - this.clipAt) / this.clip.ms / 0.1) * (1 - smooth(((now - this.clipAt) / this.clip.ms - 0.72) / 0.28)) : 0;
    const armed = !!weapon && weapon !== "wand" && this.broom > this.ladder;
    const both = armed && (x.shield.children.length > 0 || ((weapon === "bow" || weapon === "staff") && !!this.clip));
    const [busyL, busyR] = [both ? 0 : busy, armed ? 0 : busy * (1 - cast)];
    j.armR.rotation.x -= j.chest.rotation.x * this.broom * cast; // (leaning forward, but aiming level)
    x.gripR.visible = Math.max(busyR, this.swimming) < 0.5;
    x.gripL.visible = x.shield.visible = Math.max(busyL, this.swimming) < 0.5;

    if (weapon === "bow" && busyL < 0.5 && this.swimming < 0.5) this.drawBow(j, x, now);
    // (A gun on a broom: in one hand, pointing where you look.)
    if (isGun(weapon) && this.ladder < 0.5 && this.swimming < 0.5) {
      j.armR.rotation.x -= j.chest.rotation.x * this.broom;
      this.holdGun(j, x, weapon, pitch, now, busy < 0.5);
    }
    if (weapon === "staff" && this.clip && busyL < 0.5) {
      // Both hands on the staff for the thrust.
      const k = (now - this.clipAt) / this.clip.ms;
      const w = smooth(k / 0.1) * (1 - smooth((k - 0.62) / 0.3));
      if (w > 0) {
        v1.set(0, 0.34, 0);
        this.handTo(j, x.gripR, v1, w, elbowOut.set(-0.45, -0.35, 0.8));
      }
    }
    if (busy > 0.002) {
      // Hands on the rungs, or on the broomstick.
      j.chest.updateMatrix();
      m1.multiplyMatrices(j.body.matrix, j.chest.matrix).invert();
      for (const [side, arm, elbow] of [[-1, j.armL, j.elbowL], [1, j.armR, j.elbowR]] as const) {
        const busy = side < 0 ? busyL : busyR;
        if (!busy) continue;
        const stick = this.ladder >= this.broom ? undefined : x.stick?.[side < 0 ? 0 : 1];
        if (stick) this.grasp(j, stick, arm, side < 0 ? x.gripL : x.gripR, busy);
        else v1.set(side * 0.16, 0.6 + rung(this.climbed + (side < 0 ? 0.5 : 0)) * 0.42, -0.32).applyMatrix4(m1);
        v1.x -= arm.position.x;
        v1.y -= SHOULDER_Y;
        q1.copy(arm.quaternion);
        q2.copy(elbow.quaternion);
        // (Elbows out to the sides on a ladder, down on a broom.)
        if (this.ladder >= this.broom) elbowOut.set(side, -0.45, 0.35);
        else elbowOut.set(side * 0.75, -0.3, 0.6);
        reach(arm, elbow, v1, elbowHinge(v1, elbowOut, hinge), UPPER_ARM, FOREARM, false);
        arm.quaternion.slerpQuaternions(q1, q3.copy(arm.quaternion), busy);
        elbow.quaternion.slerpQuaternions(q2, q3.copy(elbow.quaternion), busy);
        // The wrist bends so that the fist stays round the stick.
        if (stick) (side < 0 ? j.handL : j.handR).quaternion.slerp(q3.copy(arm.quaternion).multiply(elbow.quaternion).invert().multiply(qHand), busy);
      }
    }
    if (x.shield.children.length) {
      // The shield faces forward, wherever the arm holds it.
      j.armL.updateMatrix();
      j.elbowL.updateMatrix();
      v1.set(0, -FOREARM * 0.7, 0).applyMatrix4(j.elbowL.matrix).applyMatrix4(j.armL.matrix);
      v2.set(0, -FOREARM, 0).applyMatrix4(j.elbowL.matrix).applyMatrix4(j.armL.matrix); // (the fist stays behind it)
      x.shield.position.set(v1.x + 0.06, v1.y - 0.06, Math.min(v1.z - 0.09, v2.z - 0.07));
      x.shield.rotation.set(-j.chest.rotation.x * 0.7, -j.chest.rotation.y * 0.75 + 0.12, 0);
    }
  }

  // A fist round a broomstick: sets how the hand is turned (qHand) and where
  // its wrist is (v1), as the chest sees it (m1: into the chest's space).
  private grasp(j: Joints, [at, way]: Stick[number], arm: THREE.Object3D, grip: THREE.Object3D, w: number): void {
    m2.multiplyMatrices(m1, j.body.matrix).multiply(SEAT);
    grab.copy(at).applyMatrix4(m2);
    along.copy(way).transformDirection(m2);
    // The knuckles away from the shoulder, the thumb toward the broom's nose.
    down.subVectors(grab, arm.position);
    down.addScaledVector(along, -down.dot(along)).normalize();
    m2.makeBasis(v1.crossVectors(down, along), v2.copy(down).negate(), along.negate());
    qHand.setFromRotationMatrix(m2);
    grip.rotation.x = mix(grip.rotation.x, -Math.PI / 2, w);
    v1.copy(grip.position).applyQuaternion(qHand).negate().add(grab);
  }

  // A gun points where they look, whatever the arms are doing; hanging down a
  // little at a run. The left hand goes to its place on it.
  private holdGun(j: Joints, x: Extras, gun: GunId, pitch: number, now: number, both: boolean): void {
    const { hold, left } = LOOK_OF[gun];
    const low = this.lowered * 0.6;
    const kick = this.clip && this.clip.ms < 200 ? Math.exp(-(now - this.clipAt) / 45) * 0.09 : 0;
    j.chest.updateMatrix();
    q1.setFromRotationMatrix(m1.multiplyMatrices(j.body.matrix, j.chest.matrix)).invert();
    // (Into the chest's space; then how the hand is turned for that.)
    q1.multiply(q2.setFromEuler(gunTurn.set(pitch * (1 - low) + kick - low * 0.7, low * 0.7, 0, "YXZ"))).multiply(q2.setFromAxisAngle(xAxis, Math.PI / 2));
    x.gripR.rotation.x = -Math.PI / 2;
    j.handR.quaternion.copy(j.armR.quaternion).multiply(j.elbowR.quaternion).invert().multiply(q1);
    if (!both) return;
    v1.set(...left).multiplyScalar(0.8);
    this.handTo(j, x.gripR, v1, 1, elbowOut.set(-0.6, hold === "pistol" ? -0.3 : -0.7, 0.4));
  }

  // The left hand on the bowstring: let go of it, reach for an arrow, draw.
  private drawBow(j: Joints, x: Extras, now: number): void {
    const k = this.clip ? (now - this.clipAt) / this.clip.ms : 1;
    const draw = bowDraw(k);
    // Lowered while sprinting, with the string half let down.
    // (Where setBowDraw puts it, in WeaponModels.ts.)
    const string = 0.094 + draw * (1 - 0.65 * this.lowered) * 0.4;
    const loose = k < 0.42 ? smooth(k / 0.06) * (1 - smooth((k - 0.2) / 0.22)) : 0;
    v1.set(0, 0.075, string).multiplyScalar(0.8);
    if (loose > 0) v1.add(v2.set(-0.1 * loose, 0.02 * loose, 0.2 * loose));
    this.handTo(j, x.gripR, v1, 1, elbowOut.set(-0.75, 0.25, 0.6));
  }

  // Put the left hand at a spot on whatever the right one holds.
  private handTo(j: Joints, grip: THREE.Object3D, at: THREE.Vector3, w: number, elbow: THREE.Vector3): void {
    for (const o of [j.armR, j.elbowR, j.handR, grip]) {
      o.updateMatrix();
    }
    at.applyMatrix4(grip.matrix).applyMatrix4(j.handR.matrix).applyMatrix4(j.elbowR.matrix).applyMatrix4(j.armR.matrix);
    // (The palm goes there: what a closed hand holds is a little beside it.)
    at.sub(j.armL.position);
    q1.copy(j.armL.quaternion);
    q2.copy(j.elbowL.quaternion);
    reach(j.armL, j.elbowL, at, elbowHinge(at, elbow, hinge), UPPER_ARM, FOREARM, false);
    if (w >= 1) return;
    j.armL.quaternion.slerpQuaternions(q1, q3.copy(j.armL.quaternion), w);
    j.elbowL.quaternion.slerpQuaternions(q2, q3.copy(j.elbowL.quaternion), w);
  }

  // ---- What follows along ----

  private trail(j: Joints, x: Extras, goF: number, goR: number, dt: number, ground = FLOOR - j.body.position.y - j.hips.position.y): void {
    // Capes and ponytails: hanging straight down, blown back by speed.
    const tip = j.body.rotation.x + j.chest.rotation.x;
    const roll = j.body.rotation.z + j.chest.rotation.z;
    for (const d of x.dangles) {
      const want = clamp(d.rest - tip * d.loose - clamp(goF / 8, -0.4, 1.3) * d.back + clamp(this.v.y, -9, 5) * 0.035 * d.back, -d.most, 0.12);
      const wantZ = clamp(-roll * d.loose - goR * 0.03 * d.back, -0.5, 0.5);
      d.vx += ((want - d.x) * 70 - d.vx * 9) * dt;
      d.vz += ((wantZ - d.z) * 70 - d.vz * 9) * dt;
      d.x = clamp(d.x + d.vx * dt, -d.most, 0.12);
      d.z += d.vz * dt;
      d.o.rotation.x = d.x;
      d.o.rotation.z = d.z;
    }
    if (!x.skirt) return;
    // Where the legs are under the skirt, from the hips.
    const [l, r] = SHAPES;
    for (const [shape, side, leg, knee, ankle] of [[l, -1, j.legL, j.kneeL, j.footL], [r, 1, j.legR, j.kneeR, j.footR]] as const) {
      shape.hip.set(side * HIP_X, 0, 0);
      shape.knee.set(0, -THIGH, 0).applyQuaternion(leg.quaternion).add(shape.hip);
      q1.copy(leg.quaternion).multiply(knee.quaternion);
      shape.ankle.set(0, -SHIN, 0).applyQuaternion(q1).add(shape.knee);
      shape.toes.set(0, -0.03, -0.1).applyQuaternion(q1.multiply(ankle.quaternion)).add(shape.ankle);
    }
    x.skirt.drape(SHAPES, ground, clamp(goF * 0.012, -0.05, 0.13), clamp(-goR * 0.012, -0.08, 0.08), dt, this.broom);
  }
}

const NONE = new THREE.Quaternion();
const q1b = new THREE.Quaternion();
const tipped = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const SHAPES: Leg[] = [0, 1].map(() => ({ hip: new THREE.Vector3(), knee: new THREE.Vector3(), ankle: new THREE.Vector3(), toes: new THREE.Vector3() }));

// Climbing: from 0.5 (just grabbed, high up) to -0.5 (about to let go), then up again.
function rung(cycle: number): number {
  const k = ((cycle % 1) + 1) % 1;
  return k < 0.6 ? 0.5 - k / 0.6 : smooth((k - 0.6) / 0.4) - 0.5;
}

// How far the string is drawn, k of the way through a shot (1: ready for the next).
export function bowDraw(k: number): number {
  if (k < 0 || k >= 1) return 1;
  return k < 0.4 ? Math.max(0, 1 - k / 0.03) : smooth((k - 0.42) / 0.5);
}
