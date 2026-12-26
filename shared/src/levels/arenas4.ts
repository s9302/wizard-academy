// Three arenas full of water, one of each size. The land is at height 0 and the
// water 0.6 m under it; the bottom is 6 to 12 m down, with places to swim into:
// under the island, the temple's hall, a tunnel, a shipwreck. The best pickups
// are down there.
//
// Rules besides arenaKit.ts's, so nobody gets stuck in the water:
// - From anywhere, there's a ramp or a ladder out nearby. (Players can also pull
//   themselves up onto anything within 1.6 m of the surface; bots can't.)
// - A ladder out of the water starts 2 m down, where a swimmer's feet are.
// - Every room under water has more than one way out, or one 4 m wide.

import { ArenaKit } from "./arenaKit.ts";
import type { Level } from "./types.ts";

const WATER = -0.6;
const STONE = "#8d8aa6";
const STONE_LIGHT = "#a5a2bb";
const STONE_DARK = "#6c6889";
const DARK = "#57536f";
const MARBLE = "#e8e4dc";
const TILE = "#4fa3a5";
const SAND = "#b9a27a";
const SAND_PALE = "#d9c79a";
const GRASS = "#6fae5c";
const WOOD = "#a8744f";
const WOOD_DARK = "#7a5236";
const ROCK = "#6b5a4c";
const CORAL = "#c2685f";
const CORAL_VIOLET = "#8a5f8f";
const AQUA = "#7ff0e0";
const AMBER = "#ffc46b";

// A ladder's yaw for the face of a block it's on (it faces the wall).
const FACE = { "+x": Math.PI / 2, "-x": -Math.PI / 2, "+z": 0, "-z": Math.PI };
const CORNERS: [number, number][] = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

const lamp = (k: ArenaKit, x: number, y: number, z: number, color: string, size = 0.5): void => {
  k.boxes.push({ pos: [x, y + size / 2, z], size: [size, size, size], color, glow: 2.2 });
};

// A beach: a ramp down into the water (from `low`, where it's `foot` high, up to
// the shore at `high`), and the ground under it, in steps. along: which way it goes.
function beach(k: ArenaKit, along: "x" | "z", low: number, high: number, across: number, wide: number, foot: number, color: string): void {
  if (along === "x") k.rampX(low, high, across, wide, foot, 0, color);
  else k.rampZ(low, high, across, wide, foot, 0, color);
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const long = Math.abs(high - low) / steps;
    const mid = low + ((high - low) * (i + 0.5)) / steps;
    const top = foot - (foot * i) / steps - 0.45;
    if (along === "x") k.block(mid, across, long, wide - 0.3, top, ROCK);
    else k.block(across, mid, wide - 0.3, long, top, ROCK);
  }
}

// ---------------- Small: The Sunken Baths (48 x 48 m) ----------------

// A marble walk round a pool 6 m deep. In the middle an island on four thick
// legs, with a chamber between them that you can swim through from any side.
function sunkenBaths(): Level {
  const k = new ArenaKit(24, TILE, STONE_DARK, 7, -6).flood(WATER);
  // The walk (6 m wide).
  k.block(0, -21, 48, 6, 0, MARBLE).block(0, 21, 48, 6, 0, MARBLE);
  k.block(-21, 0, 6, 36, 0, MARBLE).block(21, 0, 6, 36, 0, MARBLE);
  // The island, its chamber, and a bridge on either side.
  for (const [sx, sz] of CORNERS) k.block(sx * 3.75, sz * 3.75, 3.5, 3.5, -0.5, STONE_LIGHT);
  k.slab(0, 0, 11, 11, -0.5, 0, MARBLE);
  for (const s of [1, -1]) k.slab(s * 11.75, 0, 12.5, 3, -0.5, 0, MARBLE);
  // A roof over it on four columns: up there by jump pad.
  for (const [sx, sz] of CORNERS) k.slab(sx * 4.4, sz * 4.4, 0.9, 0.9, 0, 4, MARBLE);
  k.slab(0, 0, 10.4, 10.4, 4, 4.5, STONE_LIGHT, true);
  k.pad(9, 0, 17).pad(-9, 0, 17);
  // Steps down into the pool, and ladders out of it.
  k.rampZ(-8, -18, -9, 5, -6, 0, MARBLE).rampZ(8, 18, 9, 5, -6, 0, MARBLE);
  k.ladder(18, 9, 2, FACE["-x"], -2).ladder(-18, -9, 2, FACE["+x"], -2);
  k.ladder(9, -18, 2, FACE["+z"], -2).ladder(-9, 18, 2, FACE["-z"], -2);
  // Two towers in the corners of the walk.
  k.slab(21, -21, 5, 5, 0, 3.5, STONE).slab(-21, 21, 5, 5, 0, 3.5, STONE);
  k.rampX(11, 18.5, -21.9, 2.6, 0, 3.5, WOOD).rampX(-11, -18.5, 21.9, 2.6, 0, 3.5, WOOD);
  // Broken columns on the bottom, some of them nearly up to the surface.
  for (const [x, z, top] of [
    [11, -6, -2.4],
    [-11, 6, -2.4],
    [12, 7, -3.8],
    [-12, -6, -3.8],
    [3, -12, -3.4],
    [-3, 12, -3.4],
  ]) {
    k.block(x, z, 1.5, 1.5, top, STONE_LIGHT);
  }
  k.slab(10, -13.5, 6, 1.3, -6, -4.7, STONE_LIGHT).slab(-10, 13.5, 6, 1.3, -6, -4.7, STONE_LIGHT); // (these fell over)
  for (const [sx, sz] of CORNERS) {
    lamp(k, sx * 17.2, -6, sz * 17.2, AQUA, 0.7);
    k.wall(sx * 21, sz * 11, 2.4, 0.8, 1.2, STONE_LIGHT);
  }
  lamp(k, 1.4, -6, 1.4, AMBER, 0.4);
  k.pickup(0, 0).pickup(-1.2, -1.2, -6).pickup(13, -10, -6).pickup(-13, 10, -6);
  k.pickup(21, 4).pickup(-21, -4).pickup(21, -21, 3.5).pickup(-21, 21, 3.5);
  for (const [x, z] of [
    [2, -20],
    [-2, 20],
    [21, -7],
    [-21, 7],
    [21, 15],
    [-21, -15],
    [14, 21],
    [-14, -21],
  ]) {
    k.spawn(x, z);
  }
  for (const [sx, sz] of CORNERS) k.props.push({ kind: "torch", pos: [sx * 6.5 + sx * 12.4, 0, sz * 2.6], light: true });
  return k.level("baths", "The Sunken Baths", "small", "day", 32);
}

// ---------------- Medium: The Drowned Temple (64 x 64 m) ----------------

// A temple standing in 9 m of water, up to its roof. The roof is dry: that's
// the terrace. A pool in the middle of it leads down into the hall, which has a
// gate in every wall. Shores north and south, an islet east and west.
function drownedTemple(): Level {
  const k = new ArenaKit(32, SAND, DARK, 7, -9).flood(WATER);
  // The hall's walls (24 x 24 m, gates 5 m wide and 4.5 m high).
  for (const s of [1, -1]) {
    for (const e of [1, -1]) {
      k.block(e * 7.25, s * 10.75, 9.5, 2.5, -1, STONE);
      k.block(s * 10.75, e * 6, 2.5, 7, -1, STONE);
      k.block(e * 5.5, s * 5.5, 1.6, 1.6, -1, STONE_LIGHT); // pillars
    }
    k.slab(0, s * 10.75, 5, 2.5, -4.5, -1, STONE);
    k.slab(s * 10.75, 0, 2.5, 5, -4.5, -1, STONE);
  }
  // Its roof, round the pool (6 x 6 m).
  for (const s of [1, -1]) {
    k.slab(0, s * 7.5, 24, 9, -1, 0, STONE_LIGHT);
    k.slab(s * 7.5, 0, 9, 6, -1, 0, STONE_LIGHT);
    k.ladder(s * 3, 0, 2, s > 0 ? FACE["-x"] : FACE["+x"], -2); // out of the pool
    k.ladder(s * 12, s * 4, 2, s > 0 ? FACE["+x"] : FACE["-x"], -2); // up from outside
    // A shrine on either side, and the walk between them right over the pool.
    k.slab(s * 8.5, 0, 5, 10, 0, 4, STONE);
    k.rampZ(s * 11.8, s * 5, s * 8.5, 3, 0, 4, WOOD);
    k.pickup(s * 8.5, s * -2, 4);
  }
  k.bridge(0, 0, 12, 2, 4, WOOD_DARK);
  k.props.push({ kind: "crystal", pos: [0, -4.5, 0], color: AQUA, scale: 1.1 });
  // The shores. North: a causeway. South: one with a gap to jump.
  for (const s of [1, -1]) {
    k.block(0, s * 29.5, 64, 5, 0, GRASS);
    for (const e of [1, -1]) beach(k, "z", s * 19, s * 27, e * 16, 8, -4.5, SAND);
    k.slab(s * 27, s * 29.2, 6, 4.4, 0, 4.5, STONE);
    k.rampX(s * 16, s * 24, s * 30.2, 2.4, 0, 4.5, WOOD);
    k.pickup(s * 27, s * 29.2, 4.5);
    // The islets, with a beach toward the temple.
    k.block(s * 26, 0, 8, 10, 0, GRASS);
    beach(k, "x", s * 14.5, s * 22, 0, 6, -4.2, SAND);
    k.tree(s * 28, s * 3, 1.1);
    k.tree(s * -11.2, s * 30.4, 1);
    k.tree(s * -20, s * 29.8, 1.15);
  }
  k.slab(0, -19.5, 4, 15, -0.5, 0, STONE);
  k.slab(0, 14.5, 4, 5, -0.5, 0, STONE).slab(0, 23.2, 4, 7.6, -0.5, 0, STONE);
  for (const z of [-22, -17, 22]) k.block(0, z, 1.6, 1.6, -0.5, STONE_DARK);
  // What fell off it: columns standing and lying on the bottom.
  for (const [x, z, top] of [
    [18, 9, -3],
    [18, -9, -2.2],
    [-18, 9, -2.2],
    [-18, -9, -3],
    [7, -17, -5],
    [-7, 17, -5],
    [28, 14, -4],
    [-28, -14, -4],
  ]) {
    k.block(x, z, 1.7, 1.7, top, STONE_LIGHT);
  }
  k.slab(24, -15, 9, 1.6, -9, -7.4, STONE_LIGHT).slab(-24, 15, 9, 1.6, -9, -7.4, STONE_LIGHT);
  k.slab(-15, -17, 1.6, 7, -9, -7.4, STONE_LIGHT).slab(15, 17, 1.6, 7, -9, -7.4, STONE_LIGHT);
  for (const [sx, sz] of CORNERS) {
    lamp(k, sx * 8.6, -9, sz * 8.6, AMBER, 0.7);
    lamp(k, sx * 3.4, -9, sz * 13.2, AQUA);
    k.wall(sx * 4.6, sz * 9.5, 1.4, 1.4, 1.2, STONE_DARK);
  }
  k.pickup(0, 1.5, -9).pickup(7.4, 0, -9).pickup(-7.4, 0, -9);
  k.pickup(24, -19, -9).pickup(-24, 19, -9);
  k.pickup(26, -2).pickup(-26, 2).pickup(-4, -29.5).pickup(4, 29.5);
  for (const [x, z] of [
    [8, -29],
    [-8, 28.4],
    [22, -28.6],
    [-14, 28.6],
    [24.5, 3],
    [-24.5, -3],
    [3, -6],
    [-3, 6],
  ]) {
    k.spawn(x, z);
  }
  for (const s of [1, -1]) for (const e of [1, -1]) k.props.push({ kind: "torch", pos: [s * 11, 0, e * 11.2], light: true });
  return k.level("drowned", "The Drowned Temple", "medium", "day", 46);
}

// ---------------- Large: The Coral Lagoon (96 x 96 m) ----------------

// Five islands in 12 m of water. A tunnel runs under the middle one, with a
// sinkhole down into it; a galleon lies on the bottom in the west, only its
// mast above water; coral grows in the east. Piers north and south.
function coralLagoon(): Level {
  const k = new ArenaKit(48, SAND_PALE, ROCK, 6, -12).flood(WATER);
  // The middle island (26 x 26 m) over its tunnel (6 m wide, 5 m high).
  for (const s of [1, -1]) {
    k.block(0, s * 8, 26, 10, 0, GRASS);
    k.slab(s * 7.5, 0, 11, 6, -7, 0, GRASS);
    beach(k, "z", s * 22, s * 13, 0, 10, -5, SAND_PALE); // beaches
    beach(k, "x", s * 21.5, s * 13, s * 8, 8, -5, SAND_PALE);
    k.ladder(s * 2, 0, 2, s > 0 ? FACE["-x"] : FACE["+x"], -2); // out of the sinkhole
    lamp(k, s * 11, -12, s * 2.5, AMBER);
    lamp(k, s * 4, -12, s * -2.5, AMBER);
    k.pickup(s * 7.5, 0, -12);
    k.wall(s * 8, s * 5, 3, 1, 1.2, ROCK);
  }
  // Its hill.
  k.slab(0, -8, 10, 8, 0, 5, ROCK);
  k.rampX(12.8, 5, -8, 3, 0, 5, WOOD);
  k.ladder(-5, -8, 5, FACE["-x"]);
  k.pickup(0, -8, 5);
  k.tree(-9, 8, 1.2).tree(-10.5, -10.5, 1).tree(9.5, 10.5, 1.1);
  // The corner islands, a beach on each.
  for (const [sx, sz] of CORNERS) {
    k.block(sx * 33, sz * 33, 16, 16, 0, GRASS);
    beach(k, "x", sx * 16.5, sx * 25, sz * 29.5, 7, -5, SAND_PALE);
    beach(k, "z", sz * 16.5, sz * 25, sx * 34, 8, -5, SAND_PALE);
    k.tree(sx * 38, sz * 36, 1.2).tree(sx * 29, sz * 38.4, 1);
    k.slab(sx * 37, sz * 29, 3.4, 3.4, 0, 1, ROCK);
    k.pickup(sx * 33, sz * 34);
  }
  // Piers along the north and the south.
  for (const s of [1, -1]) {
    k.slab(0, s * 36, 50, 3, -0.35, 0, WOOD);
    for (const x of [-20, -10, 0, 10, 20]) for (const e of [1, -1]) k.block(x, s * 36 + e * 1.3, 0.5, 0.5, 0.9, WOOD_DARK);
    k.slab(0, s * 40, 9, 5, -0.35, 0, WOOD); // a landing, with crates on it
    k.wall(3, s * 41, 1.5, 1.5, 1.5, WOOD_DARK).wall(-3, s * 40.6, 1.3, 1.3, 1.3, WOOD_DARK);
    k.block(5, s * 34.75, 1.3, 0.5, -0.35, WOOD_DARK); // (something behind it to lean on)
    k.ladder(5, s * 34.5, 2, s > 0 ? FACE["-z"] : FACE["+z"], -2);
    k.pickup(0, s * 40);
  }
  // The galleon: 9 m wide, 24 m long, bow to the north, a hole in its side.
  const [gx, deck] = [-34, -6.4];
  const hull = (x: number, z: number, w: number, d: number, top = deck + 0.9) => k.block(x, z, w, d, top, WOOD_DARK);
  hull(gx - 4.25, 0, 0.5, 18);
  hull(gx + 4.25, -5.75, 0.5, 6.5);
  hull(gx + 4.25, 6, 0.5, 6);
  hull(gx, 9, 9, 0.5, -3.4); // the stern
  for (const s of [1, -1]) {
    // The bow's sides come together.
    k.boxes.push({ pos: [gx + s * 2.2, (k.bed + deck + 0.9) / 2, -11.4], size: [0.5, deck + 0.9 - k.bed, 6.6], color: WOOD_DARK, rot: [0, s * 0.72, 0] });
  }
  k.slab(gx, -5.6, 8, 6.8, deck - 0.4, deck, WOOD).slab(gx, 2.9, 8, 5.2, deck - 0.4, deck, WOOD); // the deck: hatches fore and aft of the mast
  k.slab(gx, 7.1, 8, 3.4, -4, -3.6, WOOD); // the quarterdeck
  k.block(gx, -1, 0.9, 0.9, 4.5, WOOD); // the mainmast
  k.bridge(gx, -2.75, 3.2, 2.6, 4.5, WOOD); // the crow's nest
  k.slab(gx, -1, 7.5, 0.35, 1.6, 1.95, WOOD_DARK, true); // a yard
  k.ladder(gx, -0.55, 6.5, FACE["+z"], -2);
  k.slab(gx + 9, 5, 1, 9, -12, -11, WOOD); // the other mast, on the sand
  lamp(k, gx - 3.4, -12, -3, AMBER);
  lamp(k, gx + 3, -12, 7, AMBER);
  k.pickup(gx, 4, -12).pickup(gx, -5.5, -12).pickup(gx, 3, deck);
  // The reef.
  for (const [x, z, w, d, top, color] of [
    [33, -5, 6, 5, -4.5, CORAL],
    [38, 2, 5, 7, -7, CORAL_VIOLET],
    [30, 5, 4, 4, -2.6, CORAL_VIOLET],
    [26, -2, 3.4, 3.6, -8.4, CORAL],
    [40, -9, 4, 4, -2.8, CORAL],
    [35, 11, 5, 3.4, -5.5, CORAL],
    [24, 12, 3, 3, -7, CORAL_VIOLET],
    [43, 10, 3.6, 4, -4, CORAL_VIOLET],
    [-22, 14, 4, 4, -6, CORAL],
    [-20, -16, 3.6, 4.4, -7.5, CORAL_VIOLET],
    [12, -26, 4, 3.6, -6.5, CORAL],
    [-12, 27, 4.4, 4, -5.5, CORAL_VIOLET],
  ] as [number, number, number, number, number, string][]) {
    k.block(x, z, w, d, top, color);
  }
  k.slab(36, -2, 9, 2.4, -4.2, -3.2, CORAL); // an arch
  lamp(k, 31, -12, 0, AQUA, 0.6);
  lamp(k, 37, -12, 7, AQUA, 0.6);
  lamp(k, 28, -12, -8, AQUA, 0.6);
  k.pickup(33, -5.4, -4.5).pickup(34, 4, -12);
  for (const [x, z] of [
    [9, 7.6],
    [-6, 11],
    [30, 30],
    [-30, -30],
    [36, -36],
    [-36, 36],
    [18, -36],
    [-18, 36],
    [-30, 30],
    [30, -30],
  ]) {
    k.spawn(x, z);
  }
  for (const [sx, sz] of CORNERS) k.props.push({ kind: "torch", pos: [sx * 26.5, 0, sz * 36], light: true });
  return k.level("lagoon", "The Coral Lagoon", "large", "day", 62);
}

export const WATER_ARENAS: Level[] = [sunkenBaths(), drownedTemple(), coralLagoon()];
