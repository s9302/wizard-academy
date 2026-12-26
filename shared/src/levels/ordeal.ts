// What's under the trapdoor: a dog with three heads over it, a plant that
// holds on to whoever struggles, a room of winged keys, a game of chess with
// pieces taller than you are, seven flasks and two fires, and a mirror.
//
// Here: where it all is, and the rules. (The rooms: academyUnder.ts. Going
// through it: client/src/levels/Stone.ts, and how it looks: stoneLooks.ts.
// Only the dog is the same for everybody: whether he's asleep is a door the
// server keeps. The rest is between you and the castle.)

import type { Vec3 } from "../protocol.ts";
import { CLOISTER, L1, TRAP, TRIALS_UNDER, UNDER_FLOOR } from "./academyPlan.ts";
import type { Rect } from "./mason.ts";
import type { Zone } from "./types.ts";

const F = UNDER_FLOOR;
const zone = ([x0, x1, z0, z1]: Rect, y0: number, y1: number): Zone => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const R = TRIALS_UNDER;

// ---- The dog ----
// He lies facing the door. chest: what he guards from (nearer than `reach`, or
// too near the trapdoor, and he's on his feet). door: he's asleep while it's open.
const [fx, fz, fyaw] = [58.7, 30.7, 2.2];
export const FLUFFY = {
  door: "fluffy",
  pos: [fx, L1, fz] as Vec3,
  yaw: fyaw,
  chest: [fx + Math.sin(fyaw) * 3, fz + Math.cos(fyaw) * 3] as [number, number],
  reach: 3.9,
  trap: [TRAP.x, TRAP.z] as [number, number],
  near: 1.8,
  room: zone([54.6, CLOISTER.x1, CLOISTER.south + CLOISTER.wall, CLOISTER.z1], L1 - 0.3, L1 + 5.5),
  out: [65, 24.4] as [number, number], // he throws you back this way
  heads: [[0, 2.15, 1.35], [-0.72, 1.85, 1.4], [0.72, 1.85, 1.4]] as Vec3[], // where his necks begin
};

// ---- The plant ----
export const SNARE = { zone: zone(R.snare, F + 3.4, F + 10), y: F + 4, area: R.snare, calm: 3.2 };

// ---- The keys ----
// (Number 0 is the one: big, old, and one of its wings is bent.)
export const KEYS = { count: 110, area: R.keys, reach: 2.4, door: [56.7, F, 12] as Vec3, wide: 2.4, high: 3.2 };
const K = [(R.keys[0] + R.keys[1]) / 2, (R.keys[2] + R.keys[3]) / 2];
// Where key i is after t seconds.
export function keyAt(i: number, t: number): Vec3 {
  if (i === 0) {
    const a = t * 0.42;
    return [K[0] + Math.sin(a) * 3.4 + Math.sin(a * 2.7) * 0.6, F + 3 + Math.sin(t * 0.31) * 1.7, K[1] + Math.cos(a * 0.83) * 6.2];
  }
  const h = (n: number) => (Math.abs(Math.sin(i * 12.9898 + n * 78.233)) * 43758.5453) % 1;
  const a = h(1) * 6.283 + t * (0.5 + h(2) * 0.5) * (i % 2 ? 1 : -1);
  const r = 0.35 + 0.65 * h(3);
  return [K[0] + Math.sin(a) * 4.4 * r + 0.3 * Math.sin(t * 2.1 + i), F + 3.4 + h(4) * 6 + 0.5 * Math.sin(t * (0.9 + h(5)) + i), K[1] + Math.cos(a) * 7.8 * r + 0.3 * Math.cos(t * 1.7 + i)];
}

// ---- The chessmen ----
// You play black, from the east side; white's king is at the far end. It's your
// move, and there's one that ends it.
export const SQUARE = 1.6;
export const BOARD: [number, number] = [48.6, 12];
export type Man = { id: string; kind: "Pawn" | "Rook" | "Knight" | "Bishop" | "Queen" | "King"; white: boolean; at: string };
export const MEN: Man[] = [
  { id: "wk", kind: "King", white: true, at: "h1" },
  { id: "wr", kind: "Rook", white: true, at: "g1" },
  { id: "wp1", kind: "Pawn", white: true, at: "g2" },
  { id: "wp2", kind: "Pawn", white: true, at: "h2" },
  { id: "wp3", kind: "Pawn", white: true, at: "a3" },
  { id: "wq", kind: "Queen", white: true, at: "a4" },
  { id: "wb", kind: "Bishop", white: true, at: "b2" },
  { id: "bk", kind: "King", white: false, at: "g8" },
  { id: "bp1", kind: "Pawn", white: false, at: "f7" },
  { id: "bp2", kind: "Pawn", white: false, at: "g7" },
  { id: "bp3", kind: "Pawn", white: false, at: "h7" },
  { id: "br", kind: "Rook", white: false, at: "d8" },
  { id: "bb", kind: "Bishop", white: false, at: "c5" },
  { id: "bn", kind: "Knight", white: false, at: "g4" },
];
// What you can tell them to do, and what comes of it (each move takes whoever
// stands there).
export const ORDERS: Record<string, { say: string; moves: [who: string, to: string][]; wins?: true }> = {
  bn: { say: "Send the knight to f2", moves: [["bn", "f2"]], wins: true },
  bb: { say: "Send the bishop to take the rook", moves: [["bb", "g1"], ["wk", "g1"]] },
  br: { say: "Send the rook to d1", moves: [["br", "d1"], ["wr", "d1"]] },
};
export const squareAt = (at: string): Vec3 => [BOARD[0] + (Number(at[1]) - 4.5) * SQUARE, F, BOARD[1] + ("abcdefgh".indexOf(at[0]) - 3.5) * SQUARE];
export const CHESS = { area: R.chess, door: [46, F, 3.3] as Vec3, wide: 2.2, high: 3.2, reach: 2.1 };

// ---- The flasks ----
// From left to right as you stand at the table. (Which is which follows from
// what the parchment says: story.ts, "flasks".)
export type Brew = "on" | "back" | "wine" | "poison";
export const BREWS: Brew[] = ["poison", "on", "poison", "back", "wine", "wine", "poison"];
export const FLASKS = {
  area: R.flasks,
  at: BREWS.map((_, i): Vec3 => [46.4 + i * 0.75, F + 0.92, -5.7]),
  front: -4.6, // z: where you stand
  reach: 1.5,
  behind: { pos: CHESS.door, wide: CHESS.wide }, // purple fire, once you're in
  ahead: { pos: [53.8, F, -3] as Vec3, wide: 2 }, // black fire
  high: 3,
  lasts: 14, // seconds a swallow keeps you from burning
};

// ---- The mirror ----
export const MIRROR = { pos: [61.1, F, -11.4] as Vec3, stand: [61.1, F, -8.6] as Vec3, near: 1.5, seconds: 4 };

export type Ordeal = { fluffy: typeof FLUFFY; snare: typeof SNARE; keys: typeof KEYS; chess: typeof CHESS; flasks: typeof FLASKS; mirror: typeof MIRROR };
export const ORDEAL: Ordeal = { fluffy: FLUFFY, snare: SNARE, keys: KEYS, chess: CHESS, flasks: FLASKS, mirror: MIRROR };
export const STONE_ZONE: Zone = zone(R.mirror, F - 0.5, F + 7);
