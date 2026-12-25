// The Thumping Willow: a tree that hits. The server decides when, where and
// with which branch (server/src/rooms/Willow.ts), so everyone sees the same;
// the branches themselves are the client's (client/src/levels/Willow.ts).

import type { Vec3 } from "../protocol.ts";

// pos: the middle of its trunk, on the ground. limbs: which way each of its
// branches grows (radians, like a prop's yaw). door: while this one's open, it
// holds still.
export type Willow = { pos: Vec3; limbs: number[]; door: string };

// A branch: where it leaves the trunk (meters out, meters up), and its length.
export const WHIP = { out: 1.3, up: 5.4, long: 9.4 };

// One blow, in seconds: the branch rears up, comes down, lies there, and goes back.
export const BLOW = { lift: 0.95, slam: 0.3, rest: 0.6, back: 1.7 };
export const WARNING = (BLOW.lift + BLOW.slam) * 1000; // ms between the first twitch and the thump

// How close to the trunk's middle, and how far from it, it can hit.
export const NEAREST = 3.8;
export const FARTHEST = 9.2;
export const NOTICES = 10.2; // it goes for anyone closer than this
export const FIST = 1.7; // m: closer than this to where it lands, you're hit

// Where a branch can hit, for something at p (feet or middle, whatever p is).
export function inReach(w: Willow, p: Vec3): Vec3 {
  const [x, z] = [p[0] - w.pos[0], p[2] - w.pos[2]];
  const far = Math.hypot(x, z);
  // (The higher up, the less far out: a branch is only so long.)
  const up = Math.max(0, p[1] - w.pos[1] - WHIP.up);
  const most = Math.min(FARTHEST, WHIP.out + Math.sqrt(Math.max(1, WHIP.long ** 2 - up * up)) * 0.97);
  const k = Math.max(NEAREST, Math.min(most, far)) / (far || 1);
  return far < 0.01 ? [w.pos[0], p[1], w.pos[2] + NEAREST] : [w.pos[0] + x * k, p[1], w.pos[2] + z * k];
}

// How far round the trunk a branch would have to reach to hit there (0..π).
export function turnTo(w: Willow, limb: number, to: Vec3): number {
  const a = Math.atan2(to[0] - w.pos[0], to[2] - w.pos[2]) - w.limbs[limb];
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
}
