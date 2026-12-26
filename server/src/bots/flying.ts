// Flying for server-side bots, in rooms with brooms on: head for a spot in the
// air, round whatever is in the way. There's no map of the air, so every tick
// it looks a few meters ahead in a number of directions, and takes the clear
// one that leads there best. Someone stuck under a roof gives up, and walks.

import { segmentHitsLevel } from "../../../shared/src/levels/geometry.ts";
import type { Box } from "../../../shared/src/levels/types.ts";
import { type FlightRoom, keepIn } from "../../../shared/src/flight.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";

export type Sky = { room: FlightRoom; boxes: Box[] };

const ACCEL = 3.5; // per second: how fast it comes round to a new speed (a player's broom does the same)
const AHEAD = 6; // m
const PAD = 0.4; // m kept clear of its middle, and
const TALL = 0.52; // this far up and down from there too
const STUCK_S = 2.5;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// All the ways to look: level, and slanting up and down, every 45 degrees; and
// straight up and down.
const WAYS: Vec3[] = [[0, 1, 0], [0, -1, 0]];
for (const pitch of [-0.7, 0, 0.7]) {
  for (let i = 0; i < 8; i++) WAYS.push([Math.sin((i * Math.PI) / 4) * Math.cos(pitch), Math.sin(pitch), Math.cos((i * Math.PI) / 4) * Math.cos(pitch)]);
}

// How much of the way from a to b is clear for a body (1: all of it).
export function clearFor(a: Vec3, b: Vec3, boxes: Box[]): number {
  let clear = 1;
  for (const up of [-TALL, TALL]) {
    const t = segmentHitsLevel([a[0], a[1] + up, a[2]], [b[0], b[1] + up, b[2]], boxes, PAD);
    if (t !== null) clear = Math.min(clear, t);
  }
  return clear;
}

export class Flight {
  v: Vec3;
  private way: Vec3 = [0, 0, 0]; // where it was heading
  private best = Infinity; // the nearest it has been to where it's going
  private since = 0; // s without getting nearer
  private goal: Vec3 | null = null;

  constructor(v: Vec3) {
    this.v = v;
  }

  // Not getting anywhere?
  get stuck(): boolean {
    return this.since > STUCK_S;
  }

  // Off somewhere else: it has all the time it needs again.
  retry(): void {
    this.since = 0;
    this.best = Infinity;
  }

  // One tick toward the goal; stops there, unless it's something to catch.
  step(p: Vec3, goal: Vec3, speed: number, sky: Sky, dt: number, chasing: boolean): Vec3 {
    const { boxes, room } = sky;
    const near = boxes.filter((b) => {
      const r = AHEAD + 1 + Math.hypot(b.size[0], b.size[1], b.size[2]) / 2;
      return Math.abs(b.pos[0] - p[0]) < r && Math.abs(b.pos[1] - p[1]) < r && Math.abs(b.pos[2] - p[2]) < r;
    });
    // Right up against something: a hair away from it first, or no way is clear.
    // (Further if it must: between slanting things a hair isn't always enough.)
    if (clearFor(p, p, near) < 1) {
      free: for (const by of [0.05, 0.15, 0.3, 0.6]) {
        for (const w of WAYS) {
          const off: Vec3 = [p[0] + w[0] * by, p[1] + w[1] * by, p[2] + w[2] * by];
          if (clearFor(off, off, near) < 1) continue;
          p = off;
          break free;
        }
      }
    }
    const to = sub(goal, p);
    const far = len(to);
    if (!this.goal || len(sub(goal, this.goal)) > 6) {
      this.goal = goal;
      this.best = Infinity;
    }
    if (far < this.best - 0.5 || far < 0.6 || (chasing && far < 6)) {
      this.best = far;
      this.since = 0;
    } else this.since += dt;

    const straight: Vec3 = far > 1e-6 ? [to[0] / far, to[1] / far, to[2] / far] : [0, 0, 0];
    let way = straight;
    const look = Math.min(AHEAD, far);
    if (far > 0.3 && clearFor(p, [p[0] + way[0] * look, p[1] + way[1] * look, p[2] + way[2] * look], near) < 1) {
      let top = -Infinity;
      for (const w of WAYS) {
        const clear = clearFor(p, [p[0] + w[0] * AHEAD, p[1] + w[1] * AHEAD, p[2] + w[2] * AHEAD], near);
        if (clear * AHEAD < 0.8 || (w[1] > 0 && p[1] > room.top - 1)) continue;
        // (Going on the way it was, so it doesn't dither; and rather over things than under.)
        const score = dot(w, straight) + 0.7 * dot(w, this.way) + 0.25 * w[1] + clear * 0.8;
        if (score > top) [top, way] = [score, w];
      }
    }
    this.way = way;
    const pace = chasing || way !== straight ? speed : Math.min(speed, far * 2.5);
    const k = Math.min(1, dt * ACCEL);
    for (let i = 0; i < 3; i++) this.v[i] += (way[i] * pace - this.v[i]) * k;

    // Take the step, or as much of it as nothing is in the way of.
    const d = { x: this.v[0] * dt, y: this.v[1] * dt, z: this.v[2] * dt };
    keepIn({ x: p[0], y: p[1], z: p[2] }, d, room);
    let at = p;
    if (clearFor(p, [p[0] + d.x, p[1] + d.y, p[2] + d.z], near) === 1) at = [p[0] + d.x, p[1] + d.y, p[2] + d.z];
    else {
      const steps = [d.x, d.y, d.z];
      for (let i = 0; i < 3; i++) {
        const next: Vec3 = [...at];
        next[i] += steps[i];
        if (clearFor(at, next, near) === 1) at = next;
        else this.v[i] = 0;
      }
    }
    return [Math.round(at[0] * 1000) / 1000, Math.round(at[1] * 1000) / 1000, Math.round(at[2] * 1000) / 1000];
  }
}
