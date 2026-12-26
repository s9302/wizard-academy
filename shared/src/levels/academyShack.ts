// The Shrieking Shack, on a hill of its own beyond the castle's cliffs, and the
// tunnel to it from the foot of the Thumping Willow. The hill hangs on to the
// castle's rock by a ridge, and the tunnel runs along inside that. There's no
// other way in: the doors and windows have been boarded up for years.
//
// The hill isn't blocks but a piece of land, like the lake's shores
// (client/src/levels/landforms.ts). The house is plain walls here, with its
// crooked outside over them (models/shack.py has the same measurements).

import type { Vec3 } from "../protocol.ts";
import { CELLAR } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import { bumps, ramp, rolling } from "./noise.ts";
import type { Box, Knoll, Label, PointLightDef, Prop, Zone } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const ROCK = "#6b5a4c";
const BOARDS = "#54402f"; // walls and floors
const OLD_WOOD = "#4a3829";
const PAPER = "#6f7a63"; // what's left on the walls: green once
const UPSTAIRS = "#7a6468"; // and pink

// The house: its middle, half its size (x, z), and its floors.
export const SHACK = { x: -72, z: 83.25, a: 7, b: 6.25, ground: 3, upper: 6.6, top: 9.9, wall: 0.3, hall: -74.35 };
const { x: HX, z: HZ, a: A, b: B, ground: G, upper: U, top: TOP, wall: T, hall: MIDWALL } = SHACK;
// The floor under it, where the tunnel comes out, and the stairs up from there.
export const UNDERCROFT = { at: [-75, -69, 78.9, 87] as Rect, floor: -1, stair: [-70.4, -69, 80, 85.4] as Rect };
// Its own stairs, up the west wall of the hall.
export const FLIGHT: Rect = [-78.7, -77.3, 80, 85.2];
const DOWN: Rect = [UNDERCROFT.stair[0], UNDERCROFT.stair[1], 81.4, 85.4]; // the hole in the floor
const UP: Rect = [FLIGHT[0], FLIGHT[1], 81, 85.2]; // and in the one upstairs

// ---- The tunnel ----

const F = CELLAR;
const L = 0.4; // how thick its walls are
const HIGH = 2.7;
// West from the foot of the willow's ladder, south under the pumpkins, a bend,
// and straight on out under the ridge.
export const BRANCH: [from: number, to: number] = [0.6, 3]; // z: the way in, in the west wall of the willow's tunnel
export const SHACK_WAY: Rect[] = [
  [-76.3, -72.1, BRANCH[0], BRANCH[1]],
  [-79.7, -77.1, BRANCH[0], 22],
  [-76.3, -74.1, 19.4, 22],
  [-73.3, -70.7, 19.4, 58],
];
const RISE: [from: number, to: number] = [58, 74]; // z: from here it climbs

// ---- The hill ----

const RIDGE = 39.5; // z, where the castle's own ground ends
const FENCE = 12.3; // m from the middle of the house
export const HILL = 2.8;
const crest = (z: number): number => -0.1 - 1.9 * ramp(RIDGE, 50, z) + (HILL + 2) * ramp(56, 71, z);
export const KNOLL: Knoll = {
  area: [-104, -38, 38, 113],
  gone: [-75.5, -68, 78.5, 87.5],
  height(x, z, y) {
    const d = Math.hypot(x - HX, z - HZ);
    const ragged = 1.8 * rolling(x / 9, z / 9, 2);
    const neck = z < HZ ? 1 - ramp(4.5, 15, Math.abs(x - HX) + ragged) : 0;
    const k = Math.max(neck, 1 - ramp(13.2, 27, d + ragged * ramp(12, 16, d)));
    const top = crest(z) + 0.14 * bumps(x / 3.1, z / 3.1) * ramp(9.6, 11, d) * ramp(RIDGE, RIDGE + 4, z);
    return y + (top - y) * k;
  },
};
const land = (x: number, z: number): number => KNOLL.height(x, z, HILL); // (up there it's all hill)

export const SHACK_ZONES: Zone[] = [{ min: [HX - A, G - 0.5, HZ - B], max: [HX + A, TOP, HZ + B] }]; // (for the map of secrets)

export function shack(boxes: Box[], props: Prop[]): { labels: Label[]; lights: PointLightDef[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const light = (pos: Vec3, color: string, intensity: number, distance: number) => lights.push({ pos, color, intensity, distance });

  // ---- The tunnel, as low and dark as the other one ----
  type Hole = [side: "n" | "s" | "e" | "w", from: number, to: number];
  const dig = ([x0, x1, z0, z1]: Rect, holes: Hole[]) => {
    const at = (side: Hole[0]): Rect[] => holes.filter((h) => h[0] === side).map(([, a, b]) => [a, b, F, F + HIGH]);
    m.box(x0 - L, x1 + L, F - 0.4, F, z0 - L, z1 + L, ROCK);
    m.box(x0 - L, x1 + L, F + HIGH, F + HIGH + 0.5, z0 - L, z1 + L, ROCK);
    m.wallX(z0 - L, z0, x0 - L, x1 + L, F, F + HIGH, ROCK, at("n"));
    m.wallX(z1, z1 + L, x0 - L, x1 + L, F, F + HIGH, ROCK, at("s"));
    m.wallZ(x0 - L, x0, z0, z1, F, F + HIGH, ROCK, at("w"));
    m.wallZ(x1, x1 + L, z0, z1, F, F + HIGH, ROCK, at("e"));
  };
  const [w1, w2, w3, w4] = SHACK_WAY;
  dig(w1, [["e", w1[2], w1[3]], ["w", w1[2], w1[3]]]);
  dig(w2, [["e", w1[2], w1[3]], ["e", w3[2], w3[3]]]);
  dig(w3, [["e", w3[2], w3[3]], ["w", w3[2], w3[3]]]);
  dig(w4, [["w", w3[2], w3[3]], ["s", w4[0], w4[1]]]);
  // Up, in steps somebody cut long ago.
  const [tx0, tx1] = w4;
  const C = UNDERCROFT.floor;
  m.steps((tx0 + tx1) / 2, RISE[0], 0, 1, RISE[1] - RISE[0], tx1 - tx0, F, C, 28, ROCK, 0.5);
  const parts = 7;
  for (let i = 0; i < parts; i++) {
    const [a, b] = [i, i + 1].map((k) => RISE[0] + ((RISE[1] - RISE[0]) * k) / parts);
    const [y0, y1] = [i, i + 1].map((k) => F + ((C - F) * k) / parts);
    m.box(tx0 - L, tx1 + L, y1 + 2.7, y1 + 2.95, a - (i ? 0 : -L), b + 0.02, ROCK);
    for (const [p, q] of [[tx0 - L, tx0], [tx1, tx1 + L]]) m.box(p, q, y0 - 0.4, y1 + 2.75, i ? a : a + L, b, ROCK);
  }
  // (Over the way in, where its ceiling's lower than the tunnel's.)
  const Z = UNDERCROFT.at;
  m.box(tx0 - L, tx1 + L, C - 0.4, C, RISE[1], Z[2] - L, ROCK);
  m.box(tx0 - L, tx1 + L, C + 2.4, C + 2.95, RISE[1], Z[2] - L, ROCK);
  for (const [p, q] of [[tx0 - L, tx0], [tx1, tx1 + L]]) m.box(p, q, C, C + 2.45, RISE[1], Z[2] - L, ROCK);
  // Props of old timber, roots, stones, and what glows by itself.
  const frame = (z: number, y: number, high: number) => {
    for (const x of [tx0 + 0.1, tx1 - 0.1]) m.box(x - 0.1, x + 0.1, y, y + high, z - 0.1, z + 0.1, OLD_WOOD);
    m.box(tx0, tx1, y + high - 0.2, y + high, z - 0.12, z + 0.12, OLD_WOOD);
  };
  for (const z of [26, 32.5, 39, 45.5, 52]) frame(z, F, HIGH);
  frame(76.6, C, 2.4);
  const crystal = (x: number, y: number, z: number, scale: number, color: string) => props.push({ kind: "crystal", pos: [x, y, z], scale, color });
  for (const [x, z, s, c] of [[-74.6, 0.8, 0.45, "#9adf7a"], [-79.4, 6.4, 0.5, "#6fd0ff"], [-77.4, 14.2, 0.45, "#c58fff"], [-73, 29, 0.5, "#6fd0ff"], [-71, 42, 0.45, "#9adf7a"], [-73, 55, 0.5, "#6fd0ff"]] as [number, number, number, string][]) crystal(x, F, z, s, c);
  for (const [x, z, s] of [[-77.4, 9.6, 0.4], [-79.3, 17.5, 0.45], [-71.1, 35.6, 0.4], [-73, 48.7, 0.35], [-71, 56.4, 0.4]]) props.push({ kind: "rock", pos: [x, F, z], scale: s });
  for (const [x, z] of [[-79.4, 11.3], [-74.9, 21.7], [-71, 30.4], [-73, 37]]) kit.in("toadstool", x, F, z, x, { scale: 0.9, color: "#6fd0ff" });
  for (const [x, z, yaw] of [[-77.15, 7.6, W], [-73.25, 24, E], [-70.75, 48.8, W]] as [number, number, number][]) props.push({ kind: "sconce", pos: [x, F + 1.9, z], yaw, light: false });
  for (const [x, y, z] of [[-74.4, F, 1.8], [-78.4, F, 8], [-77.6, F, 19.6], [-72, F, 25.4], [-72, F, 37], [-72, F, 48.6], [-72, -3.4, 64]]) light([x, y + 1.9, z], "#ffb36a", 9, 11);
  labels.push({ pos: [-70.5, F + 1.85, BRANCH[0] - 1.1], yaw: E, title: "To the Shack", subtitle: "Nobody has come back to complain", color: "#c9a77a", near: 7, width: 1.3 });

  // ---- Under the house ----
  {
    const [x0, x1, z0, z1] = Z;
    const low = G - 0.4;
    m.box(x0 - L, x1 + L, C - 0.4, C, z0 - L, z1 + L, ROCK);
    m.wallX(z0 - L, z0, x0 - L, x1 + L, C, low, ROCK, [[tx0, tx1, C, C + 2.4]]);
    m.wallX(z1, z1 + L, x0 - L, x1 + L, C, low, ROCK);
    m.wallZ(x0 - L, x0, z0, z1, C, low, ROCK);
    m.wallZ(x1, x1 + L, z0, z1, C, low, ROCK);
    const [s0, s1, a, b] = UNDERCROFT.stair;
    m.steps((s0 + s1) / 2, a, 0, 1, b - a, s1 - s0, C, G, 20, OLD_WOOD, 0.35);
    m.box(s0 - 0.08, s0, C, C + 0.4, a, a + 0.5, OLD_WOOD);
    for (const x of [-73.2, -71.1]) m.box(x - 0.13, x + 0.13, C, low, 83.4, 83.66, OLD_WOOD);
    m.box(x0, x1 - 1.45, low - 0.22, low, 83.4, 83.66, OLD_WOOD);
    kit.in("shackRubble1", -74, C, 81, 0.6);
    m.box(-74.8, -74, C, C + 0.5, 85.5, 86.3, OLD_WOOD);
    kit.in("cask", -73.1, C, 86.2, 1);
    kit.solid([-73.1, C + 0.85, 86.2], [1.4, 1.7, 1.4]);
    kit.in("web1", -74.4, C + 1.5, 79.3, 0.75, { scale: 0.45 });
    props.push({ kind: "candle", pos: [-74.4, C + 0.55, 85.9], scale: 1.5 });
    light([-73.8, C + 1.7, 84.6], "#ffb36a", 10, 9);
  }

  // ---- The house: floors and walls ----
  // Openings on a wall: [along, along, up, up] in the world. (models/shack.py)
  const hole = (mid: number, at: number, sill: number, w: number, h: number): Rect => [mid + at - w / 2, mid + at + w / 2, G + sill, G + sill + h];
  const [X0, X1, Z0, Z1] = [HX - A, HX + A, HZ - B, HZ + B];
  const door = hole(HX, -4.5, 0, 1.2, 2.3);
  const north = [door, hole(HX, 1.5, 0.9, 1.5, 1.5), hole(HX, 5, 0.9, 1.3, 1.5), hole(HX, -4.5, 4.5, 1.1, 1.5), hole(HX, 1.2, 4.4, 1.9, 1.8), hole(HX, 5, 4.5, 1.1, 1.5)];
  const south = [hole(HX, -4.5, 0, 1.4, 2.4), hole(HX, 2, 0.9, 1.6, 1.5), hole(HX, -3.4, 4.5, 1.1, 1.5), hole(HX, 3.6, 4.5, 1.3, 1.5)];
  const east = [hole(HZ, -3.4, 4.5, 1.2, 1.5), hole(HZ, 3.4, 4.5, 1.2, 1.5)];
  const west = [hole(HZ, -4.2, 0.9, 1.2, 1.5), hole(HZ, 3.2, 4.5, 1.2, 1.5)];
  // What it stands on.
  m.wallX(Z0, Z0 + 0.6, X0, X1, 1.6, G - 0.4, ROCK, [[tx0 - L, tx1 + L, 0, 1.7]]);
  m.wallX(Z1 - 0.6, Z1, X0, X1, 1.6, G - 0.4, ROCK);
  m.wallZ(X0, X0 + 0.6, Z0, Z1, 1.6, G - 0.4, ROCK);
  m.wallZ(X1 - 0.6, X1, Z0, Z1, 1.6, G - 0.4, ROCK);
  m.slab(G - 0.4, G, X0, X1, Z0, Z1, BOARDS, [DOWN]);
  m.slab(U - 0.35, U, X0 + T, X1 - T, Z0 + T, Z1 - T, BOARDS, [UP]);
  m.slab(TOP, TOP + 0.2, X0, X1, Z0, Z1, OLD_WOOD);
  m.wallX(Z0, Z0 + T, X0, X1, G, TOP, BOARDS, north);
  m.wallX(Z1 - T, Z1, X0, X1, G, TOP, BOARDS, south);
  m.wallZ(X0, X0 + T, Z0 + T, Z1 - T, G, TOP, BOARDS, west);
  m.wallZ(X1 - T, X1, Z0 + T, Z1 - T, G, TOP, BOARDS, east);
  // The hall's inner wall, with a doorway on either floor.
  const way: Rect = [86.1, 87.7, 0, 0];
  m.wallZ(MIDWALL, MIDWALL + T, Z0 + T, Z1 - T, G, U - 0.35, BOARDS, [[way[0], way[1], G, G + 2.4]]);
  m.wallZ(MIDWALL, MIDWALL + T, Z0 + T, Z1 - T, U, TOP, BOARDS, [[way[0], way[1], U, U + 2.4]]);
  // The boards over the openings (all but one, and the back door) keep you in.
  for (const [a, b, y0, y1] of north) if (y0 !== G + 4.4) kit.solid([(a + b) / 2, (y0 + y1) / 2, Z0 - 0.05], [b - a, y1 - y0, 0.3]);
  for (const [a, b, y0, y1] of south.slice(1)) kit.solid([(a + b) / 2, (y0 + y1) / 2, Z1 + 0.05], [b - a, y1 - y0, 0.3]);
  for (const [a, b, y0, y1] of west) kit.solid([X0 - 0.05, (y0 + y1) / 2, (a + b) / 2], [0.3, y1 - y0, b - a]);
  for (const [a, b, y0, y1] of east) kit.solid([X1 + 0.05, (y0 + y1) / 2, (a + b) / 2], [0.3, y1 - y0, b - a]);
  kit.put("shackShell", HX, G, HZ);
  kit.put("shackRoof", HX, G, HZ);
  // The roof, for anyone on a broom.
  {
    const [rise, run] = [8.6, A + 0.75];
    const tilt = Math.atan2(rise, run);
    for (const s of [-1, 1]) boxes.push({ pos: [HX + s * (run / 2) + 0.3, TOP - 0.1 + rise / 2, HZ], size: [Math.hypot(rise, run), 0.3, B * 2 + 1.4], color: "#000000", rot: [0, 0, -s * tilt], invisible: true });
    kit.solid([HX + 5.4, G + 11.4, HZ + 0.5], [1.2, 7.6, 1]);
  }
  // Up the stairs. One of them has given up its railing.
  {
    const [x0, x1, a, b] = FLIGHT;
    m.steps((x0 + x1) / 2, a, 0, 1, b - a, x1 - x0, G, U, 18, OLD_WOOD, 0.35);
    const slope = Math.atan2(U - G, b - a);
    const rail = (z0: number, z1: number) => {
      const y = (z: number) => G + ((U - G) * (z - a)) / (b - a) + 0.95;
      boxes.push({ pos: [x1 - 0.05, (y(z0) + y(z1)) / 2, (z0 + z1) / 2], size: [0.08, 0.09, (z1 - z0) / Math.cos(slope)], color: OLD_WOOD, rot: [-slope, 0, 0] });
    };
    rail(a + 0.1, a + 2.5);
    rail(a + 3.7, b);
    for (let i = 0; i < 12; i++) {
      if (i === 6 || i === 7 || i === 9) continue;
      const z = a + 0.2 + i * 0.44;
      const y = G + ((U - G) * (z - a)) / (b - a);
      m.box(x1 - 0.08, x1 - 0.03, y - 0.1, y + 0.95, z - 0.025, z + 0.025, OLD_WOOD);
    }
    kit.solid([x1 - 0.03, U + 0.5, (UP[2] + UP[3]) / 2], [0.1, 1, UP[3] - UP[2]]);
    kit.solid([(x0 + x1) / 2, U + 0.5, UP[2]], [x1 - x0, 1, 0.1]);
  }
  // Railings round both holes in the floors.
  const railing = (x0: number, z0: number, x1: number, z1: number, y: number, gone: number[] = []) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / 0.45);
    for (let i = 0; i <= n; i++) {
      if (gone.includes(i)) continue;
      const [x, z] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
      const w = i % n ? 0.025 : 0.05;
      m.box(x - w, x + w, y, y + 1, z - w, z + w, OLD_WOOD);
    }
    m.box(Math.min(x0, x1) - 0.05, Math.max(x0, x1) + 0.05, y + 0.95, y + 1.03, Math.min(z0, z1) - 0.05, Math.max(z0, z1) + 0.05, OLD_WOOD);
    kit.solid([(x0 + x1) / 2, y + 0.5, (z0 + z1) / 2], [Math.abs(x1 - x0) + 0.1, 1, Math.abs(z1 - z0) + 0.1]);
  };
  railing(DOWN[0] - 0.06, DOWN[2], DOWN[0] - 0.06, DOWN[3], G, [3, 4, 7]);
  railing(DOWN[1] + 0.06, DOWN[2], DOWN[1] + 0.06, DOWN[3], G, [2]);
  railing(DOWN[0], DOWN[2] - 0.06, DOWN[1], DOWN[2] - 0.06, G);
  railing(UP[1] + 0.06, UP[2], UP[1] + 0.06, UP[3], U, [5, 6]);
  railing(UP[0], UP[2] - 0.06, UP[1], UP[2] - 0.06, U, [1]);
  // Beams under both ceilings.
  for (const [y, xs] of [[U - 0.35, [-71.6, -68.4]], [TOP, [-72.6, -69.6, -66.8]]] as [number, number[]][]) for (const x of xs) m.box(x - 0.11, x + 0.11, y - 0.24, y, Z0 + T, Z1 - T, OLD_WOOD);

  // The shed against its east wall.
  kit.solid([X1 + 1.1, G + 0.9, HZ - 3.2], [2.2, 2.8, 4.5]);

  // ---- What's left of the wallpaper ----
  // (In strips: the rest of it hangs off or is gone.)
  const strips = (y: number, top: number, color: string, list: [x: number, z: number, yaw: number, wide: number, from: number][]) => {
    for (const [i, [x, z, yaw, wide, from]] of list.entries()) kit.in(`tornPaper${1 + (i % 2)}`, x, y + from, z, yaw, { stretch: [wide, top - y - from, 1], color });
  };
  const [ex, sz, nz, px] = [X1 - T - 0.005, Z1 - T - 0.005, Z0 + T + 0.005, MIDWALL + T + 0.005];
  strips(G, U - 0.35, PAPER, [[ex, 78.6, W, 1.9, 0.2], [ex, 80.4, W, 1.2, 1.1], [ex, 87, W, 2.1, 0.4], [-66.2, sz, N, 1.4, 0.3], [-68, sz, N, 0.9, 1.5], [-73, sz, N, 1.6, 0.2], [-72.7, nz, S, 1.5, 0.25], [px, 78.7, E, 2.2, 0.15], [px, 81.2, E, 1.5, 0.9], [px, 84.4, E, 1.8, 0.3]]);
  strips(U, TOP, UPSTAIRS, [[ex, 77.9, W, 0.9, 0.3], [ex, 82.6, W, 2.4, 0.2], [ex, 84.9, W, 1.3, 1.3], [-66.1, sz, N, 1.3, 0.4], [-71.6, sz, N, 2.4, 0.2], [-72.8, nz, S, 1.6, 0.9], [-68.6, nz, S, 1.1, 0.2], [px, 79, E, 2.6, 0.3], [px, 82.4, E, 1.6, 1.2]]);
  strips(G, U - 0.35, PAPER, [[MIDWALL - 0.005, 79.4, W, 2.4, 0.4], [MIDWALL - 0.005, 83.6, W, 1.5, 0.9]]);

  // ---- Downstairs ----
  // A parlour, before somebody was shut up in it every full moon.
  {
    const y = G;
    // (The fire's been out for a long time.)
    kit.put("fireplace", X1 - T, y, 83.4, W, { stretch: [0.5, 0.48, 0.75], inside: true });
    kit.solid([X1 - T - 0.4, y + 1.6, 83.4], [0.8, 3.2, 2.1]);
    props.push({ kind: "candle", pos: [X1 - T - 0.62, y + 1.04, 82.7], scale: 1.3 }, { kind: "candle", pos: [X1 - T - 0.62, y + 1.04, 84.05], scale: 1 });
    light([-66.7, y + 1.7, 83.4], "#ffb36a", 12, 8);
    kit.in("shackPiano", MIDWALL + T, y, 82.6, E);
    kit.solid([MIDWALL + T + 0.3, y + 0.64, 82.6], [0.62, 1.28, 1.66]);
    props.push({ kind: "candle", pos: [MIDWALL + T + 0.2, y + 1.33, 82.1], scale: 1.4 });
    light([-73, y + 1.9, 82.2], "#ffb36a", 9, 7);
    kit.in("sofa", -70, y, 78.4, 0.24, { color: "#5a4a44", stretch: [0.72, 0.92, 1] });
    kit.solid([-70, y + 0.4, 78.4], [2.3, 0.8, 1], 0.24);
    kit.in("armchair", -66.6, y, 86.4, -2.3, { color: "#4f5a48" });
    kit.solid([-66.6, y + 0.4, 86.4], [1.05, 0.8, 0.95], -2.3);
    kit.in("brokenChair", -72.4, y, 79.9, 0.9);
    kit.in("brokenChair", -67.4, y, 79.9, 2.8);
    kit.in("brokenChair", -76.2, y, 88.2, 4.2);
    kit.in("shackRubble1", -66.7, y, 78.3, 1.1);
    kit.in("shackRubble2", -71.7, y, 87.6, 0.3);
    kit.in("shackRubble1", -76.2, y, 78.4, 2.1);
    // Somebody was here. Something was.
    for (const [x, h, z, yaw, k] of [[ex, 1.75, 86.4, W, 1.3], [px, 2, 85.1, E, 1.2], [-69.1, 1.6, sz, N, 1.4], [MIDWALL - 0.005, 1.7, 81.4, W, 1.5]] as [number, number, number, number, number][]) kit.in("clawMarks", x, y + h, z, yaw, { scale: k });
    for (const [x, h, z, yaw, k] of [[-65.8, 2.5, 77.8, -0.75, 0.5], [-73.5, 2.6, 88.6, 2.4, 0.45], [-78.2, 2.7, 77.9, 0.75, 0.5]]) kit.in("web2", x, y + h, z, yaw, { scale: k });
    light([-76.2, y + 2.4, 84.4], "#a9bcd2", 15, 11);
    labels.push({ pos: [-75.12, y + 1.75, Z0 + T + 0.6], yaw: S, title: "The Shrieking Shack", subtitle: "The most haunted house in Britain. Or so they were told.", color: "#b9a88a", near: 9, width: 1.1 });
  }

  // ---- Upstairs ----
  // One room, and in it the only thing in the house that was ever beautiful.
  {
    const y = U;
    kit.in("shackBed", -67.1, y, 85.7, Math.PI, { color: "#6a3440" });
    kit.solid([-67.1, y + 0.4, 85.7], [2.5, 0.8, 2.1]);
    kit.solid([X1 - T - 0.6, y + 1.4, 85.7], [0.12, 1.4, 2.1]);
    kit.in("wardrobe", -73.6, y, 80.2, E, { color: "#4a3a34" });
    kit.solid([-73.6, y + 1.3, 80.2], [0.7, 2.6, 1.7]);
    kit.in("trunk", -66.4, y, 79.2, 1.9);
    kit.solid([-66.4, y + 0.3, 79.2], [0.75, 0.6, 1.1]);
    kit.in("brokenChair", -69.6, y, 79.4, 1.7);
    kit.in("shackRubble2", -72.4, y, 84.2, 0.8);
    kit.in("shackRubble1", -67.6, y, 81.6, 2.6);
    kit.in("shackRubble2", -76, y, 78.6, 1.9);
    for (const [x, h, z, yaw, k] of [[ex, 1.9, 82.2, W, 1.7], [px, 1.8, 84.8, E, 1.6], [-70.4, 1.7, sz, N, 1.5], [-74.6, 1.8, 84.2, W, 1.2]] as [number, number, number, number, number][]) kit.in("clawMarks", x, y + h, z, yaw, { scale: k });
    for (const [x, h, z, yaw, k] of [[-65.8, 2.6, 88.7, -2.4, 0.55], [-73.5, 2.6, 77.8, 0.75, 0.5], [-78.2, 2.6, 88.6, 2.4, 0.5]]) kit.in("web1", x, y + h, z, yaw, { scale: k });
    // A candle in the window that's open: you can see it from the castle.
    props.push({ kind: "candle", pos: [-71.6, y + 0.8, Z0 + 0.14], scale: 1.8 }, { kind: "candle", pos: [-66.4, y + 0.64, 79], scale: 1.4 });
    light([-71.2, y + 1.6, 78], "#ffb36a", 13, 9);
    light([-68.8, y + 2.2, 84.4], "#c9b8d8", 12, 9);
    light([-76.6, y + 2.2, 86.6], "#a9bcd2", 13, 10);
  }

  // ---- The yard ----
  // Out by the back door, and no further: the fence is higher than it looks.
  {
    m.box(HX - 4.5 - 0.9, HX - 4.5 + 0.9, HILL - 0.4, HILL + 0.1, Z1, Z1 + 0.6, ROCK);
    const n = 38;
    const post = (i: number): [number, number] => [HX + Math.cos((i / n) * 2 * Math.PI) * FENCE, HZ + Math.sin((i / n) * 2 * Math.PI) * FENCE];
    for (let i = 0; i < n; i++) {
      const [[ax, az], [bx, bz]] = [post(i), post(i + 1)];
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      const yaw = Math.atan2(-(bz - az), bx - ax);
      if (i !== 9) kit.put(`shackFence${1 + (i % 2)}`, x, land(x, z), z, yaw + (i % 3 === 0 ? 0.05 : 0));
      boxes.push({ pos: [x, HILL + 3, z], size: [2.1, 7, 0.3], color: "#000000", rot: [0, yaw, 0], clear: true });
    }
    const grow = (name: string, x: number, z: number, scale: number, r = 0) => {
      kit.put(name, x, land(x, z) - 0.1, z, x * 3.1, { scale });
      if (r) kit.solid([x, HILL + 2, z], [r * 2, 4, r * 2]);
    };
    grow("snag1", -81.6, 88.6, 0.62, 0.3);
    grow("snag2", -64.4, 75, 0.7, 0.32);
    grow("snag3", -65.4, 92.4, 0.55, 0.28);
    // (Outside the fence, where the hill begins to fall away.)
    for (const [x, z, s] of [[-86.6, 78, 0.8], [-58, 88.5, 0.75], [-76, 97.4, 0.7]]) kit.put(`snag${1 + (Math.round(-x) % 3)}`, x, KNOLL.height(x, z, -8) - 0.3, z, x, { scale: s });
    for (const [x, z, s] of [[-80.4, 80.5, 1.4], [-80.7, 85, 1.1], [-63.8, 86.7, 1.5], [-62.2, 80.4, 1.2], [-70.2, 92.6, 1.5], [-74, 93.6, 1.2], [-79.6, 91.8, 1.4], [-66.6, 73.6, 1.3], [-75.6, 73.2, 1.2], [-61.6, 83.6, 1.4]]) grow("fern", x, z, s);
    for (const [x, z, k] of [[-81.9, 83.2, 0.8], [-68, 93.9, 0.9], [-62.6, 90, 0.7], [-70.2, 73.2, 0.7]]) props.push({ kind: "bush", pos: [x, land(x, z) - 0.1, z], scale: k, color: "#5a6a3e" });
    kit.put("shackRubble1", -78.4, land(-78.4, 91) + 0.02, 91, 2);
    labels.push({ pos: [-73.6, HILL, 91.4], yaw: S, stands: true, title: "Keep Out", subtitle: "By order of the village council. The noises are not our fault.", color: "#b9a88a", near: 12 });
  }
  return { labels, lights };
}
