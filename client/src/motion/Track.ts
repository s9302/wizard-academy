// The path someone took, from network updates that arrive a few times a
// second, played back smoothly.
//
// Game-dev note: joining the updates with straight lines ("linear
// interpolation") makes everyone change speed and direction with a jerk at
// every update. Here a curve runs through them instead: at each update it has
// the speed they were really moving at there (a "cubic Hermite spline"). A
// plain curve like that swings past the end when someone stops dead, or dips
// through the floor when they land, so the speeds are limited to what can't
// overshoot (a "monotone" spline).
//
// Late updates (a hiccup in the network): they carry on the way they were
// going for a moment, slowing down, and are eased back onto the path once the
// update arrives.

import type { Vec3 } from "../../../shared/src/protocol.ts";

type Snap<T> = { time: number; v: [number, number, number, number]; data: T; cut: boolean }; // v: x, y, z, yaw

// Where someone is at one moment, and how fast they're moving (m/s, radians/s).
export type Pose = { x: number; y: number; z: number; yaw: number; vx: number; vy: number; vz: number; turn: number };

const KEEP_MS = 1000;
const CARRY_MS = 70; // how quickly someone whose updates are late slows down
const CARRY_MAX_MS = 200;
const EASE_MS = 80; // back onto the path afterwards
const CUT_SPEED = 45; // m/s: faster than this over CUT_DISTANCE isn't moving, it's a teleport
const CUT_DISTANCE = 1.5;

const AXES = [0, 1, 2, 3] as const;

export class Track<T> {
  private snaps: Snap<T>[] = [];
  private lastTime = -Infinity; // when pose() was last asked for, and its answer
  private readonly shown: [number, number, number, number] = [0, 0, 0, 0];
  private readonly off: [number, number, number, number] = [0, 0, 0, 0]; // still being eased away
  private readonly at: [number, number, number, number] = [0, 0, 0, 0];
  private readonly speed: [number, number, number, number] = [0, 0, 0, 0];
  private readonly out: Pose = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, turn: 0 };

  get empty(): boolean {
    return this.snaps.length === 0;
  }

  // Where they were last reported to be.
  get latest(): Vec3 | null {
    const s = this.snaps.at(-1);
    return s ? [s.v[0], s.v[1], s.v[2]] : null;
  }

  push(time: number, p: Vec3, yaw: number, data: T): void {
    const last = this.snaps.at(-1);
    if (last && time <= last.time) {
      // Two for the same moment (a teleport right after a move): the later one counts.
      if (time < last.time - 500) this.snaps.length = 0;
      else time = last.time + 1;
    }
    const prev = this.snaps.at(-1);
    // Turn the short way around (350 degrees to 10 goes through 0).
    if (prev) yaw = prev.v[3] + Math.atan2(Math.sin(yaw - prev.v[3]), Math.cos(yaw - prev.v[3]));
    const far = prev ? Math.hypot(p[0] - prev.v[0], p[1] - prev.v[1], p[2] - prev.v[2]) : 0;
    const cut = !prev || (far > CUT_DISTANCE && far > (CUT_SPEED * (time - prev.time)) / 1000);
    // Already past the last update? Note where they're drawn, to ease from there.
    const late = !!prev && this.lastTime > prev.time && !cut;
    this.snaps.push({ time, v: [p[0], p[1], p[2], yaw], data, cut });
    while (this.snaps.length > 3 && this.snaps[1].time < time - KEEP_MS) this.snaps.shift();
    if (late) {
      this.solve(this.lastTime);
      for (const i of AXES) this.off[i] = this.shown[i] - this.at[i];
    } else if (cut) this.off.fill(0);
  }

  // Where they were at `time` (the same clock as push). null: never heard of.
  pose(time: number): Pose | null {
    if (!this.snaps.length) return null;
    const dt = Math.max(0, time - this.lastTime);
    this.solve(time);
    const fade = Number.isFinite(dt) ? Math.exp(-dt / EASE_MS) : 0;
    for (const i of AXES) {
      this.off[i] *= fade;
      this.shown[i] = this.at[i] + this.off[i];
    }
    this.lastTime = time;
    const o = this.out;
    [o.x, o.y, o.z, o.yaw] = this.shown;
    [o.vx, o.vy, o.vz, o.turn] = this.speed;
    return o;
  }

  // What was said about them around then (crouching, on a broom...).
  dataAt(time: number): T | null {
    const i = this.indexAt(time);
    if (i < 0) return this.snaps[0]?.data ?? null;
    const a = this.snaps[i];
    const b = this.snaps[i + 1];
    return b && time - a.time > (b.time - a.time) / 2 ? b.data : a.data;
  }

  // The last update at or before `time`, or -1.
  private indexAt(time: number): number {
    for (let i = this.snaps.length - 1; i >= 0; i--) if (this.snaps[i].time <= time) return i;
    return -1;
  }

  // Fill in `at` and `speed` for a moment.
  private solve(time: number): void {
    const s = this.snaps;
    const i = this.indexAt(time);
    if (i < 0) {
      for (const k of AXES) [this.at[k], this.speed[k]] = [s[0].v[k], 0];
      return;
    }
    const a = s[i];
    const b = s[i + 1];
    if (!b) {
      // Nothing newer yet: carry on, slowing down.
      const ms = Math.min(CARRY_MAX_MS, time - a.time);
      const left = Math.exp(-ms / CARRY_MS);
      for (const k of AXES) {
        const v = this.tangent(i, k); // per ms
        this.at[k] = a.v[k] + v * CARRY_MS * (1 - left);
        this.speed[k] = v * left * 1000;
      }
      return;
    }
    if (b.cut) {
      for (const k of AXES) [this.at[k], this.speed[k]] = [a.v[k], 0]; // wait here, then jump
      return;
    }
    const h = b.time - a.time;
    const t = (time - a.time) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    for (const k of AXES) {
      const m0 = this.tangent(i, k) * h;
      const m1 = this.tangent(i + 1, k) * h;
      const d = b.v[k] - a.v[k];
      this.at[k] = a.v[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * d + (t3 - t2) * m1;
      this.speed[k] = (((3 * t2 - 4 * t + 1) * m0 + (6 * t - 6 * t2) * d + (3 * t2 - 2 * t) * m1) / h) * 1000;
    }
  }

  // How fast they were moving at update i, per ms: between the speed just
  // before and just after it, and never so fast that the curve overshoots.
  private tangent(i: number, k: 0 | 1 | 2 | 3): number {
    const s = this.snaps;
    const before = i > 0 && !s[i].cut ? (s[i].v[k] - s[i - 1].v[k]) / (s[i].time - s[i - 1].time) : null;
    const after = i + 1 < s.length && !s[i + 1].cut ? (s[i + 1].v[k] - s[i].v[k]) / (s[i + 1].time - s[i].time) : null;
    if (before === null) return after ?? 0;
    if (after === null) return before;
    if (before * after <= 0) return 0; // turned around, or stopped
    const h0 = s[i].time - s[i - 1].time;
    const h1 = s[i + 1].time - s[i].time;
    const mid = (before * h1 + after * h0) / (h0 + h1);
    const most = 3 * Math.min(Math.abs(before), Math.abs(after));
    return Math.sign(mid) * Math.min(Math.abs(mid), most);
  }

  clear(): void {
    this.snaps.length = 0;
    this.lastTime = -Infinity;
    this.off.fill(0);
  }
}
