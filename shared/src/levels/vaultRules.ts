// The Warden's Vault: five rooms in a row, and what each asks of you. The
// server keeps the score (VaultRoom.ts): a door opens for everybody, once its
// room is beaten. (The rooms: vault.ts. What you see of it: client Vault.ts.)
//
//   0 the briars   three hearts of a plant to cut out; it spits thorns
//   1 the birds    a flock of clockwork birds, and one of them has the key
//   2 the board    ivory chessmen that fight back, in four waves
//   3 the vials    five of them, a parchment, and a door of cold fire
//   4 the throne   the Hollow Magister

import type { MonsterKind } from "../monsters.ts";
import type { Vec3 } from "../protocol.ts";
import type { Rect } from "./mason.ts";
import type { Zone } from "./types.ts";

export const VAULT_ROOMS: { name: string; task: string; area: Rect; high: number }[] = [
  { name: "The Briar Hall", task: "Cut out the plant's three glowing hearts", area: [-9, 9, 44, 62], high: 9 },
  { name: "The Clockwork Aviary", task: "One bird carries the key: copper, slow, with a green glow. Get close and press E", area: [-9, 9, 20, 43], high: 13 },
  { name: "The Ivory Board", task: "Beat the ivory army, down to its king", area: [-15, 15, -13, 19], high: 11 },
  { name: "The Five Vials", task: "Read the clues, and drink from the vial that puts out the fire", area: [-7, 7, -26, -14], high: 6 },
  { name: "The Hollow Throne Room", task: "Defeat the Hollow Magister", area: [-18, 18, -64, -27], high: 14 },
];
export const LAST_STAGE = VAULT_ROOMS.length - 1;

// The doors between them (door i is the way out of room i): the middle of the wall it's in.
export const VAULT_DOORS = [43.5, 19.5, -13.5, -26.5];
export const DOOR_WIDE = 3.2;
export const DOOR_HIGH = 3.8;

// Where you come (back) in, for each stage.
export const VAULT_ENTRY: Vec3[] = [[0, 1, 60], [0, 1, 41.4], [0, 1, 17.4], [0, 1, -15.6], [0, 1, -15.6]];

// ---- 0: the briars ----
export const BRIARS: Vec3[] = [[-5.6, 0, 47], [5.6, 0, 47], [0, 0, 50.5]];

// ---- 1: the birds ----
// Number 0 has the key. t: seconds on the server's clock, so everybody sees the same.
export const BIRDS = { count: 46, reach: 2.6 };
export function birdAt(i: number, t: number): Vec3 {
  const z = 31.5;
  if (i === 0) {
    const a = t * 0.36;
    return [Math.sin(a) * 5.6 + Math.sin(a * 2.3) * 0.9, 3.5 + Math.sin(t * 0.47) * 1.6, z + Math.cos(a * 0.79) * 8.2];
  }
  const h = (n: number) => (Math.abs(Math.sin(i * 12.9898 + n * 78.233)) * 43758.5453) % 1;
  const a = h(1) * 6.283 + t * (0.45 + h(2) * 0.55) * (i % 2 ? 1 : -1);
  const r = 0.4 + 0.6 * h(3);
  return [Math.sin(a) * 7.2 * r, 2.6 + h(4) * 8 + 0.5 * Math.sin(t * (0.9 + h(5)) + i), z + Math.cos(a) * 9.6 * r];
}

// ---- 2: the board ----
export const SQUARE_M = 3;
export const BOARD_AT: [number, number] = [0, 3];
export const WAVES: [MonsterKind, file: number, rank: number][][] = [
  [["pawn", 1, 1], ["pawn", 3, 1], ["pawn", 4, 1], ["pawn", 6, 1]],
  [["knight", 1, 0], ["knight", 6, 0], ["bishop", 2, 0], ["bishop", 5, 0]],
  [["rook", 0, 0], ["rook", 7, 0], ["queen", 3, 0]],
  [["king", 4, 0], ["pawn", 3, 1], ["pawn", 5, 1]],
];
// One more pawn in every wave for each extra wizard (up to these).
export const EXTRA_PAWNS: [file: number, rank: number][] = [[2, 2], [5, 2], [0, 2], [7, 2]];
// The middle of a square (rank 0: the far side).
export const squareOf = (file: number, rank: number): Vec3 => [BOARD_AT[0] + (file - 3.5) * SQUARE_M, 0, BOARD_AT[1] + (rank - 3.5) * SQUARE_M];

// ---- 3: the vials ----
export type VialColor = "amber" | "violet" | "jade" | "silver" | "rose";
export const VIAL_COLORS: Record<VialColor, string> = { amber: "#ffab3a", violet: "#9a5cff", jade: "#3fd08a", silver: "#d4def0", rose: "#ff6f9a" };
export const VIALS = { at: [0, 1, 2, 3, 4].map((i): Vec3 => [(i - 2) * 1.25, 0.92, -20.6]), reach: 1.9 };

// ---- 4: the throne ----
// Where he keeps himself: a bit away from the walls.
export const THRONE: Zone = { min: [-17.4, -1, -63.4], max: [17.4, 14, -27.4] };
// Where you're in the fight: all of his room, right up to the walls. (Any
// smaller, and with your back to a wall you've left: he heals and waits.)
export const THRONE_ROOM: Zone = { min: [-18, -1, -64], max: [18, 14, -27] };

// What everybody is told, whenever something changes.
export type VaultState = {
  stage: number;
  left: number; // hearts, or chessmen, still to beat (this wave's)
  wave: number; // of the chessmen: 1..4
  vials: VialColor[]; // from left to right
  clues: string[];
};
