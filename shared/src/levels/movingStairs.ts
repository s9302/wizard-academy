// The Grand Staircase's flights: where each one is at any moment, and what
// shape it is. What moves and draws them is client/src/levels/MovingStairs.ts.

import type { MovingStair } from "./types.ts";

export const SWING = 6.5; // seconds a flight takes to swing round

// A flight, in its own terms (meters from its pivot, along the way it climbs):
// the first step's foot, how many steps there are, and the flat piece at the
// far end that docks at a gallery. half: from its middle to the inside of its
// banisters; rail: how thick those are, and how high.
export const FLIGHT = { start: 1.3, steps: 27, end: 0.9, half: 1.1, rail: 0.2, high: 1.05, thick: 0.55 };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Which way a flight points (radians, like a prop's yaw) at a time on the
// server's clock, in ms.
export function stairYaw(s: MovingStair, time: number): number {
  const t = time / 1000 + s.shift;
  const turn = Math.floor(t / s.period);
  const k = Math.min(1, (t - turn * s.period) / SWING);
  const ease = k * k * k * (k * (k * 6 - 15) + 10); // starts and stops gently
  return s.yaws[0] + wrap(s.yaws[1] - s.yaws[0]) * (turn % 2 ? 1 - ease : ease);
}

// Is it on the move at that time?
export const stairMoving = (s: MovingStair, time: number): boolean => (time / 1000 + s.shift) % s.period < SWING;

// How far up a flight's surface is, `along` meters from the pivot.
export function stairHeight(s: MovingStair, along: number): number {
  const run = s.reach - FLIGHT.end - FLIGHT.start;
  return Math.max(0, Math.min(1, (along - FLIGHT.start) / run)) * s.rise;
}
