// The third-person camera: where it sits behind your shoulder.
//
// Game-dev notes:
// - The mouse turns the view directly, with no smoothing: a view that turns
//   after your hand has moved feels like stirring soup. Only where the camera
//   *is* trails behind you a little, so you see your body speed up and stop.
// - It never goes through a wall. A ball (a bit bigger than what the camera
//   needs around it) is swept from your head to beside your shoulder and then
//   back, and the camera stays where the ball stops.
// - With a wall beside you it moves in behind you instead of coming closer, or
//   looks over your other shoulder for a while if that's where the room is.
// - It also looks a moment ahead: where will it be if you go on moving and
//   turning like this? If a wall is in the way there, it starts coming closer
//   now, just fast enough to be in time, instead of jumping when it gets there.
// - A pillar may come between you and the camera for a moment, and thin things
//   (a post, a railing) don't count at all: a camera that jumps in and out for
//   them is worse than what it hides.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { controls } from "./controls.ts";

const BALL = 0.2; // the camera's elbow room (m)
const THIN = 0.18; // a post or a rail: half its width (m)
const NARROW = 0.55; // a pillar
const PASS_S = 0.4; // how long a pillar may hide you
const KEEP = 0.85; // it moves in behind you to keep this much of the distance
const AHEAD = [0.1, 0.22]; // how far it looks ahead (s)
const TIGHT = 0.5; // less than this much of the distance: try the other shoulder
const BACK_S = 0.35; // your own side has had room again for this long: back to it

export type Follow = {
  world: RAPIER.World;
  eye: THREE.Vector3; // your eyes, in the world
  yaw: number; // where you look
  pitch: number;
  airborne: boolean;
  fighting: boolean; // aiming at things: further out of the crosshair's way
  broom: number; // 0..1: on a broom it sits further back
  big: number; // 0: a person, 1: a giant, more: a dragon. Further back again
};

const smooth = (k: number) => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const easing = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class ShoulderCam {
  readonly position = new THREE.Vector3();
  private placed = false;
  private readonly lag = new THREE.Vector3(); // how far behind your eyes the point it follows is
  private readonly before = new THREE.Vector3(); // your eyes, last frame
  private yawBefore = 0;
  private readonly speed = new THREE.Vector3(); // m/s, and radians/s
  private turn = 0;
  private lagY = 0.06;
  private side: number = controls.shoulder; // which shoulder: 1 right .. -1 left, eased
  private shoulderSet: number = controls.shoulder;
  private other = false; // over your other shoulder for now: there's a wall on this side
  private roomy = 0; // seconds since there wasn't
  private aside = 1; // how much of the way out to the side it is (-1: over the other shoulder)
  private back = 0; // how far back you'd like it
  private reach = 0; // and how far back it is
  private hidden = 0; // seconds a pillar has been in the way
  // This frame's: how far out and up beside your head, and which way is back.
  private out = 0;
  private up = 0;

  // Moved somewhere else at once, or just switched to: start right behind you.
  reset(): void {
    this.placed = false;
    this.reach = this.back = 0;
  }

  // Where the camera goes this frame.
  update(dt: number, f: Follow): THREE.Vector3 {
    this.follow(dt, f);
    const { world, eye, yaw, pitch } = f;
    this.side += (controls.shoulder - this.side) * easing(9, dt);
    this.out = (f.fighting ? 0.6 : 0.38) * Math.sqrt(controls.distance / 3.4) * (1 + 0.4 * f.big) * this.side;
    this.up = (f.fighting ? 0.3 : 0.48) + 0.3 * f.broom;
    // Looking up from below, or straight down: closer, so your body doesn't
    // block the view and the camera stays off the floor.
    const tilt = pitch > 0 ? 1 - 0.45 * smooth(pitch / 1.3) : 1 - 0.18 * smooth((-pitch - 0.7) / 0.8);
    const back = (controls.distance + 1.4 * f.broom + 2 * f.big) * tilt;
    this.back += (back - this.back) * (this.back ? easing(12, dt) : 1);

    // Which shoulder there's room over.
    if (controls.shoulder !== this.shoulderSet) this.other = false;
    this.shoulderSet = controls.shoulder;
    let most = this.fit(world, eye, yaw, pitch, 1);
    const mine = this.room(world, start, dir, this.back, NARROW);
    if (this.other) {
      this.roomy = mine > this.back * 0.8 ? this.roomy + dt : 0;
      if (this.roomy > BACK_S) this.other = false;
      else most = this.fit(world, eye, yaw, pitch, -1);
    } else if (mine < this.back * TIGHT) {
      const k = this.fit(world, eye, yaw, pitch, -1);
      if (this.room(world, start, dir, this.back, NARROW) > mine * 1.5 + 0.3) [this.other, this.roomy, most] = [true, 0, k];
    }
    const way = this.other ? -1 : 1;

    // A moment ahead.
    let aside = most;
    let near = this.back;
    let closing = 0; // m/s
    const pace = this.speed.length();
    const free = pace > 0.5 ? this.room(world, eye, along.copy(this.speed).divideScalar(pace), pace * AHEAD[AHEAD.length - 1], THIN) : 0;
    for (const t of AHEAD) {
      const then = pace > 0.5 ? spot.copy(eye).addScaledVector(this.speed, Math.min(t, free / pace)) : spot.copy(eye);
      aside = Math.min(aside, this.fit(world, then, yaw + this.turn * t, pitch, way));
      const room = this.room(world, start, dir, this.back, NARROW);
      near = Math.min(near, room);
      closing = Math.max(closing, (this.reach - room) / t);
    }

    // Now. (Changing shoulders takes a moment; a wall on this side doesn't wait.)
    const inward = this.aside * way > aside;
    this.aside += (aside * way - this.aside) * easing(this.aside * way < -0.05 ? 7 : inward ? 14 : 4, dt);
    if (this.aside * way > most) this.aside = most * way;
    dir.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    this.shoulder(world, eye, yaw, this.aside);
    const solid = this.room(world, start, dir, this.back, NARROW); // up to a wall or the floor
    const clear = Math.min(solid, this.room(world, start, dir, this.back, THIN)); // ...or a pillar
    this.hidden = clear < solid - 0.05 ? this.hidden + dt : 0;
    const hard = this.hidden > PASS_S ? clear : solid;
    if (!this.reach) this.reach = Math.min(hard, 0.4);
    if (closing > 0) this.reach -= closing * dt;
    else this.reach += (Math.min(near, hard) - this.reach) * easing(5, dt);
    this.reach = Math.min(this.reach, hard);
    this.position.copy(start).addScaledVector(dir, this.reach);
    // Not inside the pillar itself, though.
    if (this.reach > clear && world.intersectionWithShape(this.position, NO_TURN, inside, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, undefined, (c) => girth(c) >= THIN)) {
      this.reach = clear;
      this.position.copy(start).addScaledVector(dir, clear);
    }
    return this.position;
  }

  // The point the camera follows: your eyes, a moment behind. Longer up and
  // down while you're in the air, so a jump is something you see your body do;
  // shorter sideways, so you don't step in front of your own crosshair.
  private follow(dt: number, f: Follow): void {
    const { eye, yaw } = f;
    if (!this.placed || eye.distanceTo(this.before) > 1 + 45 * dt) {
      this.placed = true;
      this.lag.set(0, 0, 0);
      this.speed.set(0, 0, 0);
      this.turn = 0;
      this.before.copy(eye);
      this.yawBefore = yaw;
      return;
    }
    if (dt <= 0) return;
    this.lagY += ((f.airborne ? 0.12 : 0.06) - this.lagY) * easing(8, dt);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const [vx, vy, vz] = [(eye.x - this.before.x) / dt, (eye.y - this.before.y) / dt, (eye.z - this.before.z) / dt];
    const turn = clamp(wrap(yaw - this.yawBefore) / dt, -9, 9);
    this.before.copy(eye);
    this.yawBefore = yaw;
    this.speed.lerp(along.set(vx, vy, vz), easing(20, dt));
    this.turn += (turn - this.turn) * easing(20, dt);
    // (Worked out as if you moved steadily all frame: then it's equally far
    // behind however long the frame took, and an uneven frame rate doesn't
    // make you jitter in front of the camera.)
    const trail = (behind: number, v: number, s: number) => (behind + v * s) * Math.exp(-dt / s) - v * s;
    const right = clamp(trail(this.lag.x * cos - this.lag.z * sin, vx * cos - vz * sin, 0.028), -0.35, 0.35);
    const ahead = clamp(trail(-(this.lag.x * sin + this.lag.z * cos), -(vx * sin + vz * cos), 0.055), -0.9, 0.9);
    this.lag.set(right * cos - ahead * sin, clamp(trail(this.lag.y, vy, this.lagY), -0.6, 0.6), -right * sin - ahead * cos);
  }

  // How far out to the side it can be (0..1) without having to come closer:
  // over your own shoulder (way 1) or the other one (-1). Leaves `start` there
  // and `dir` pointing back.
  private fit(world: RAPIER.World, eye: THREE.Vector3, yaw: number, pitch: number, way: number): number {
    dir.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const behind = (k: number) => {
      this.shoulder(world, eye, yaw, k * way);
      return this.room(world, start, dir, this.back, THIN);
    };
    const all = behind(1);
    if (all > this.back * 0.98) return 1;
    const half = behind(0.5);
    const none = behind(0);
    const enough = Math.max(all, half, none) * KEEP;
    let [bad, good] = all >= enough ? [1, 1] : half >= enough ? [1, 0.5] : [0.5, 0];
    for (let i = 0; i < 4 && good < bad; i++) {
      const k = (good + bad) / 2;
      if (behind(k) >= enough) good = k;
      else bad = k;
    }
    this.shoulder(world, eye, yaw, good * way);
    return good;
  }

  // `start`: beside your head, k (-1..1) of the way out, as far as there's room.
  private shoulder(world: RAPIER.World, eye: THREE.Vector3, yaw: number, k: number): void {
    start.copy(eye).add(this.lag);
    start.x += Math.cos(yaw) * this.out * k;
    start.y += this.up * Math.min(1, Math.abs(k) * 2);
    start.z -= Math.sin(yaw) * this.out * k;
    along.copy(start).sub(eye);
    const len = along.length();
    if (len > 1e-3) start.copy(eye).addScaledVector(along.divideScalar(len), this.room(world, eye, along, len, THIN));
  }

  // How far the camera's ball can go from `from` along `along` (m), up to
  // `far`, past anything slimmer than `slim`.
  private room(world: RAPIER.World, from: THREE.Vector3, along: THREE.Vector3, far: number, slim: number): number {
    const hit = world.castShape(from, NO_TURN, along, ball, 0, far, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, undefined, (c) => girth(c) >= slim);
    return hit ? clamp(hit.time_of_impact - 0.01, 0, far) : far;
  }
}

const NO_TURN = { x: 0, y: 0, z: 0, w: 1 };
const ball = new RAPIER.Ball(BALL);
const inside = new RAPIER.Ball(0.14);
const start = new THREE.Vector3();
const spot = new THREE.Vector3();
const along = new THREE.Vector3();
const dir = new THREE.Vector3();

// Half the thickness of something long and thin (the middle one of its three
// sizes): small for a post or a rail, big for a wall or a floor.
function girth(c: RAPIER.Collider): number {
  const h = c.halfExtents();
  return h ? Math.max(Math.min(h.x, h.y), Math.min(Math.max(h.x, h.y), h.z)) : Infinity;
}
