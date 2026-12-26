// Gryffindor's test of courage: what's in it, and the rules the server and the
// client both need. (The tower round it: academyLion.ts.)
//
// Under the common room is a pit of fire. You cross it on stones you can't see
// until you're on them, walk through three walls of flame, and come to a plank
// over the drop. Fall in anywhere else and the fire throws you back to where
// you began. Leap from the plank, and it carries you up through the hearth.

import type { Vec3 } from "../protocol.ts";
import type { Zone } from "./types.ts";

export type Courage = {
  shaft: Zone; // the whole pit: no brooms in here
  fire: { pos: Vec3; size: [number, number]; catches: number }; // its glowing bed; your feet below this height, and it has you
  start: Vec3; // where it throws you back to (your feet)
  startYaw: number;
  stones: Vec3[]; // the ones you can't see: the middle of their tops
  gates: { pos: Vec3; yaw: number }[]; // the walls of flame, on the bridge: the way you go is (sin yaw, cos yaw)
  leap: Zone[]; // the ledge and the plank you may leap from
  up: Vec3; // the middle of the hearth, on the common room's floor
  land: Vec3; // where you're set down (your feet)
  room: Zone; // the common room: falling back in from here counts as a leap too
  // Fire across a way in, for those who haven't made the leap (solid until
  // you have). size: how wide and high; it faces (sin yaw, cos yaw).
  barred: { pos: Vec3; yaw: number; size: [number, number] }[];
};

const FEET = 0.9;
const inside = (p: Vec3, z: Zone) => [0, 1, 2].every((i) => p[i] >= z.min[i] && p[i] <= z.max[i]);

// Has the fire got you? p: the middle of you.
export const caught = (p: Vec3, c: Courage): boolean => inside(p, c.shaft) && p[1] - FEET < c.fire.catches;

// Whether you jumped or only fell depends on where you last stood. (Only ask
// about someone with their feet on the ground.)
export type From = "leap" | "fall";
export const footing = (p: Vec3, c: Courage): From => (inside(p, c.room) || c.leap.some((z) => inside(p, z)) ? "leap" : "fall");
export const inRoom = (p: Vec3, c: Courage): boolean => inside(p, c.room);
export const inShaft = (p: Vec3, c: Courage): boolean => inside(p, c.shaft);

// ---- The ride: what the fire does with you ----

export const RIDE = { leap: 4.3, fall: 2.5 }; // seconds
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Where you are (the middle of you) t seconds after it caught you at `from`,
// falling at `speed` m/s. null: it has set you down.
export function ride(c: Courage, how: From, from: Vec3, speed: number, t: number): Vec3 | null {
  if (t >= RIDE[how]) return null;
  const [ux, , uz] = c.up;
  const sink = 0.75; // seconds to stop your fall
  const low = Math.max(c.fire.pos[1] + 1.6, from[1] - (speed * sink) / 2);
  const over = how === "leap" ? RIDE.leap - 1.05 : RIDE.fall - 0.85; // it lets go of you
  const top = how === "leap" ? c.up[1] + 3.3 : c.start[1] + 2.9;
  if (t < sink) {
    const k = t / sink;
    // Slower and slower, toward the middle of the pit.
    return [mix(from[0], ux, ease(k)), mix(from[1], low, k * (2 - k)), mix(from[2], uz, ease(k))];
  }
  if (t < over) {
    // Up the middle, slow at first.
    const k = (t - sink) / (over - sink);
    return [ux, mix(low, top, k ** 1.7 * (1 + 0.7 * (1 - k))), uz];
  }
  // Over the edge, and down.
  const to = how === "leap" ? c.land : c.start;
  const k = (t - over) / (RIDE[how] - over);
  return [mix(ux, to[0], k), mix(top, to[1] + FEET + 0.03, k * k) + 1.5 * k * (1 - k), mix(uz, to[2], k)];
}
