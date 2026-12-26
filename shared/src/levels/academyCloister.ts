// The Cloister: vaulted walks round a garden on the lawn east of the court,
// and the rooms round it. A stair tower on its north side, and from there a
// covered wooden bridge back to the Schoolroom Wing.
//
//                 west range             south range
//   ground        Mr. Filch's office,    the Duelling Club
//                 the Trophy Room
//   upstairs      Umbridge's office,     Slughorn's rooms, and at the end of
//                 Lockhart's office      the Forbidden Corridor... a door
//
// The Headmaster's tower at its corner is academyHead.ts, what's under the
// trapdoor academyUnder.ts, and what's in the rooms academyCloisterRooms.ts.

import { cloisterRooms } from "./academyCloisterRooms.ts";
import { CLOISTER, CLOISTER_STAIR, COVERED, HEAD, L1, TRAP } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Door, Label, PointLightDef, Prop, Station } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const WALL = "#857f99";
const STONE = "#8d8aa6";
const FLAGS = "#9c9384";
const PLUM = "#4a2a9e";
const SLAB = 0.5;
const BAY = 2.93; // (models/cloister.py)

const C = CLOISTER;
const T = C.wall;
const [GX0, GX1, GZ0, GZ1] = C.garth;
const X0 = C.x0 - T; // its outer faces
const X1 = C.x1 + T;
const Z1 = C.z1 + T;
const NW = C.z0 - 0.5; // the outer face of its north wall
// The doors: where, and how wide (half).
export const DOORS = {
  filch: 8.6, trophies: 17.3, umbridge: 10, lockhart: 18.6, // z, in the west range's wall
  duel: 59, slughorn: 51.6, forbidden: 65, // x, in the south range's
  terrace: 0.6, // z, from the upper corridor out onto the terrace
  lawn: 64.4, // x, the way in from the lawn
};
export const HALF = 0.95;
export const UPPER_SPLIT = { west: 14, south: 54.4 }; // z, x: the walls between the rooms upstairs (their middles)
export const LOWER_SPLIT = 11.4; // z: ...and downstairs

export function cloister(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; doors: Door[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const lights: PointLightDef[] = [];
  const R = CLOISTER_STAIR;
  const [a, b, c, d] = [R.x - R.half, R.x + R.half, R.z - R.half, R.z + R.half];
  const eaves = C.eaves;
  const terrace = L1 + 1.1; // the top of its parapet

  // ---- Floors ----
  // (The foot of the Headmaster's tower takes up the north-west corner.)
  const garden: Rect = [GX0, GX1, GZ0, GZ1];
  const corner: Rect = [X0 - 1, C.west, NW - 1, C.north - T];
  m.slab(0, 0.04, X0, X1, NW, Z1, FLAGS, [garden, corner]);
  // Upstairs there's a hole in it, in one room. It only looks deep: whoever is
  // in it is somewhere else before their feet touch the bottom.
  const hole: Rect = [TRAP.x - 0.85, TRAP.x + 0.85, TRAP.z - 0.85, TRAP.z + 0.85];
  m.slab(L1 - 0.42, L1, X0, X1, NW, Z1, STONE, [garden, corner, hole]);
  m.slab(L1 - SLAB, L1 - 0.42, X0, X1, NW, Z1, STONE, [garden, corner]);
  m.box(hole[0], hole[1], L1 - 0.43, L1 - 0.415, hole[2], hole[3], "#07060a");
  // The ceiling over the upper floor.
  m.slab(C.up, eaves, X0, GX0 + 0.2, NW, Z1, STONE, [corner]);
  m.box(GX0 + 0.2, X1, C.up, eaves, GZ1 - 0.2, Z1, STONE);

  // ---- The outer walls ----
  m.wallZ(X0, C.x0, C.north - T, Z1, 0, eaves, WALL);
  m.wallX(C.z1, Z1, C.x0, X1, 0, eaves, WALL);
  m.wallX(C.north - T, C.north, C.x0, C.west, 0, eaves, WALL);
  m.wallZ(C.x1, X1, GZ1 - 0.2, C.z1, 0, eaves, WALL);
  // North: the walk's, with the way in from the lawn, and over it the corridor's end.
  const gate: Rect = [DOORS.lawn - 1.3, DOORS.lawn + 1.3, 0, 3.8];
  m.wallX(NW, C.z0, C.west, GX0 + 0.2, 0, eaves, WALL);
  m.wallX(NW, C.z0, GX0 + 0.2, a, 0, terrace, WALL);
  m.wallX(NW, C.z0, b, X1, 0, terrace, WALL, [gate]);
  // East: open to the lake, over a low wall.
  const bays = (from: number, to: number, n: number): number[] => Array.from({ length: n }, (_, i) => from + ((i + 0.5) * (to - from)) / n);
  const lake = bays(GZ0, GZ1, 6);
  m.wallZ(C.x1, X1, C.z0, GZ0, 0, terrace, WALL);
  m.box(C.x1, X1, C.high, terrace, GZ0, GZ1 - 0.2, WALL);
  for (const z of lake) bay(C.x1 + 0.3, z, E, (GZ1 - GZ0) / 6, false);

  // ---- The arcades round the garden ----
  // What's solid about one bay: the wall under its arch, half a pier either
  // side, and air you can't climb through.
  function bay(x: number, z: number, yaw: number, wide: number, door: boolean): void {
    kit.put(door ? "cloisterDoor" : "cloisterBay", x, 0, z, yaw, { stretch: [wide / BAY, 1, 1] });
    const across = Math.abs(Math.cos(yaw)) > 0.7;
    const block = (u: number, w: number, y0: number, y1: number, look: Partial<Box> = { invisible: true }, out = 0, deep = 0.34) => {
      const [px, pz] = [x + (across ? u : 0) + Math.sin(yaw) * out, z + (across ? 0 : u) + Math.cos(yaw) * out];
      boxes.push({ pos: [px, (y0 + y1) / 2, pz], size: across ? [w, y1 - y0, deep] : [deep, y1 - y0, w], color: "#000000", ...look });
    };
    if (door) for (const s of [-1, 1]) block((s * (wide + 1.9)) / 4, (wide - 1.9) / 2, 0, C.high);
    else {
      block(0, wide, 0, 0.76);
      block(0, wide, 0.76, C.high, { clear: true });
    }
    if (door) block(0, 1.9, 3.7, C.high);
    for (const s of [-1, 1]) block((s * wide) / 2, 0.4, 0, 3.6, { clear: true }, 0.4, 0.65);
  }
  const [long, wide] = [(GZ1 - GZ0) / 6, (GX1 - GX0) / 4];
  lake.forEach((z, i) => {
    bay(GX0, z, E, long, i === 2);
    bay(GX1, z, W, long, i === 3);
  });
  bays(GX0, GX1, 4).forEach((x, i) => {
    bay(x, GZ0, S, wide, i === 1);
    bay(x, GZ1, N, wide, i === 2);
  });
  // Over them: the terrace's parapet on two sides, the upper corridor's windows on the others.
  m.box(GX0 - 0.2, GX0 + 0.2, C.high, L1, GZ0 - 0.2, GZ1 + 0.2, WALL);
  m.wallZ(GX0 - 0.2, GX0 + 0.2, C.z0, GZ1 - 0.2, L1, eaves, WALL, [[DOORS.terrace - HALF, DOORS.terrace + HALF, L1, L1 + 3.1]]);
  m.box(GX0 + 0.2, GX1 + 0.2, C.high, L1, GZ1 - 0.2, GZ1 + 0.2, WALL);
  const out = 66.4; // x of the door from the terrace into the Forbidden Corridor
  m.wallX(GZ1 - 0.2, GZ1 + 0.2, GX0 + 0.2, C.x1, L1, eaves, WALL, [[out - HALF, out + HALF, L1, L1 + 3.1]]);
  m.box(GX0 + 0.2, GX1 - 0.2, C.high, terrace, GZ0 - 0.2, GZ0 + 0.2, WALL);
  m.box(GX1 - 0.2, GX1 + 0.2, C.high, terrace, GZ0 - 0.2, GZ1 - 0.2, WALL);
  const cope = (x0: number, z0: number, x1: number, z1: number, y: number) => kit.row("coping", 2.5, x0, z0, x1, z1, y, [0.6, 0.55]);
  cope(GX0 + 0.2, GZ0, GX1 + 0.1, GZ0, terrace);
  cope(GX1, GZ0, GX1, GZ1 - 0.2, terrace);
  cope(b, NW + 0.25, X1, NW + 0.25, terrace);
  cope(C.x1 + T / 2, NW, C.x1 + T / 2, GZ1 - 0.2, terrace);
  // Bands of stone where the floors are.
  kit.row("string", 4, GX0 + 0.2, GZ1, GX0 + 0.2, GZ0, L1 - 0.3);
  kit.row("string", 4, GX1, GZ1 - 0.2, GX0, GZ1 - 0.2, L1 - 0.3);
  kit.row("string", 4, GX0, GZ0 + 0.2, GX1, GZ0 + 0.2, L1 - 0.3);
  kit.row("string", 4, GX1 - 0.2, GZ0, GX1 - 0.2, GZ1, L1 - 0.3);

  // ---- The walks' vaults ----
  const vault = (x: number, z: number, yaw: number, along: number, high = C.high) => kit.in("fanVault", x, high - 5, z, yaw, { stretch: [1, 1, along / BAY] });
  for (const z of lake) for (const x of [(C.west + T + GX0) / 2, (GX1 + C.x1) / 2]) vault(x, z, 0, long);
  for (const x of bays(GX0, GX1, 4)) for (const z of [(C.z0 + GZ0) / 2, (GZ1 + C.south) / 2]) vault(x, z, E, wide);
  for (const x of [(C.west + T + GX0) / 2, (GX1 + C.x1) / 2]) for (const z of [(C.z0 + GZ0) / 2, (GZ1 + C.south) / 2]) vault(x, z, 0, 3.2);

  // ---- Walls between the rooms and the walks ----
  const door = (at: number, y: number, half = HALF, high = 3.1): Rect => [at - half, at + half, y, y + high];
  m.wallZ(C.west, C.west + T, C.z0, C.south, 0, eaves, WALL, [[HEAD.z - HALF, HEAD.z + HALF, 0, 3.2], door(DOORS.filch, 0), door(DOORS.trophies, 0), door(DOORS.umbridge, L1), door(DOORS.lockhart, L1)]);
  m.wallX(C.south, C.south + T, C.x0, C.x1, 0, eaves, WALL, [door(DOORS.duel, 0, 1.25, 3.6), door(DOORS.slughorn, L1), door(DOORS.forbidden, L1)]);
  m.box(C.x0, C.west, 0, L1 - SLAB, LOWER_SPLIT - 0.2, LOWER_SPLIT + 0.2, WALL);
  m.box(C.x0, C.west, L1, C.up, UPPER_SPLIT.west - 0.2, UPPER_SPLIT.west + 0.2, WALL);
  m.box(UPPER_SPLIT.south - 0.2, UPPER_SPLIT.south + 0.2, L1, C.up, C.south + T, C.z1, WALL);
  // Their stone frames.
  const frame = (x: number, y: number, z: number, yaw: number, half = HALF, high = 3.1, color = PLUM) => kit.put("doorway3", x, y, z, yaw, { stretch: [(2 * half) / 3, high / 3.4, 1.2], color, inside: true });
  const wx = C.west + T / 2;
  for (const [z, y, color] of [[DOORS.filch, 0, "#5a5248"], [DOORS.trophies, 0, "#8a6a1a"], [DOORS.umbridge, L1, "#e87aa8"], [DOORS.lockhart, L1, "#3fa0b8"]] as const) frame(wx, y, z, E, HALF, 3.1, color);
  frame(DOORS.duel, 0, C.south + T / 2, N, 1.25, 3.6, "#1d2a63");
  frame(DOORS.slughorn, L1, C.south + T / 2, N, HALF, 3.1, "#1f7a3f");
  frame(DOORS.forbidden, L1, C.south + T / 2, N, HALF, 3.1, "#5a1f1f");
  frame(GX0, L1, DOORS.terrace, E);
  frame(out, L1, GZ1, N);
  kit.put("doorway3", DOORS.lawn, 0, NW + 0.25, N, { stretch: [2.6 / 3, 3.8 / 3.4, 1.5], color: "#3a5a9e" });

  // ---- The stair tower ----
  {
    const land = d - R.wall - R.wide / 2; // z of the landings
    const [p, q] = [a + R.wall + 0.05, a + R.wall + R.wide - 0.05]; // x of the doors on its west side's line
    m.slab(0, 0.04, a, b, c, d, STONE);
    m.wallX(d - R.wall, d, a, b, 0, R.top, WALL, [[p, q, 0, 2.8], [p, q, L1, L1 + 2.8]]);
    m.wallX(c, c + R.wall, a, b, 0, R.top, WALL, [[p, q, L1, L1 + 2.8]]); // (the bridge)
    m.wallZ(a, a + R.wall, c + R.wall, d - R.wall, 0, R.top, WALL, [[land - 0.68, land + 0.68, 0, 2.7]]);
    m.wallZ(b - R.wall, b, c + R.wall, d - R.wall, 0, R.top, WALL);
    m.box(a, b, R.top - 0.4, R.top, c, d, WALL);
    m.spiral(R.x, R.z, R.half - R.wall, R.wide, 0.04, L1, 0, 4, 6, STONE, WALL);
    // At the top, straight across from the bridge to the terrace.
    m.box(a + R.wall, a + R.wall + R.wide, L1 - 0.4, L1, c + R.wall, d - R.wall, STONE);
    kit.rail(a + R.wall + R.wide + 0.13, c + R.wall + 0.05, a + R.wall + R.wide + 0.13, c + R.wall + R.wide, L1);
    kit.put("stairTop", R.x, R.top, R.z);
    for (const [y, h, w] of [[0.8, 1.8, 6.4], [3.2, 3, 4], [6.4, 3.6, 1.8]]) kit.solid([R.x, R.top + y, R.z], [w, h, w]);
    for (const y of [2.6, 8.6]) {
      kit.put("window2", b, y, R.z, E, { stretch: [0.9, 0.85, 1] });
      if (y > 3) kit.put("window2", a, y, R.z, W, { stretch: [0.9, 0.85, 1] });
      kit.put("window2", R.x + 1.2, y, c, N, { stretch: [0.9, 0.85, 1] });
    }
    kit.put("doorway3", a + R.wall / 2, 0, land, W, { stretch: [1.36 / 3, 2.7 / 3.4, 1.1], color: PLUM });
    for (const y of [L1 - 0.3]) {
      kit.row("string", 4, b, d, b, c, y);
      kit.row("string", 4, b, c, a, c, y);
      kit.row("string", 4, a, c, a, d, y);
    }
    kit.row("plinth", 4, b, d, b, c, 0);
    kit.row("plinth", 4, b, c, a, c, 0);
    kit.row("plinth", 4, a, c, a, land - 0.95, 0);
    for (const y of [3.2, L1 + 2.6]) lights.push({ pos: [R.x - 2.2, y, R.z + 2.2], color: "#ffb36a", intensity: 10, distance: 9 });
  }

  // ---- The covered bridge ----
  {
    const B = COVERED;
    const [w, z0, z1] = [B.wide / 2, B.z0 - 0.02, B.z1 + 0.02];
    m.box(B.x - w, B.x + w, L1 - 0.12, L1 - 0.004, z0, z1, "#5b4a3a", { invisible: true });
    for (const s of [-1, 1]) {
      kit.solid([B.x + s * w, L1 + 0.55, (z0 + z1) / 2], [0.16, 1.1, z1 - z0]);
      boxes.push({ pos: [B.x + s * w, L1 + 1.95, (z0 + z1) / 2], size: [0.1, 1.7, z1 - z0], color: "#000000", clear: true });
      kit.boxes.push({ pos: [B.x + s * 0.96, L1 + 3.6, (z0 + z1) / 2], size: [2.6, 0.2, z1 - z0], color: "#000000", invisible: true, rot: [0, 0, -s * 0.87] });
    }
    const n = 6;
    const each = (z1 - z0) / n;
    for (let i = 0; i < n; i++) kit.put("coveredBridge", B.x, L1, z0 + (i + 0.5) * each, 0, { stretch: [1, 1, each / 3.2] });
    // (None right in front of the Schoolroom Wing's door.)
    for (const i of [2.5, 4.75]) {
      const z = z0 + i * each;
      kit.put("bridgePier", B.x, 0, z);
      kit.solid([B.x, 3, z], [2.6, 6, 1.7]);
    }
    for (const i of [1, 3, 5]) {
      lights.push({ pos: [B.x, L1 + 2.4, z0 + (i - 0.5) * each], color: "#ffb36a", intensity: 9, distance: 9 });
    }
    for (const i of [1, 2, 3, 4, 5]) props.push({ kind: "sconce", pos: [B.x + (i % 2 ? 1 : -1) * (w - 0.16), L1 + 2.1, z0 + i * each], yaw: i % 2 ? W : E, light: false });
  }

  // ---- Its outside ----
  const pane = (name: string, x: number, y: number, z: number, yaw: number, k = 1) => kit.put(name, x, y, z, yaw, { stretch: [1, k, 1] });
  const eastish = [44.9, 48.9, 52.9, 56.9, 60.9, 64.9];
  for (const x of eastish) for (const y of [1.4, L1 + 1.1]) pane("window3", x, y, Z1, S, 0.85);
  for (const z of [8.8, 14.4, 20, 26, 31]) for (const y of [1.4, L1 + 1.1]) pane("window3", X0, y, z, W, 0.85);
  for (const z of [26, 31.4]) for (const y of [1.4, L1 + 1.1]) pane("window3", X1, y, z, E, 0.85);
  pane("window3", X1, L1 + 1.1, 21.4, E, 0.7);
  for (const z of lake.slice(1)) pane("window2", GX0 + 0.2, L1 + 1.2, z, E, 0.7);
  for (const x of bays(GX0, GX1, 4)) pane("window2", x, L1 + 1.2, GZ1 - 0.2, N, 0.7);
  pane("window2", 51.7, L1 + 1.2, NW, N, 0.7);
  for (const x of [42.9, 46.9, 50.9, 54.9, 58.9, 62.9, 66.7]) {
    kit.put("buttress", x, 0, Z1, S, { stretch: [1, 0.78, 0.7] });
    kit.solid([x, 5.5, Z1 + 0.55], [1.24, 11, 1.1]);
  }
  for (const z of [11.6, 17.2, 23, 28.5]) {
    kit.put("buttress", X0, 0, z, W, { stretch: [1, 0.78, 0.7] });
    kit.solid([X0 - 0.55, 5.5, z], [1.1, 11, 1.24]);
  }
  for (const y of [L1 - 0.3, eaves - 0.3]) {
    kit.row("string", 4, X0, C.north - T, X0, Z1, y);
    kit.row("string", 4, X0, Z1, X1, Z1, y);
    kit.row("string", 4, X1, Z1, X1, y > L1 ? GZ1 - 0.2 : NW, y);
  }
  kit.row("string", 4, X1, NW, b, NW, L1 - 0.3);
  kit.row("string", 4, a, NW, 50, NW, L1 - 0.3);
  kit.row("plinth", 4, X0, C.north - T, X0, Z1, 0);
  kit.row("plinth", 4, X0, Z1, X1, Z1, 0);
  kit.row("plinth", 4, X1, Z1, X1, NW, 0);
  kit.row("plinth", 4, X1, NW, DOORS.lawn + 1.8, NW, 0);
  kit.row("plinth", 4, DOORS.lawn - 1.8, NW, b, NW, 0);
  // The end of the upper corridor has a flat roof, by the tower.
  m.box(C.west, GX0 + 0.2, eaves, eaves + 0.9, NW, NW + 0.5, WALL);
  m.box(GX0 - 0.3, GX0 + 0.2, eaves, eaves + 0.9, NW + 0.5, C.north - T, WALL);
  cope(C.west, NW + 0.25, GX0 + 0.2, NW + 0.25, eaves + 0.9);
  cope(GX0 - 0.05, NW + 0.5, GX0 - 0.05, C.north - T, eaves + 0.9);

  // ---- The roofs ----
  // (The library's, smaller. That one's feet are at 17 m and its ridge at
  // 28.6, and half its width is 11.1.)
  const roof = (along: "x" | "z", mid: number, half: number, from: number, to: number, pieces: number, ends: [boolean, boolean]) => {
    const high = half * 1.03;
    const k: [number, number] = [half / 11.1, high / 11.6];
    const y = eaves - 17 * k[1];
    const len = (to - from) / pieces;
    const at = (t: number): [number, number] => (along === "z" ? [mid, t] : [t, mid]);
    for (let i = 0; i < pieces; i++) kit.put("libraryRoof", at(from + (i + 0.5) * len)[0], y, at(from + (i + 0.5) * len)[1], along === "z" ? 0 : E, { stretch: [k[0], k[1], (len + 0.01) / 12] });
    [from, to].forEach((t, i) => {
      if (!ends[i]) return;
      kit.put("libraryGable", at(t)[0], y, at(t)[1], along === "z" ? (i ? S : N) : i ? E : W, { stretch: [k[0], k[1], 1] });
      const inner = t + (i ? -0.35 : 0.35);
      for (let j = 0; j < 5; j++) {
        const w = 2 * half * (1 - (j + 0.5) / 5);
        kit.solid([at(inner)[0], eaves + (high * (j + 0.5)) / 5, at(inner)[1]], along === "z" ? [w, high / 5, 0.7] : [0.7, high / 5, w]);
      }
    });
    const lean = Math.atan2(high, half);
    for (const s of [-1, 1]) {
      const [cx, cz] = at((from + to) / 2);
      const steep = Math.hypot(high, half);
      if (along === "z") boxes.push({ pos: [cx + (s * half) / 2, eaves + high / 2, cz], size: [steep, 0.3, to - from], color: "#000000", invisible: true, rot: [0, 0, -s * lean] });
      else boxes.push({ pos: [cx, eaves + high / 2, cz + (s * half) / 2], size: [to - from, 0.3, steep], color: "#000000", invisible: true, rot: [s * lean, 0, 0] });
    }
  };
  roof("z", (X0 + GX0 + 0.2) / 2, (GX0 + 0.2 - X0) / 2, C.north - T, 27, 2, [true, false]);
  roof("x", (GZ1 - 0.2 + Z1) / 2, (Z1 - GZ1 + 0.2) / 2, X0, X1, 2, [true, true]);
  kit.put("chimney", 44.2, eaves + 5, 31.6, 0);
  kit.put("chimney", 63.5, eaves + 5, 31.6, 0);

  // ---- The garden ----
  // Grass, two paths that cross, and in the middle a tree with a seat round it.
  const [gx, gz] = [(GX0 + GX1) / 2, (GZ0 + GZ1) / 2];
  const doorsZ = [lake[2], lake[3]];
  const doorsX = [bays(GX0, GX1, 4)[1], bays(GX0, GX1, 4)[2]];
  m.box(gx - 2.9, gx + 2.9, 0, 0.05, gz - 2.9, gz + 2.9, FLAGS);
  m.box(GX0 + 0.2, gx - 2.9, 0, 0.05, doorsZ[0] - 0.9, doorsZ[0] + 0.9, FLAGS);
  m.box(gx + 2.9, GX1 - 0.2, 0, 0.05, doorsZ[1] - 0.9, doorsZ[1] + 0.9, FLAGS);
  m.box(doorsX[0] - 0.9, doorsX[0] + 0.9, 0, 0.05, GZ0 + 0.2, gz - 2.9, FLAGS);
  m.box(doorsX[1] - 0.9, doorsX[1] + 0.9, 0, 0.05, gz + 2.9, GZ1 - 0.2, FLAGS);
  boxes.push({ pos: [gx, 1.6, gz], size: [0.6, 3.2, 0.6], color: "#6b4a30", invisible: true });
  props.push({ kind: "tree", pos: [gx, 0.05, gz], scale: 1.25, color: "#4a8a3a" });
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 2;
    const [bx, bz] = [gx + Math.sin(t) * 1.5, gz + Math.cos(t) * 1.5];
    kit.put("bench", bx, 0.05, bz, t);
    kit.solid([bx, 0.3, bz], i % 2 ? [0.56, 0.5, 2] : [2, 0.5, 0.56]);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    props.push({ kind: "flowers", pos: [gx + sx * 4.1, 0, gz + sz * 6.4], size: [2.2, 2.6] });
    props.push({ kind: "bush", pos: [gx + sx * 4.4, 0, gz + sz * 4], scale: 0.75 });
  }

  // Lights in the walks.
  for (const [x, z] of [[51.6, 5], [51.6, 14], [51.6, 21.4], [59, 21.4], [66.4, 21.4], [66.4, 11], [66.4, 0.6], [58, 0.6]]) lights.push({ pos: [x, 3.4, z], color: "#ffc88a", intensity: 14, distance: 11 });
  for (const [x, z] of [[51.6, 4], [51.6, 15.5], [55, 21.4], [62, 21.4]]) lights.push({ pos: [x, L1 + 3.6, z], color: x > 60 ? "#8fa8c8" : "#ffc88a", intensity: x > 60 ? 8 : 15, distance: 11 });
  for (const z of [4.6, 13.2, 20.6]) props.push({ kind: "sconce", pos: [C.west + T + 0.1, 2.4, z], yaw: E, light: false });
  for (const x of [54.5, 63]) props.push({ kind: "sconce", pos: [x, 2.4, C.south - 0.1], yaw: N, light: false });
  for (const x of [52.8, 62]) props.push({ kind: "sconce", pos: [x, 2.4, C.z0 + 0.1], yaw: S, light: false });

  const rooms = cloisterRooms(boxes, props);
  lights.push(...rooms.lights);
  const labels: Label[] = [
    { pos: [DOORS.lawn, 5.1, NW - 0.6], yaw: N, title: "The Cloister", subtitle: "Trophies \u00b7 Duelling \u00b7 And no running, says Mr. Filch", color: "#c9c3e0", near: 22, width: 3 },
    { pos: [COVERED.x, L1 + 3.9, COVERED.z1 - 0.6], yaw: N, title: "The Covered Bridge", subtitle: "It creaks. It has always creaked.", color: "#e0c48a", near: 12, width: 2.2 },
    ...rooms.labels,
  ];
  return { stations: rooms.stations, labels, lights, doors: rooms.doors };
}
