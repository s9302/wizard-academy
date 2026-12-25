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
//   turning like this? If a wall is in the way there, it sets off now, to the
//   side or closer, just fast enough to be in time, instead of jumping when it
//   gets there.
// - A pillar may come between you and the camera for a moment, and thin things
//   (a post, a railing) don't count at all: a camera that jumps in and out for
//   them is worse than what it hides.
// - The same goes for a wall's corner: there can be room for the camera all the
//   way back, but with the corner between the two of you. When that lasts, it
//   steps further out to look round it, as you would, and comes closer only if
//   that isn't enough.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { controls } from "./controls.ts";
import { clamp, easing, glide, smooth, wrap } from "./motion/ease.ts";

const BALL = 0.2; // the camera's elbow room (m)
const THIN = 0.18; // a post or a rail: half its width (m)
const NARROW = 0.55; // a pillar
const PASS_S = 0.4; // how long a pillar may hide you
const KEEP = 0.85; // it moves in behind you to keep this much of the distance
const AHEAD = [0.05, 0.12, 0.25]; // how far it looks ahead (s)
const SOON = 0.12; // ...and to choose a shoulder. (Any longer, and it often moves for a wall that never comes.)
const TIGHT = 0.5; // less than this much of the distance: try the other shoulder
const BACK_S = 0.8; // your own side has had room again for this long: back to it
const HEAD = 0.18; // to see your head, this much around the line to it has to be free (m)
const STEP_S = 0.15; // a corner has hidden you for this long: a step out to look round it
const WIDER = [1, 1.25, 1.5, 1.75, 2]; // ...of one of these (times how far out it is)
const CLOSE = 1.5; // it doesn't come closer than this to see you: then you'd see yourself even less (m)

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

export class ShoulderCam {
  readonly position = new THREE.Vector3();
  private placed = false;
  private readonly lag = new THREE.Vector3(); // how far behind your eyes the point it follows is
  private readonly before = new THREE.Vector3(); // your eyes, last frame
  private yawBefore = 0;
  private readonly speed = new THREE.Vector3(); // m/s, and radians/s
  private turn = 0;
  private lagY = 0.06;
  // (A name with a V: how fast that changes.)
  private side: number = controls.shoulder; // which shoulder: 1 right .. -1 left
  private sideV = 0;
  private shoulderSet: number = controls.shoulder;
  private other = false; // over your other shoulder for now: there's a wall on this side
  private roomy = 0; // seconds since there wasn't
  private aside = 1; // how much of the way out to the side it is (-1: over the other shoulder)
  private asideV = 0;
  private back = 0; // how far back you'd like it
  private reach = 0; // and how far back it is
  private reachV = 0;
  private hidden = 0; // seconds a pillar has been in the way
  private lost = 0; // seconds a wall's corner has
  private wide = 1; // how much further out it is to look round one
  // This frame's: how far out and up beside your head, and which way is back.
  private out = 0;
  private up = 0;

  // Moved somewhere else at once, or just switched to: start right behind you.
  reset(): void {
    this.placed = false;
    this.reach = this.back = this.lost = 0;
    this.reachV = this.asideV = 0;
    this.wide = 1;
  }

  // Where the camera goes this frame.
  update(dt: number, f: Follow): THREE.Vector3 {
    this.follow(dt, f);
    const { world, eye, yaw, pitch } = f;
    [this.side, this.sideV] = glide(this.side, this.sideV, controls.shoulder, 14, dt);
    this.out = (f.fighting ? 0.6 : 0.38) * Math.sqrt(controls.distance / 3.4) * (1 + 0.4 * f.big) * this.side;
    this.up = (f.fighting ? 0.3 : 0.48) + 0.3 * f.broom;
    // Looking up from below, or straight down: closer, so your body doesn't
    // block the view and the camera stays off the floor.
    const tilt = pitch > 0 ? 1 - 0.45 * smooth(pitch / 1.3) : 1 - 0.18 * smooth((-pitch - 0.7) / 0.8);
    const back = (controls.distance + 1.4 * f.broom + 2 * f.big) * tilt;
    this.back += (back - this.back) * (this.back ? easing(12, dt) : 1);

    // Where you'll be in a moment, if you go on like this.
    const pace = this.speed.length();
    const free = pace > 0.5 ? this.room(world, eye, along.copy(this.speed).divideScalar(pace), pace * AHEAD[AHEAD.length - 1], THIN) : 0;
    const later = (t: number) => (pace > 0.5 ? spot.copy(eye).addScaledVector(this.speed, Math.min(t, free / pace)) : spot.copy(eye));

    // Over your own shoulder, unless there's no room on that side (or won't be
    // in a moment) and there is on the other.
    if (controls.shoulder !== this.shoulderSet) this.other = false;
    this.shoulderSet = controls.shoulder;
    const now = (way: number) => this.over(world, eye, yaw, pitch, way);
    const soon = (way: number) => this.over(world, later(SOON), yaw + this.turn * SOON, pitch, way);
    const change = (over: (way: number) => number, from: number) => {
      const here = over(from);
      return here < this.back * TIGHT && over(-from) > here * 1.5 + 0.3;
    };
    if (this.other) {
      this.roomy = now(1) > this.back * 0.8 ? this.roomy + dt : 0;
      this.other = this.roomy < BACK_S && !change(now, -1);
    } else {
      this.roomy = 0;
      this.other = change(now, 1) || (change(soon, 1) && now(-1) > this.back * 0.8);
    }
    const way = this.other ? -1 : 1;
    const most = this.fit(world, eye, yaw, pitch, way);

    // A moment ahead.
    let aside = most;
    let near = this.back;
    let closing = 0; // m/s
    let slide = 0; // and to the side
    for (const t of AHEAD) {
      const k = this.fit(world, later(t), yaw + this.turn * t, pitch, way);
      const room = this.room(world, start, dir, this.back, NARROW);
      aside = Math.min(aside, k);
      near = Math.min(near, room);
      closing = Math.max(closing, (this.reach - room) / t);
      slide = Math.max(slide, (this.aside * way - k) / t, Math.abs(this.sidestep(world, spot, yaw + this.turn * t, k * way) - this.aside) / t);
    }

    // To the side: gently, or as fast as it has to. (And if there turns out to
    // be a wall right behind it after all: there at once. A step to the side
    // is much less of a jolt than one closer.)
    const was = this.aside;
    const goal = aside * way;
    const left = goal - was;
    [this.aside, this.asideV] = glide(was, this.asideV, goal, 10, dt);
    if (dt > 0 && Math.abs(this.aside - was) < Math.min(slide * dt, Math.abs(left))) {
      this.asideV = Math.sign(left) * Math.min(slide, Math.abs(left) / dt);
      this.aside = was + this.asideV * dt;
    }
    if (this.aside * way > most) [this.aside, this.asideV] = [most * way, 0];
    dir.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    this.aside = this.sidestep(world, eye, yaw, most * way);
    // Further out, round a corner that has been in the way for a while.
    const wide = this.lost > STEP_S || this.wide > 1.01 ? this.around(world, eye, yaw) : 1;
    this.wide += (wide - this.wide) * easing(4, dt);

    // And back.
    this.shoulder(world, eye, yaw, this.aside * this.wide);
    const solid = this.room(world, start, dir, this.back, NARROW); // up to a wall or the floor
    const clear = Math.min(solid, this.room(world, start, dir, this.back, THIN)); // ...or a pillar
    this.hidden = clear < solid - 0.05 ? this.hidden + dt : 0;
    const hard = this.hidden > PASS_S ? clear : solid;
    const seen = this.sight(world, eye, solid); // where a corner doesn't hide you
    this.lost = seen < solid - 0.05 ? this.lost + dt : 0;
    if (this.lost > PASS_S) near = Math.min(near, Math.max(seen, CLOSE * (1 + f.big)));
    if (!this.reach) this.reach = Math.min(hard, 0.4);
    if (closing > 0) [this.reach, this.reachV] = [this.reach - closing * dt, 0];
    else [this.reach, this.reachV] = glide(this.reach, this.reachV, Math.min(near, hard), 9, dt);
    if (this.reach > hard) [this.reach, this.reachV] = [hard, 0];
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
    let part = 1; // (of the way out: there may be something right beside your head)
    const behind = (k: number) => {
      part = this.shoulder(world, eye, yaw, k * way);
      return this.room(world, start, dir, this.back, THIN);
    };
    const all = behind(1);
    if (all > this.back * 0.98) return part;
    const half = behind(0.5);
    const none = behind(0);
    const enough = Math.max(all, half, none) * KEEP;
    let [bad, good] = all >= enough ? [1, 1] : half >= enough ? [1, 0.5] : [0.5, 0];
    for (let i = 0; i < 4 && good < bad; i++) {
      const k = (good + bad) / 2;
      if (behind(k) >= enough) good = k;
      else bad = k;
    }
    return good * this.shoulder(world, eye, yaw, good * way);
  }

  // How far back it can be over that shoulder.
  private over(world: RAPIER.World, eye: THREE.Vector3, yaw: number, pitch: number, way: number): number {
    this.fit(world, eye, yaw, pitch, way);
    return this.room(world, start, dir, this.back, NARROW);
  }

  // How far out to the side it has to be to stay as far back as it is: where
  // it is now if there's room behind that, or else the first such place on the
  // way to `goal`.
  private sidestep(world: RAPIER.World, eye: THREE.Vector3, yaw: number, goal: number): number {
    const room = (k: number) => {
      this.shoulder(world, eye, yaw, k * this.wide);
      return this.room(world, start, dir, this.back, NARROW);
    };
    const here = room(this.aside);
    if (here > this.reach - 0.05) return this.aside;
    const enough = Math.min(this.reach, room(goal)) - 0.05;
    if (enough < here + 0.3) return this.aside;
    let [bad, good] = [this.aside, goal];
    for (let i = 0; i < 5; i++) {
      const k = (bad + good) / 2;
      if (room(k) >= enough) good = k;
      else bad = k;
    }
    return good;
  }

  // `start`: beside your head, k (-1..1) of the way out, as far as there's
  // room. How much of the way that was.
  private shoulder(world: RAPIER.World, eye: THREE.Vector3, yaw: number, k: number): number {
    start.copy(eye).add(this.lag);
    start.x += Math.cos(yaw) * this.out * k;
    start.y += this.up * Math.min(1, Math.abs(k) * 2);
    start.z -= Math.sin(yaw) * this.out * k;
    along.copy(start).sub(eye);
    const len = along.length();
    if (len < 1e-3) return 1;
    const got = this.room(world, eye, along.divideScalar(len), len, THIN);
    start.copy(eye).addScaledVector(along, got);
    return got / len;
  }

  // How much further out it would have to be to look round a wall's corner.
  private around(world: RAPIER.World, eye: THREE.Vector3, yaw: number): number {
    const far = WIDER.map((k) => {
      this.shoulder(world, eye, yaw, this.aside * k);
      return this.sight(world, eye, this.room(world, start, dir, this.back, NARROW));
    });
    const enough = Math.max(...far) * KEEP;
    return WIDER[far.findIndex((d) => d >= enough)];
  }

  // How far back from `start`, up to `far`, it still sees your head.
  private sight(world: RAPIER.World, eye: THREE.Vector3, far: number): number {
    const sees = (d: number) => {
      along.copy(start).addScaledVector(dir, d).sub(eye);
      const len = along.length();
      return len < 0.01 || this.room(world, eye, along.divideScalar(len), len, NARROW, head) > len - 0.02;
    };
    if (sees(far)) return far;
    let [good, bad] = [0, far];
    for (let i = 0; i < 6; i++) {
      const d = (good + bad) / 2;
      if (sees(d)) good = d;
      else bad = d;
    }
    return good;
  }

  // How far the camera's ball can go from `from` along `along` (m), up to
  // `far`, past anything slimmer than `slim`.
  private room(world: RAPIER.World, from: THREE.Vector3, along: THREE.Vector3, far: number, slim: number, size = ball): number {
    const hit = world.castShape(from, NO_TURN, along, size, 0, far, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, undefined, (c) => girth(c) >= slim);
    return hit ? clamp(hit.time_of_impact - 0.01, 0, far) : far;
  }
}

const NO_TURN = { x: 0, y: 0, z: 0, w: 1 };
const ball = new RAPIER.Ball(BALL);
const head = new RAPIER.Ball(HEAD);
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
