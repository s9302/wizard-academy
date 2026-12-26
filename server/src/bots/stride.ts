// How everyone the server moves itself gets around: bots, monsters and the
// bosses that walk. The walking map (NavGrid) gives a path, corner to corner;
// this walks it like a body with weight.
//
// - Speed builds up and dies down, and turning takes room, so corners are
//   rounded instead of snapped around. (They head for the corner after the
//   next as soon as there's a clear line to it.)
// - Facing turns at a limited rate. Heavy things slow down until they point
//   the right way.
// - Up a ledge is a hop, started early enough to land on top; off one is a
//   fall. Both follow gravity, like a player's.
//
// It never leaves the walking map: a step that would is swapped for one
// straight along the path, which is known to be walkable.
//
// (Ladders, jump pads and teleporters are BotWalker's business.)

import { GRAVITY } from "../../../shared/src/constants.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import type { NavGrid } from "./NavGrid.ts";

export type Vec2 = [number, number];

// What a body is doing, kept from tick to tick.
export type Body = { vx: number; vz: number; vy: number; air: boolean; ry: number; stuck: number };
export const newBody = (ry = 0): Body => ({ vx: 0, vz: 0, vy: 0, air: false, ry, stuck: 0 });

export type Legs = {
  speed: number; // m/s, flat out
  accel: number; // m/s per second, for speeding up, stopping and turning
  stop: number; // meters short of the end of the path to stop
  height: number; // its center above the floor
  fly?: boolean; // follows the floor from above; no hopping or falling
  through?: boolean; // don't slow down for the end of the path (a jump pad, someone you're running into)
  lead?: number; // m/s: the end of the path is moving away this fast (someone it's following)
  heading?: number; // it only walks the way it faces: this is that yaw (omit: any direction, like a person)
};

const SUBSTEP = 1 / 60; // seconds
const STEP_UP = 0.4; // m: higher than this takes a hop
const HOP_MAX = 1.05; // m: the walking map never asks for more
const SWIM = 0.6; // how fast you swim, compared to running
const HOP_AHEAD = 0.2; // seconds before a ledge that the hop starts

export const angleBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const yawOf = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

// Turn toward a yaw: at most `rate` radians a second, easing in at the end.
export function turnTo(b: Body, yaw: number, rate: number, dt: number): void {
  const gap = angleBetween(b.ry, yaw);
  const step = Math.min(rate * dt, Math.abs(gap) * (1 - Math.exp(-dt * 14)));
  b.ry = Math.atan2(Math.sin(b.ry + Math.sign(gap) * step), Math.cos(b.ry + Math.sign(gap) * step));
}

// Slow to a stand (rooted for an attack, say). Returns where that leaves it.
export function halt(grid: NavGrid, p: Vec3, b: Body, legs: Legs, dt: number): Vec3 {
  return stride(grid, p, [], b, legs, dt);
}

const round = (n: number) => Math.round(n * 1000) / 1000;

// One tick along the path (its corners are dropped as they're passed).
export function stride(grid: NavGrid, p: Vec3, path: Vec2[], b: Body, legs: Legs, dt: number): Vec3 {
  let at = p;
  const n = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
  for (let i = 0; i < n; i++) at = substep(grid, at, path, b, legs, dt / n);
  return [round(at[0]), round(at[1]), round(at[2])];
}

function substep(grid: NavGrid, p: Vec3, path: Vec2[], b: Body, given: Legs, dt: number): Vec3 {
  let [x, y, z] = p;
  const legs = !given.fly && grid.isWater(x, z) ? { ...given, speed: given.speed * SWIM, accel: given.accel * 0.5 } : given;
  const going = Math.hypot(b.vx, b.vz);

  // At a corner, past it, or near enough to cut it: on to the next.
  while (path.length > 1) {
    const [c, next] = path;
    const d = Math.hypot(c[0] - x, c[1] - z);
    if (d >= Math.max(0.12, going * dt)) {
      const past = d < 0.9 && (c[0] - x) * (next[0] - c[0]) + (c[1] - z) * (next[1] - c[1]) <= 0;
      if (!past && d > 0.3 + going * 0.28) break;
      if (!grid.walkLine([x, z], next)) break;
    }
    path.shift();
  }

  // The speed we want: toward the corner, braking in time for the end.
  let wx = 0;
  let wz = 0;
  let ux = 0;
  let uz = 0;
  if (path.length) {
    const dx = path[0][0] - x;
    const dz = path[0][1] - z;
    const d = Math.hypot(dx, dz);
    let left = d - legs.stop;
    for (let i = 1; i < path.length && left < 6; i++) left += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    if (left <= 0.03) {
      if (path.length === 1) path.length = 0;
    } else {
      ux = dx / (d || 1);
      uz = dz / (d || 1);
      let speed = legs.through ? legs.speed : Math.min(legs.speed, (legs.lead ?? 0) + Math.sqrt(2 * legs.accel * 0.8 * left));
      // Facing the wrong way: turn on the spot, more or less, then go.
      if (legs.heading !== undefined) speed *= Math.max(0.12, Math.min(1, 0.2 + 0.9 * Math.cos(angleBetween(legs.heading, yawOf(ux, uz)))));
      wx = ux * speed;
      wz = uz * speed;
    }
  }
  const gx = wx - b.vx;
  const gz = wz - b.vz;
  const gap = Math.hypot(gx, gz);
  const k = gap > 1e-6 ? Math.min(1, (legs.accel * (b.air ? 0.4 : 1) * dt) / gap) : 0;
  b.vx += gx * k;
  b.vz += gz * k;

  // Take the step, if the walking map allows it.
  const feet = y - legs.height;
  const speed = Math.hypot(b.vx, b.vz);
  if (speed > 0.01) {
    // (Off the map already, thrown there or a wall went up around it: just go.)
    let way = grid.isWalkable(x, z) ? passable(grid, feet, x + b.vx * dt, z + b.vz * dt, legs) : "yes";
    if (way === "no" && (ux || uz)) {
      // Drifted off the path: straight along it, then.
      const s = Math.min(speed, legs.speed);
      way = passable(grid, feet, x + ux * s * dt, z + uz * s * dt, legs);
      if (way !== "no") [b.vx, b.vz] = [ux * s, uz * s];
    }
    if (way === "no") {
      // Slide along whatever it is.
      if (passable(grid, feet, x + b.vx * dt, z, legs) === "yes") [b.vz, way] = [0, "yes"];
      else if (passable(grid, feet, x, z + b.vz * dt, legs) === "yes") [b.vx, way] = [0, "yes"];
    }
    if (way === "yes") {
      x += b.vx * dt;
      z += b.vz * dt;
      b.stuck = 0;
    } else if (way === "no") {
      b.vx = b.vz = 0;
      if (++b.stuck > 12) path.length = 0; // think again
    }
    // A ledge coming up (or right here): hop.
    if (!legs.fly && !b.air) {
      const ahead = way === "hop" ? dt : HOP_AHEAD;
      const lx = x + b.vx * ahead;
      const lz = z + b.vz * ahead;
      const rise = grid.isWalkable(lx, lz) ? grid.floorAt(lx, lz) - feet : 0;
      if (rise > STEP_UP && rise <= HOP_MAX) {
        b.air = true;
        b.vy = Math.sqrt(2 * GRAVITY * (rise + 0.2));
      }
    }
  }

  // Up and down.
  const floor = grid.smoothFloorAt(x, z);
  const ground = Number.isNaN(floor) ? y : floor + legs.height;
  if (legs.fly) {
    b.vy += (Math.max(-3.5, Math.min(3.5, (ground - y) * 2.5)) - b.vy) * (1 - Math.exp(-dt * 5));
    y += b.vy * dt;
  } else if (b.air) {
    b.vy = Math.max(-30, b.vy - GRAVITY * dt);
    y += b.vy * dt;
    if (y <= ground && b.vy <= 0) {
      y = ground;
      b.vy = 0;
      b.air = false;
    }
  } else if (ground - y < -STEP_UP - 0.05) {
    b.air = true; // walked off something
    b.vy = 0;
  } else y += (ground - y) * (1 - Math.exp(-dt * 18));
  return [x, y, z];
}

// Can a body whose feet are at `feet` be at (x, z)? "hop": yes, once it's up there.
function passable(grid: NavGrid, feet: number, x: number, z: number, legs: Legs): "yes" | "hop" | "no" {
  if (!grid.isWalkable(x, z)) return "no";
  if (legs.fly) return "yes";
  const rise = grid.floorAt(x, z) - feet;
  return rise > HOP_MAX ? "no" : rise > STEP_UP ? "hop" : "yes";
}
