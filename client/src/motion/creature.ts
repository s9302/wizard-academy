// What monsters and bosses move with: attacks that draw back and then land,
// feet that stay where they're put, tails that follow, robes that trail.
// How each kind uses them is in beasts.ts, giants.ts and fliers.ts.
//
// Game-dev notes:
// - The server tells us when a creature starts to draw back, and when the blow
//   lands. Both are shown the moment we hear of them (its walking around is
//   shown a little in the past, to keep it smooth): you need all the time
//   there is to get out of the way.
// - A foot is put down on a spot in the world and stays there until its next
//   step, like people's feet (avatarMotion.ts), whatever the body above it
//   does. The legs are bent to reach it afterwards.
// - Weight is mostly delay: the heavier a part, and the further out it hangs,
//   the later it follows.

import * as THREE from "three";
import type { Ground } from "./avatarMotion.ts";
import { clamp, easing, mix, smooth, Spring, wrap } from "./ease.ts";
import { reach } from "./rig.ts";

export type Joints = Record<string, THREE.Object3D>;

// Where a creature is this frame (its middle), and how it's moving.
export type Doing = {
  now: number; // ms
  dt: number; // seconds since the last frame
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number; // m/s
  vy: number;
  vz: number;
  ground?: Ground;
};

const STRIKE_MS = 100;
const STAY_MS = 130; // the end of a blow, held for a moment

// An attack: it draws back (up), then the blow (hit).
export class Act {
  kind = "";
  up = 0; // 0..1: how far drawn back
  hit = 0; // 0..1: how far into the blow
  private phase: "rest" | "up" | "hit" = "rest";
  private at = 0;
  private ms = 500;
  private from = 0;
  private last = 0;
  private readonly backMs: number;

  // backMs: how long it takes to get back up afterwards.
  constructor(backMs = 450) {
    this.backMs = backMs;
  }

  // Seconds since the last blow began.
  since(now: number): number {
    return this.phase === "hit" ? (now - this.at) / 1000 : Infinity;
  }

  // Drawing back; the blow comes in about `ms`.
  draw(kind: string, ms: number, now: number): void {
    [this.phase, this.kind, this.ms, this.at, this.from] = ["up", kind, ms, now, this.up];
  }

  // Now it lands. (Much too soon? Then it was thrown off, and only stands up again.)
  land(now: number): boolean {
    if (this.phase !== "up") return false;
    const real = now - this.at > this.ms * 0.6;
    [this.phase, this.at, this.from] = [real ? "hit" : "rest", now, this.up];
    return real;
  }

  // A blow without drawing back first (unless it's in the middle of one).
  strike(kind: string, now: number): void {
    if (this.phase === "up" || (this.kind === kind && this.since(now) < 0.3)) return;
    [this.phase, this.kind, this.at, this.from] = ["hit", kind, now, this.up];
  }

  // Stay in the blow (in mid-leap).
  sustain(now: number): void {
    if (this.phase === "hit") this.at = Math.max(this.at, now - STRIKE_MS - STAY_MS);
  }

  step(now: number): void {
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    const t = now - this.at;
    if (this.phase === "up") {
      // Quickly at first, then straining.
      this.up = mix(this.from, 1, 1 - (1 - clamp(t / (this.ms * 0.85), 0, 1)) ** 3);
      this.hit -= this.hit * easing(14, dt);
      if (t > this.ms + 1200) this.phase = "rest"; // (the blow never came)
    } else if (this.phase === "hit") {
      const k = clamp(t / STRIKE_MS, 0, 1);
      const blow = k * k * (1.6 - 0.6 * k); // faster and faster
      const over = smooth((t - STRIKE_MS - STAY_MS) / this.backMs);
      this.up = this.from * (1 - blow);
      this.hit = blow * (1 - over);
      if (over >= 1) this.phase = "rest";
    } else {
      this.up -= this.up * easing(8, dt);
      this.hit -= this.hit * easing(8, dt);
    }
  }

  // A joint's angle: resting, drawn back, or in the blow.
  mix(rest: number, up: number, hit: number): number {
    return rest + (up - rest) * this.up + (hit - rest) * this.hit;
  }
}

// ---- Feet ----

// cadence: rounds a second (every foot steps once a round). duty: how much of
// it each foot is on the ground. lift: how high it steps (m). turns: when in
// the round (0..1) each foot comes down.
export type Gait = { cadence: number; duty: number; lift: number; turns: readonly number[] };

// clear: how much higher it has to step for what's in the way (m); over: how much it does so far.
type Foot = { hx: number; hz: number; x: number; y: number; z: number; from: [number, number, number]; to: [number, number, number]; step: number; stood: number; up: number; clear: number; over: number };

// The height of a step, 0..1..0: off the ground gently, highest early on.
const arch = (k: number): number => {
  const s = Math.sin(Math.PI * k * (1.3 - 0.3 * k));
  return s * mix(0.3, 1, s);
};

export class Feet {
  // Each foot on the ground, as its owner sees it: from its middle, front -z.
  readonly spots: THREE.Vector3[];
  readonly landed: number[] = []; // which came down this frame
  phase = 0; // the round, 0..1
  go = 0; // 0 standing .. 1 walking, eased
  private feet: Foot[];
  private going = false;
  private placed = false;
  private at = { x: 0, z: 0 };
  private readonly floor: number;
  private readonly far: number;

  // homes: where each foot belongs (right, back). floor: the ground, from its
  // middle. far: how far a foot may be left behind before it has to follow.
  constructor(homes: [number, number][], floor: number, far: number) {
    this.feet = homes.map(([hx, hz]) => ({ hx, hz, x: 0, y: 0, z: 0, from: [0, 0, 0], to: [0, 0, 0], step: -1, stood: 1, up: 0, clear: 0, over: 0 }));
    this.spots = homes.map(([hx, hz]) => new THREE.Vector3(hx, floor, hz));
    this.floor = floor;
    this.far = far;
  }

  // How much a foot hangs, toes down, 0..1: most soon after it left the ground.
  hang(i: number): number {
    const { step } = this.feet[i];
    return step < 0 ? 0 : Math.sin(Math.PI * step ** 0.7);
  }

  // How much of its weight a foot is to take, 0..1: the body comes down with it.
  load(i: number): number {
    const { step } = this.feet[i];
    return step < 0 ? 1 : Math.max(smooth((step - 0.45) / 0.55), 1 - smooth(step / 0.3));
  }

  // Start over from standing (it was in the air).
  reset(): void {
    this.placed = false;
  }

  update(d: Doing, gait: Gait, turn: number): void {
    const { dt } = d;
    const speed = Math.hypot(d.vx, d.vz);
    const moved = Math.hypot(d.x - this.at.x, d.z - this.at.z);
    [this.at.x, this.at.z] = [d.x, d.z];
    this.landed.length = 0;
    if (!this.placed || (moved > 1.5 && moved > 45 * dt)) this.place(d);
    const going = speed > (this.going ? 0.2 : 0.35);
    if (going && !this.going && this.go < 0.4) this.setOff(d, gait);
    this.going = going;
    this.go += ((going ? 1 : 0) - this.go) * easing(going ? 10 : 7, dt);
    if (going) this.phase = (this.phase + gait.cadence * dt) % 1;

    const stance = gait.duty / gait.cadence; // seconds a foot stays down
    for (const [i, f] of this.feet.entries()) {
      const at = (this.phase - gait.turns[i] + 2) % 1;
      const due = going && at >= gait.duty ? (at - gait.duty) / (1 - gait.duty) : -1; // how far through its step it should be
      const [hx, hz] = this.home(d, f, 0, turn);
      if (f.step < 0) {
        f.stood += dt;
        const away = Math.hypot(hx - f.x, hz - f.z);
        if (going && ((due >= 0 && due < 0.6 && f.stood > stance * 0.4) || away > this.far || this.below(d, f, speed))) this.lift(f, gait.lift);
      }
      if (f.step >= 0) {
        const usual = going ? gait.cadence / (1 - gait.duty) : 1 / 0.32;
        // (Down when the clock says, even if it had to leave the ground early.)
        const pace = going ? clamp(((1 - f.step) * gait.cadence) / Math.max(1 - at, 1e-3), usual * 0.7, usual * 1.9) : usual;
        f.step = Math.min(1, f.step + pace * dt);
        // It comes down where it'll be under the body, halfway through standing on it.
        const ahead = (1 - f.step) / pace + (going ? stance * 0.46 : 0);
        const [tx, tz] = this.home(d, f, ahead, turn);
        const k = f.stood < 0 ? 1 : easing(16, dt);
        f.stood = 0;
        f.to[0] += (tx + d.vx * ahead - f.to[0]) * k;
        f.to[2] += (tz + d.vz * ahead - f.to[2]) * k;
        f.to[1] += (this.groundAt(d, f.to[0], f.to[2], speed) - f.to[1]) * k;
        const e = smooth(f.step);
        const climb = f.to[1] - f.from[1];
        f.x = mix(f.from[0], f.to[0], e);
        f.z = mix(f.from[2], f.to[2], e);
        // (Over whatever is in the way. It looks a little ahead, so it's up in time.)
        const soon = smooth(Math.min(1, f.step + 0.25));
        const low = f.from[1] + climb * soon;
        const floor = d.ground?.(mix(f.from[0], f.to[0], soon), low, mix(f.from[2], f.to[2], soon), 0.7, 0.1) ?? null;
        if (floor !== null) f.clear = Math.max(f.clear, floor - low);
        f.over += (f.clear - f.over) * easing(26, dt);
        f.y = f.from[1] + climb * e + (f.up + Math.abs(climb) * 0.3 + f.over) * arch(f.step);
        if (f.step >= 1) {
          f.step = -1;
          this.landed.push(i);
        }
      } else {
        // Dragged too far (it was thrown): it slides along.
        const [ox, oz] = [f.x - hx, f.z - hz];
        const off = Math.hypot(ox, oz);
        const most = this.far * 1.25;
        if (off > most) {
          f.x = hx + (ox / off) * most;
          f.z = hz + (oz / off) * most;
          f.y = this.groundAt(d, f.x, f.z, speed);
        }
      }
    }
    // Standing: back under the body, one at a time, when it has turned or drifted.
    if (!going && this.feet.every((f) => f.step < 0)) {
      let worst: Foot | null = null;
      let most = this.far * 0.3;
      for (const f of this.feet) {
        const [hx, hz] = this.home(d, f, 0, 0);
        const off = this.below(d, f, 0) ? Infinity : Math.hypot(f.x - hx, f.z - hz);
        if (off > most) [worst, most] = [f, off];
      }
      if (worst) this.lift(worst, Math.min(gait.lift, this.far * 0.25));
    }
    const [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    for (const [i, f] of this.feet.entries()) {
      const [dx, dz] = [f.x - d.x, f.z - d.z];
      this.spots[i].set(dx * cos - dz * sin, f.y - d.y, dx * sin + dz * cos);
    }
  }

  private lift(f: Foot, up: number): void {
    f.from = [f.x, f.y, f.z];
    f.to = [f.x, f.y, f.z];
    [f.step, f.stood, f.up, f.clear, f.over] = [0, -1, up, 0, 0];
  }

  // The foot that's furthest behind goes first.
  private setOff(d: Doing, gait: Gait): void {
    let best = 0;
    let least = Infinity;
    for (const [i, f] of this.feet.entries()) {
      const along = (f.x - d.x) * d.vx + (f.z - d.z) * d.vz;
      if (along < least) [best, least] = [i, along];
    }
    this.phase = (gait.turns[best] + gait.duty) % 1;
  }

  // Where a foot belongs, in the world, `ahead` seconds from now (turning like this).
  private home(d: Doing, f: Foot, ahead: number, turn: number): [number, number] {
    const yaw = d.yaw + turn * ahead;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    return [d.x + f.hx * c + f.hz * s, d.z - f.hx * s + f.hz * c];
  }

  // About how high the ground should be here: level, or on up the slope it's on.
  private guess(d: Doing, x: number, z: number, speed: number): number {
    const slope = speed > 0.5 ? clamp(d.vy / speed, -1, 1) : 0;
    return d.y + this.floor + (speed > 0.1 ? (slope * ((x - d.x) * d.vx + (z - d.z) * d.vz)) / speed : 0);
  }

  private groundAt(d: Doing, x: number, z: number, speed: number): number {
    const guess = this.guess(d, x, z, speed);
    const h = d.ground?.(x, guess, z) ?? null;
    // (Over a ledge, its foot stays up here: the ground there is further than it reaches.)
    return h !== null && h - guess < 0.6 && guess - h < this.far * 0.5 ? h : guess;
  }

  // Left behind at the bottom, when it climbed onto something?
  private below(d: Doing, f: Foot, speed: number): boolean {
    return this.guess(d, f.x, f.z, speed) - f.y > this.far * 0.55;
  }

  private place(d: Doing): void {
    this.placed = true;
    this.going = false;
    for (const f of this.feet) {
      [f.x, f.z] = this.home(d, f, 0, 0);
      f.y = this.groundAt(d, f.x, f.z, 0);
      [f.step, f.stood] = [-1, 1];
    }
  }
}

// A joint's own space, seen from the creature it's part of.
export class Space {
  readonly m = new THREE.Matrix4();
  readonly inv = new THREE.Matrix4();
  readonly q = new THREE.Quaternion();
  readonly back = new THREE.Quaternion();

  // chain: the joints down to it, outermost first.
  of(...chain: THREE.Object3D[]): this {
    this.m.identity();
    for (const o of chain) {
      o.updateMatrix();
      this.m.multiply(o.matrix);
    }
    this.inv.copy(this.m).invert();
    this.q.setFromRotationMatrix(this.m);
    this.back.copy(this.q).invert();
    return this;
  }
}

const v1 = new THREE.Vector3();
const hinge = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, "YXZ");

// Bend a leg so its foot is on `spot` (as the creature sees it). in: the joint
// it hangs from. way: the direction its knee points in (radians). forward: does
// the middle of the leg stick out in front (a knee), or behind (a hock)?
export function stand(on: Space, leg: THREE.Object3D, knee: THREE.Object3D, foot: THREE.Object3D | null, spot: THREE.Vector3, bones: { upper: number; lower: number; sole: number }, way: number, forward: boolean, pitch = 0): void {
  v1.copy(spot);
  v1.y += bones.sole;
  v1.applyMatrix4(on.inv).sub(leg.position);
  hinge.set(Math.cos(way), 0, -Math.sin(way)).applyQuaternion(on.back);
  reach(leg, knee, v1, hinge, bones.upper, bones.lower, forward);
  // The foot is flat on the ground, whatever the leg does.
  if (foot) foot.quaternion.copy(on.q).multiply(leg.quaternion).multiply(knee.quaternion).invert().multiply(q1.setFromEuler(euler.set(pitch, way, 0)));
}

// How much too high the body is for its legs to reach the ground (m); below 0:
// how much room they have left. load: how much each leg is standing, 0..1.
export function shortfall(on: Space, legs: { leg: THREE.Object3D; spot: THREE.Vector3; load: number }[], length: number, sole: number): number {
  let short = -1;
  for (const { leg, spot, load } of legs) {
    if (load <= 0) continue;
    v1.copy(leg.position).applyMatrix4(on.m);
    const flat = Math.hypot(spot.x - v1.x, spot.z - v1.z);
    const needs = v1.y - (spot.y + sole + Math.sqrt(Math.max(0.01, (length * 0.975) ** 2 - flat * flat)));
    short = Math.max(short, needs - (1 - load) * length * 0.5);
  }
  return short;
}

// Arms by numbers: raised forward (x), across (y) and out to the side (z), the
// elbow (e), for the right (r) and left (l) one; the chest tipped back (cx),
// turned left (cy) and tipped left (cz); the body lower (sink) and further
// forward (go), in its own size.
export type Channel = "rx" | "ry" | "rz" | "re" | "rw" | "lx" | "ly" | "lz" | "le" | "cx" | "cy" | "cz" | "sink" | "go";
export type Stance = Partial<Record<Channel, number>>;
export type Attacks = Record<string, { up: Stance; hit: Stance }>;

// How it holds itself now: as it rests, or what the attack makes of it.
export class Posture {
  private readonly act: Act;
  private readonly attacks: Attacks;
  private readonly rest: Stance;
  private readonly now: Stance = {};
  private k = 1;

  constructor(act: Act, attacks: Attacks, rest: Stance) {
    this.act = act;
    this.attacks = attacks;
    this.rest = rest;
  }

  step(dt: number): void {
    this.k = easing(38, dt);
  }

  // sway: what else moves it (steps, breathing), which attacks override.
  get(ch: Channel, sway = 0): number {
    const r = (this.rest[ch] ?? 0) + sway;
    const a = this.attacks[this.act.kind];
    const want = a ? this.act.mix(r, a.up[ch] ?? r, a.hit[ch] ?? r) : r;
    // (Eased a little, so one attack can turn into another.)
    const was = this.now[ch] ?? want;
    return (this.now[ch] = was + (want - was) * this.k);
  }
}

// ---- What follows along ----

// A tail or a neck: joints one after another, each following the one before it
// a moment later.
export class Tail {
  private readonly bends: { o: THREE.Object3D; x: number; y: number }[];
  private readonly rate: number;

  constructor(joints: THREE.Object3D[], rate = 9) {
    this.bends = joints.map((o) => ({ o, x: 0, y: 0 }));
    this.rate = rate;
  }

  // x, y: how far each joint bends (up or down, and left). wave: a wave this
  // big running down it, at `beat` (radians).
  update(dt: number, x: number, y: number, wave = 0, beat = 0): void {
    for (const [i, b] of this.bends.entries()) {
      const k = easing(this.rate / (1 + i * 0.7), dt);
      b.x += (x - b.x) * k;
      b.y += (y + wave * Math.sin(beat - i * 0.9) - b.y) * k;
      b.o.rotation.x = b.x;
      b.o.rotation.y = b.y;
    }
  }
}

// A robe with nobody's legs in it: rings of points, each trailing further
// behind than the one above. Its cloth hangs from them (beast.ts), the way a
// skirt does (skirt.ts).
export type VeilShape = {
  y: number; // the top, from the middle of the body
  long: number;
  top: number; // how wide it is there, and at the hem
  bottom: number;
  rows: number; // rings below the top (that one stays where it is)
  around: number;
};

export class Veil {
  readonly points: number;
  private readonly o: VeilShape;
  private readonly rings: { x: number; z: number }[];
  private t = 0;

  constructor(o: VeilShape) {
    this.o = o;
    this.points = o.rows * o.around;
    this.rings = Array.from({ length: o.rows + 1 }, () => ({ x: 0, z: 0 }));
  }

  // right, forward: how fast it's moving (m/s); turn: radians/s; t: seconds.
  update(dt: number, right: number, forward: number, turn: number, t: number): void {
    this.t = t;
    for (const [row, ring] of this.rings.entries()) {
      const down = row / this.o.rows;
      const hang = this.o.long * down ** 1.7;
      const k = easing(mix(20, 3, down), dt);
      ring.x += (clamp(-right * 0.075 + turn * 0.05, -0.55, 0.55) * hang + Math.sin(t * 1.3 - down * 2.4) * 0.05 * hang - ring.x) * k;
      ring.z += (clamp(forward * 0.075, -0.35, 0.6) * hang + Math.sin(t * 1.7 - down * 3) * 0.04 * hang - ring.z) * k;
    }
  }

  // How each point moves the cloth around it, as matrices. body: where the
  // body is in the world.
  write(body: THREE.Matrix4, to: Float32Array, from: number): void {
    const { rings, t } = this;
    const { y: top, long, top: wide, bottom, rows, around } = this.o;
    const b = body.elements;
    for (let row = 1, o = from; row <= rows; row++) {
      const down = row / rows;
      const [above, ring, below] = [rings[row - 1], rings[row], rings[Math.min(rows, row + 1)]];
      const high = (long / rows) * (row < rows ? 2 : 1);
      // The cloth leans the way the rings do: a turn from straight down to there.
      const [lx, lz] = [(below.x - above.x) / high, (below.z - above.z) / high];
      const c = 1 / Math.hypot(lx, 1, lz);
      const [ax, az] = [-lz * c, lx * c];
      const k = 1 / (1 + c);
      const [r00, r01, r02] = [c + ax * ax * k, -az, ax * az * k];
      const [r10, r11, r12] = [az, c, -ax];
      const [r20, r21, r22] = [ax * az * k, ax, c + az * az * k];
      const y = top - long * down;
      const r = mix(wide, bottom, down);
      for (let i = 0; i < around; i++, o += 16) {
        const a = (i / around) * Math.PI * 2;
        const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
        const flap = 1 + down * down * 0.09 * Math.sin(t * 2.6 + a * 3 - down * 4);
        const px = x * flap + ring.x - (r00 * x + r01 * y + r02 * z);
        const py = y - (r10 * x + r11 * y + r12 * z);
        const pz = z * flap + ring.z - (r20 * x + r21 * y + r22 * z);
        for (let e = 0; e < 3; e++) {
          const [p, q, s] = [b[e], b[4 + e], b[8 + e]];
          to[o + e] = p * r00 + q * r10 + s * r20;
          to[o + 4 + e] = p * r01 + q * r11 + s * r21;
          to[o + 8 + e] = p * r02 + q * r12 + s * r22;
          to[o + 12 + e] = p * px + q * py + s * pz + b[12 + e];
        }
        to[o + 3] = to[o + 7] = to[o + 11] = 0;
        to[o + 15] = 1;
      }
    }
  }
}

// ---- A creature ----

export abstract class Creature {
  readonly act: Act;
  protected readonly j: Joints;
  protected t = Math.random() * 100; // its own time (s), so a pack doesn't move in step
  // How it's moving, as it sees it, eased: m/s, radians/s, m/s².
  protected speed = 0;
  protected fwd = 0;
  protected right = 0;
  protected climb = 0;
  protected turn = 0;
  protected pushF = 0;
  protected pushR = 0;
  protected readonly jolt = new Spring(190, 16); // flinching
  private slow = { x: 0, z: 0 };
  private yaw: number | null = null;
  private fallen = 0;

  constructor(joints: Joints, backMs?: number) {
    this.j = joints;
    this.act = new Act(backMs);
  }

  flinch(): void {
    this.jolt.v += 5;
  }

  // Drawing back for an attack (each kind has its own); it lands in about `ms`.
  draw(kind: string, ms: number, now: number): void {
    this.act.draw(kind, ms, now);
  }

  // Now it lands. (false: it was thrown off, and only stands up again.)
  land(now: number): boolean {
    return this.act.land(now);
  }

  update(d: Doing): void {
    const { dt } = d;
    this.act.step(d.now);
    if (dt <= 0) return;
    this.t += dt;
    const [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    const k = easing(14, dt);
    this.fwd += (-(d.vx * sin + d.vz * cos) - this.fwd) * k;
    this.right += (d.vx * cos - d.vz * sin - this.right) * k;
    this.climb += (d.vy - this.climb) * k;
    this.speed += (Math.hypot(d.vx, d.vz) - this.speed) * k;
    this.turn += (clamp(wrap(d.yaw - (this.yaw ?? d.yaw)) / dt, -9, 9) - this.turn) * easing(9, dt);
    this.yaw = d.yaw;
    // How hard it's speeding up: how far ahead it is of a moment ago.
    this.slow.x += (d.vx - this.slow.x) * easing(6, dt);
    this.slow.z += (d.vz - this.slow.z) * easing(6, dt);
    const [ax, az] = [(d.vx - this.slow.x) * 6, (d.vz - this.slow.z) * 6];
    this.pushF += (-(ax * sin + az * cos) - this.pushF) * k;
    this.pushR += (ax * cos - az * sin - this.pushR) * k;
    this.jolt.step(0, dt);
    this.move(d);
  }

  protected abstract move(d: Doing): void;

  // Seconds since fall() was last called.
  protected passed(ms: number): number {
    const dt = clamp((ms - this.fallen) / 1000, 0, 0.1);
    this.fallen = ms;
    return dt;
  }

  // Knocked out, `ms` ago: over onto its side, faster and faster, with a small
  // bounce. floor: the ground, from its middle.
  fall(ms: number, floor: number, thick: number): void {
    const b = this.j.body;
    const k = clamp(ms / 420, 0, 1);
    const over = k * k * (Math.PI / 2) - (k >= 1 ? 0.07 * Math.sin(clamp((ms - 420) / 200, 0, 1) * Math.PI) : 0);
    b.rotation.z = over;
    b.position.y = (floor + thick) * Math.sin(over);
  }
}
