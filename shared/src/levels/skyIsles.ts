// The Broken Skies: an arena made for flying (Level.air). There's no ground,
// only clouds far below: isles at every height, spires that hang in the air,
// golden rings to shoot through, and a keep with an open shaft up its middle.
// Nothing is joined to anything else, so the way round it is on a broom. Get
// off on an isle and there's cover to fight from.
//
// Heights are where you stand, as in arenaKit.ts, but from the middle of the
// sky: the lowest isle is at 0, the clouds at LOW.

import { ArenaKit } from "./arenaKit.ts";
import type { Level } from "./types.ts";

const GRASS = "#6fae5c";
const STONE = "#8d8aa6";
const STONE_LIGHT = "#a5a2bb";
const STONE_DARK = "#6c6889";
const ROCK = "#8f7f86";
const ROOF = "#7a8fa8";
const WOOD = "#a8744f";
const GOLD = "#e8c547";

const HALF = 56;
const LOW = -20; // the clouds: fall this far and you're out of the sky
const TOP = 62; // as high as a broom goes

function brokenSkies(): Level {
  const k = new ArenaKit(HALF, GRASS, STONE);
  k.boxes.length = 0; // (no floor and no walls: the sky's edge is only seen from close by)
  for (const [x, z, w, d] of [[0, -HALF, HALF * 2, 1], [0, HALF, HALF * 2, 1], [-HALF, 0, 1, HALF * 2], [HALF, 0, 1, HALF * 2]]) {
    k.boxes.push({ pos: [x, (LOW - 4 + TOP + 20) / 2, z], size: [w, TOP + 24 - LOW, d], color: STONE, clear: true });
  }

  // An isle: its top at y. dress.ts hangs a tapering rock under it, which is only
  // drawn: here people fly down there, so blocks nobody sees make it solid.
  const isle = (x: number, z: number, w: number, d: number, y: number, color = GRASS, thick = 2.2) => {
    k.slab(x, z, w, d, y - thick, y, color);
    const deep = Math.min(4.5, 0.32 * Math.min(w, d) + 0.12 * Math.max(w, d));
    for (const [from, to, wide] of [[0, 0.45, 0.76], [0.45, 0.85, 0.46]]) {
      k.boxes.push({ pos: [x, y - thick - ((from + to) / 2) * deep, z], size: [w * wide, (to - from) * deep, d * wide], color, invisible: true });
    }
  };
  // Something standing on one.
  const post = (x: number, z: number, w: number, d: number, y: number, h: number, color = STONE) => k.slab(x, z, w, d, y, y + h, color);

  // A golden ring to fly through, with something to pick up in the middle.
  // along: the way you fly through it.
  const ring = (x: number, y: number, z: number, r: number, along: "x" | "z") => {
    const n = Math.ceil((2 * Math.PI * r) / 1.42);
    const long = 2 * r * Math.tan(Math.PI / n) + 0.1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
      k.boxes.push(
        along === "z"
          ? { pos: [x + c, y + s, z], size: [0.5, long, 0.7], color: GOLD, rot: [0, 0, a], overhead: true }
          : { pos: [x, y + s, z + c], size: [0.7, long, 0.5], color: GOLD, rot: [-a, 0, 0], overhead: true },
      );
    }
    k.pickups.push([x, y, z]);
  };

  // A spire hanging in the air, with a flat head you can land on.
  const spire = (x: number, z: number, y: number, long: number, wide = 2.4) => {
    k.slab(x, z, wide, wide, y - long, y - 0.6, ROCK);
    k.slab(x, z, wide + 2.4, wide + 2.4, y - 0.6, y, STONE_LIGHT);
  };

  // ---- The keep, in the middle ----
  // Four piers on a big isle, and two floors round an open shaft: in at the
  // sides, up through the middle, out at the top.
  const K = 20;
  isle(0, 0, 28, 28, K, GRASS, 3);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      post(sx * 7.5, sz * 7.5, 3, 3, K, 24, STONE);
      k.tree(sx * 12, sz * 11, 0.9, K);
    }
  }
  for (const [y, hole] of [[K + 11, 4], [K + 24.6, 5]] as const) {
    const w = 9.5 - hole;
    for (const s of [-1, 1]) {
      k.slab(0, s * (hole + w / 2), 19, w, y - 0.6, y, STONE_LIGHT);
      k.slab(s * (hole + w / 2), 0, w, hole * 2, y - 0.6, y, STONE_LIGHT);
      // Low walls to hide behind.
      k.wall(s * 6, s * 9.1, 5, 0.6, 1.2, STONE_DARK, y).wall(-s * 9.1, s * 4, 0.6, 5, 1.2, STONE_DARK, y);
    }
  }
  for (const s of [-1, 1]) k.wall(s * 4.5, -s * 2, 0.7, 4, 1.3, STONE_DARK, K).wall(s * 1, s * 12, 5, 0.7, 1.3, STONE_DARK, K);
  k.pickup(0, 0, K).pickup(7.5, 0, K + 11).pickup(-7.5, 0, K + 24.6);
  k.pickups.push([0, K + 16, 0]);

  // ---- Four great isles ----
  // North, low: a hall without a roof, a gap in every wall.
  const N = 9;
  isle(0, -40, 24, 18, N);
  for (const s of [-1, 1]) {
    post(s * 6.5, -46, 7, 1, N, 6).wall(s * 7, -34, 6, 1, 4.5, STONE, N);
    post(s * 9.5, -43.6, 1, 4, N, 6).wall(s * 9.5, -36, 1, 3, 3, STONE, N);
  }
  k.wall(0, -40, 3, 1.2, 1.3, STONE_DARK, N);
  k.pickup(0, -43, N).pickup(6, -38, N);
  // East, high: a grove.
  const E = 32;
  isle(41, 0, 18, 24, E);
  k.tree(37, -7, 1.2, E).tree(45, -3, 1.4, E).tree(38, 4, 1, E).tree(46, 8, 1.2, E);
  k.wall(41, -10, 2.5, 2, 1.7, ROCK, E).wall(43, 3, 2, 2.4, 1.4, ROCK, E).wall(36, 9.5, 2.4, 2, 1.6, ROCK, E);
  k.pickup(41, -5, E).pickup(42, 9.5, E);
  // South: a colonnade with a roof on it.
  const S = 26;
  isle(0, 41, 26, 16, S);
  for (const x of [-9, -3, 3, 9]) for (const z of [36.5, 45.5]) post(x, z, 1.1, 1.1, S, 5.4, STONE_LIGHT);
  k.slab(0, 41, 21, 11.5, S + 5.4, S + 6.2, ROOF);
  k.wall(-6, 41, 0.8, 4, 1.2, STONE_DARK, S).wall(6, 41, 0.8, 4, 1.2, STONE_DARK, S);
  k.pickup(0, 41, S + 6.2);
  k.pickups.push([0, S + 1.2, 41]);
  // West, lowest but one: standing stones.
  const W = 3;
  isle(-41, 0, 18, 24, W);
  for (const [x, z, h] of [[-46, -8, 7], [-38, -9, 5], [-35, -2, 8], [-36, 7, 6], [-43, 9, 9], [-47, 2, 5]]) post(x, z, 1.8, 1.8, W, h, STONE_DARK);
  k.wall(-41, 0, 3, 2.2, 1.2, ROCK, W);
  k.pickup(-41, 4, W).pickup(-41, -5, W);

  // ---- Corner isles, each with a watchtower you can fly in and out of ----
  for (const [x, z, y] of [[37, -37, 44], [-37, 37, 38], [37, 37, 12], [-37, -37, 24]]) {
    isle(x, z, 14, 14, y);
    const [sx, sz] = [Math.sign(x), Math.sign(z)];
    const [tx, tz] = [x + sx * 2.5, z + sz * 2.5];
    for (const a of [-1, 1]) for (const b of [-1, 1]) post(tx + a * 3, tz + b * 3, 1, 1, y, 6, STONE);
    k.slab(tx, tz, 8, 8, y + 6, y + 6.6, WOOD);
    k.wall(tx, tz - sz * 3.7, 6, 0.6, 1.1, STONE_DARK, y + 6.6).wall(tx - sx * 3.7, tz, 0.6, 5, 1.1, STONE_DARK, y + 6.6);
    k.wall(x - sx * 3, z + sz * 4, 0.7, 3.5, 1.3, STONE_DARK, y);
    k.pickup(tx, tz, y + 6.6);
    k.spawn(x - sx * 4.5, z - sz * 1, y);
  }

  // ---- Between them: spires, and slabs with a bit of wall ----
  spire(21, -20, 31, 24);
  spire(-21, 21, 15, 24);
  spire(-20, -21, 40, 26);
  spire(20, 22, 38, 22);
  spire(48, -20, 22, 20, 2);
  spire(-49, 20, 24, 22, 2);
  spire(19, -48, 24, 24, 2);
  spire(-19, 49, 12, 22, 2);
  for (const [x, z, y, turn] of [
    [23, 0, 12, 0], [-23, 0, 34, 0], [0, 23, 8, 1], [0, -23, 33, 1],
    [30, -14, 4, 1], [-31, 14, 48, 1], [14, 30, 48, 0], [-14, -32, 1, 0],
    [48, 22, 24, 0], [-49, -20, 40, 0], [22, 49, 34, 1], [-20, -49, 14, 1],
  ]) {
    isle(x, z, 6, 6, y, STONE_LIGHT, 1);
    if (turn) k.wall(x, z + 2, 4, 0.7, 1.3, STONE_DARK, y).wall(x - 2, z - 1.5, 0.7, 2.4, 2.2, STONE_DARK, y);
    else k.wall(x + 2, z, 0.7, 4, 1.3, STONE_DARK, y).wall(x - 1.5, z - 2, 2.4, 0.7, 2.2, STONE_DARK, y);
  }

  // ---- The rings ----
  ring(27, 23, 10, 5, "x");
  ring(-28, 19, -9, 5, "x");
  ring(-9, 43, 27, 4.5, "z");
  ring(10, 17, -25, 5, "z");
  ring(28, 50, -8, 4.5, "x");
  ring(-27, 3, 27, 4.5, "z");

  // Everyone starts somewhere open: on the isles (the corners' are above).
  k.spawn(-2, -48, N).spawn(3, -36.5, N);
  k.spawn(34, 1, E).spawn(48, -10, E);
  k.spawn(-11.6, 47, S).spawn(11.6, 35, S);
  k.spawn(-44, -4, W).spawn(-40, 10.5, W);
  k.spawn(12, 0, K).spawn(-12, 0, K);

  const level = k.level("brokenskies", "The Broken Skies (all on brooms)", "large", "day", 66);
  return { ...level, killY: LOW - 25, air: { low: LOW, top: TOP } };
}

export const brokenskies = brokenSkies();
