// The Black Lake, below the cliffs on the castle's east side, and the
// boathouse on its shore. A gate in the orchard's wall leads to a stone stair
// that goes down the cliff in three flights, to a quay.
//
// You can swim in it (client/src/PlayerController.ts). The shores and the bed
// aren't blocks but one piece of land (client/src/levels/landforms.ts); this
// says where it's dug away and where it rises out of the water.

import type { Vec3 } from "../protocol.ts";
import { GROUNDS } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { Mason } from "./mason.ts";
import type { Box, Label, Ladder, Mere, PointLightDef, Prop, Zone } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const WALL = "#857f99";
const STONE = "#8d8aa6";
const DARK = "#57536f";
const FLAGS = "#9c9384";
const PLANKS = "#7a5236";
const TIMBER = "#6b4a30";

export const WATER = -16.6; // its surface
export const QUAY = -15.9; // the quay, the pier and the boathouse's floor
// The gate at the top (z from, z to), in the wall at the edge of the cliff.
export const LAKE_GATE: [number, number] = [-11.7, -8.3];
// The three flights of the stair: x of each one's middle. They run between these.
const WIDE = 3.2;
const RIM = GROUNDS.x1 + 1.5; // where the castle's own ground ends
export const FLIGHTS = [0.5, 1.5, 2.5].map((i) => RIM + i * WIDE);
export const TURNS = { north: -8.2, south: 2.3, low: 1.7 }; // z
const LOW = [0, -5.4, -10.8, QUAY]; // how high each flight starts, and the last one ends
const DEEP = -21; // how far down the masonry goes

// The boathouse. Outside measurements; channel: where the boats lie (z).
export const BOATHOUSE = { x0: 86, x1: 108, z0: -7, z1: 11, wall: 0.7, top: 7, ridge: 16.5, back: 90.5, channel: [-3.2, 7.2] as [number, number], door: 2 };
export const PIER = { x1: 107, z0: 13, z1: 15.6 };
export const ISLE = { x: 134, z: 24, top: -15.5 };
export const DROWNED = { x: 121, z: -40, floor: -23.7 };
export const DROWNED_ZONE: Zone = { min: [DROWNED.x - 8, -26, DROWNED.z - 8], max: [DROWNED.x + 8, -19.6, DROWNED.z + 8] }; // (for the map of secrets)

const H = BOATHOUSE;
export const MERE: Mere = {
  area: [70, 178, -71, 61],
  y: WATER,
  isles: [
    { x: 88.5, z: -19, r: 6.5, top: WATER + 0.55 }, // the strand, north of the quay
    { x: ISLE.x, z: ISLE.z, r: 7, top: ISLE.top },
    { x: DROWNED.x, z: DROWNED.z, r: 8, top: DROWNED.floor },
  ],
  dug: [[70, 80.2, -10.6, 4.4, -18.5], [80, 87, -9.5, 15, -18.5], [87, 113, -9, 16.5, -20.4]],
  house: [H.x0, H.x1, H.z0, H.z1],
  boats: [
    { pos: [95.4, WATER, -1.9], yaw: E },
    { pos: [102, WATER, -1.8], yaw: E + 0.05 },
    { pos: [97.4, WATER, 5.9], yaw: W - 0.04 },
    { pos: [93.5, WATER, 11.95], yaw: E },
    { pos: [103, WATER, 17], yaw: W + 0.06 },
  ],
};

export function mere(boxes: Box[], props: Prop[]): { labels: Label[]; ladders: Ladder[]; lights: PointLightDef[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const ladders: Ladder[] = [];
  const lights: PointLightDef[] = [];
  const Q = QUAY;
  const lamp = (x: number, y: number, z: number, light = false) => {
    props.push({ kind: "lamp", pos: [x, y, z], light });
    kit.solid([x, y + 1.2, z], [0.22, 2.4, 0.22]);
  };

  // ---- The gate, and the way to it from the lookout ----
  const [g0, g1] = LAKE_GATE;
  for (const z of [g0, g1]) {
    m.box(GROUNDS.x1 - 0.45, GROUNDS.x1 + 0.45, 0, 1.75, z - 0.4, z + 0.4, WALL);
    kit.put("coping", GROUNDS.x1, 1.75, z, E, { stretch: [0.4, 0.8, 1.05] });
    lights.push({ pos: [GROUNDS.x1, 2.7, z], color: "#ffcf8a", intensity: 7, distance: 8 });
    props.push({ kind: "candle", pos: [GROUNDS.x1, 1.98, z], scale: 1.6 });
  }
  for (const [i, [x, z]] of [[59.4, -15.4], [60.4, -14.5], [61.5, -13.6], [62.6, -12.9], [63.8, -12.2], [65, -11.5], [66.1, -10.9], [67.2, -10.4], [68.4, -10.1]].entries()) {
    boxes.push({ pos: [x, 0.02, z], size: [0.85 + (i % 3) * 0.08, 0.1, 0.7 + (i % 2) * 0.1], color: FLAGS, rot: [0, i * 1.7, 0] });
  }
  labels.push({ pos: [GROUNDS.x1 - 2.2, 0, g1 + 1], yaw: W, stands: true, title: "The Boathouse", subtitle: "Down the cliff. Towels are not provided.", color: "#7fc7d9", near: 20 });

  // ---- The stair down the cliff ----
  const [NZ, SZ] = [TURNS.north, TURNS.south];
  const north = NZ - WIDE; // the far side of the landings at that end
  const south = SZ + WIDE;
  const edge = (i: number) => RIM + i * WIDE; // x between the flights
  const PAR = 0.3; // how thick the parapets are
  // A wall along the edge of something flat, and one going down beside steps.
  const parapet = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const [a, b, c, d] = alongX ? [Math.min(x0, x1), Math.max(x0, x1), z0 - PAR / 2, z0 + PAR / 2] : [x0 - PAR / 2, x0 + PAR / 2, Math.min(z0, z1), Math.max(z0, z1)];
    m.box(a, b, y - 0.1, y + 0.95, c, d, WALL);
    m.box(a - 0.06, b + 0.06, y + 0.95, y + 1.07, c - 0.06, d + 0.06, STONE);
  };
  const banister = (x: number, z0: number, z1: number, y0: number, y1: number) => {
    const [dz, dy] = [z1 - z0, y1 - y0];
    const long = Math.hypot(dz, dy);
    const tilt = -Math.atan2(dy, Math.abs(dz)) * Math.sign(dz);
    boxes.push({ pos: [x, (y0 + y1) / 2 + 0.35, (z0 + z1) / 2], size: [PAR, 1.2, long], color: WALL, rot: [tilt, 0, 0] });
    boxes.push({ pos: [x, (y0 + y1) / 2 + 1.02, (z0 + z1) / 2], size: [PAR + 0.12, 0.13, long + 0.1], color: STONE, rot: [tilt, 0, 0] });
  };
  // What holds the castle's lawn up beside it.
  m.box(RIM - 0.05, RIM + 0.3, DEEP, 0.02, NZ, south, WALL);
  for (const z of [NZ + 0.15, north - 0.15]) m.box(GROUNDS.x1 + 0.2, RIM + 0.3, 0, 1.0, z - 0.15, z + 0.15, WALL);
  // The landing at the top, and the first flight, south.
  m.box(RIM, edge(1), DEEP, 0, north, NZ, STONE);
  parapet(RIM, north + PAR / 2, edge(1), north + PAR / 2, 0);
  parapet(edge(1) - PAR / 2, north, edge(1) - PAR / 2, NZ, 0);
  const flight = (i: number, from: number, to: number, n: number) => {
    m.steps(FLIGHTS[i], from, 0, Math.sign(to - from), Math.abs(to - from), WIDE, LOW[i], LOW[i + 1], n, STONE);
    m.box(edge(i), edge(i + 1), DEEP, LOW[i + 1], Math.min(from, to), Math.max(from, to), WALL);
    banister(edge(i + 1) - PAR / 2, from, to, LOW[i], LOW[i + 1]);
  };
  flight(0, NZ, SZ, 18);
  m.box(RIM, edge(2), DEEP, LOW[1], SZ, south, STONE);
  parapet(RIM, south - PAR / 2, edge(2), south - PAR / 2, LOW[1]);
  parapet(edge(2) - PAR / 2, SZ, edge(2) - PAR / 2, south, LOW[1]);
  flight(1, SZ, NZ, 18);
  m.box(edge(1), edge(3), DEEP, LOW[2], north, NZ, STONE);
  parapet(edge(1), north + PAR / 2, edge(3), north + PAR / 2, LOW[2]);
  parapet(edge(3) - PAR / 2, north, edge(3) - PAR / 2, NZ, LOW[2]);
  flight(2, NZ, TURNS.low, 17);
  // A string of stone round it at every landing, so it doesn't look poured.
  kit.row("string", 4, edge(2), south, edge(2), SZ, LOW[1] - 0.5);
  kit.row("string", 4, edge(3), NZ, edge(3), north, LOW[2] - 0.5);
  kit.row("string", 4, RIM, south, edge(2), south, LOW[1] - 0.5);
  kit.row("string", 4, edge(3), north, edge(1), north, LOW[2] - 0.5);
  lamp(edge(2) - 0.6, LOW[1], south - 0.6, true);
  lamp(edge(3) - 0.6, LOW[2], north + 0.6, true);

  // ---- The quay ----
  const [q0, q1] = [-8.6, PIER.z1];
  m.box(edge(2), edge(3), DEEP, Q, TURNS.low, q1, STONE);
  m.box(RIM + 2, edge(2), DEEP, Q, south, q1, STONE);
  m.box(edge(3), H.x0, DEEP, Q, q0, q1, STONE);
  m.box(H.x0 - 0.5, H.x0, Q, Q + 0.02, H.z1, q1, FLAGS); // (its worn edge)
  // Steps down into the water, and the strand.
  m.steps(83.6, q0, 0, -1, 4, 3.6, Q, Q - 2.4, 8, STONE, 0.6);
  lamp(edge(3) + 0.5, Q, q0 + 0.5, true);
  lamp(H.x0 - 0.7, Q, H.z1 + 0.6, true);
  lamp(edge(2) + 0.4, Q, q1 - 0.5);
  kit.put("bench", 78.6, Q, 9.4, E);
  kit.solid([78.6, Q + 0.25, 9.4], [0.7, 0.5, 2]);
  for (const [name, x, z, yaw] of [["larderCrate1", 80.4, 13.8, 0.3], ["larderCrate2", 81.6, 14.4, 1.1], ["larderCrate1", 82.2, -7.6, 0.8]] as const) {
    kit.put(name, x, Q, z, yaw);
    kit.solid([x, Q + 0.25, z], [0.9, 0.5, 0.9]);
  }
  // Where boats tie up.
  const post = (x: number, z: number, y = Q) => {
    kit.put("mooringPost", x, y, z, x + z);
    kit.solid([x, y + 0.35, z], [0.34, 0.7, 0.34]);
  };

  // ---- The pier ----
  m.box(H.x0, PIER.x1, Q - 0.16, Q, PIER.z0, PIER.z1, PLANKS);
  for (const z of [PIER.z0 + 0.16, PIER.z1 - 0.16]) m.box(H.x0, PIER.x1, Q - 0.42, Q - 0.16, z - 0.12, z + 0.12, TIMBER);
  for (let x = H.x0 + 2.5; x <= PIER.x1; x += 3.6) {
    for (const z of [PIER.z0 - 0.02, PIER.z1 + 0.02]) {
      boxes.push({ pos: [x, (Q - 25) / 2 + 0.25, z], size: [0.28, 25 + Q + 0.5, 0.28], color: TIMBER });
    }
    m.box(x - 0.1, x + 0.1, Q - 0.62, Q - 0.4, PIER.z0 - 0.2, PIER.z1 + 0.2, TIMBER);
  }
  lamp(PIER.x1 - 0.5, Q, PIER.z0 + 0.35, true);
  kit.put("bench", PIER.x1 - 4, Q, PIER.z1 - 0.5, N);
  kit.solid([PIER.x1 - 4, Q + 0.25, PIER.z1 - 0.5], [2, 0.5, 0.7]);
  const rungs = (x: number, z: number, yaw: number) => ladders.push({ pos: [x, WATER - 1.9, z], height: Q - WATER + 1.9, yaw, width: 0.9 });
  rungs(PIER.x1 + 0.03, PIER.z1 - 0.9, E);
  post(93.5, PIER.z0 + 0.35);
  post(101.6, PIER.z1 - 0.35);

  // ---- The boathouse ----
  {
    const { x0, x1, z0, z1, wall, back, channel: [c0, c1], door } = H;
    const top = Q + H.top;
    const mid = (z0 + z1) / 2;
    const foot = -25;
    // Walls, right down to the bed; the far end's open to the lake. (The gables
    // come half a meter down onto the end walls.)
    const end = top - 0.5;
    m.wallZ(x0, x0 + wall, z0, z1, foot, end, WALL, [[door - 1.1, door + 1.1, Q, Q + 3]]);
    m.wallX(z0, z0 + wall, x0 + wall, x1 - wall, foot, top, WALL);
    m.box(x1 - wall, x1, foot, end, z0, z0 + wall, WALL);
    m.wallX(z1 - wall, z1, x0 + wall, x1 - wall, foot, top, WALL);
    m.box(x1 - wall, x1, foot, end, z1 - wall, z1, WALL);
    m.box(x1 - wall, x1, foot, end, z0 + wall, c0, WALL);
    m.box(x1 - wall, x1, foot, end, c1, z1 - wall, WALL);
    // The arch the boats go out by (a model as wide as the channel).
    kit.put("waterGate", x1 - wall / 2, Q, mid, E);
    for (const s of [-1, 1]) for (const [w, a] of [[0.5, 1.6], [1.1, 3.1], [2, 4.3], [3.4, 5.2], [5.2, 5.75]]) kit.solid([x1 - wall / 2, (Q + a + top) / 2, mid + s * (5.2 - w / 2)], [wall, top - Q - a, w]);
    kit.put("doorway3", x0 + wall / 2, Q, door, W, { stretch: [2.2 / 3, 3 / 3.4, 1.2], color: "#2a5a6a" });

    // Quays along three sides, edged with timber.
    const floor = (a: number, b: number, c: number, d: number) => {
      m.box(a, b, foot, Q - 0.12, c, d, STONE);
      m.box(a, b, Q - 0.12, Q, c, d, PLANKS);
    };
    floor(x0 + wall, back, z0 + wall, z1 - wall);
    floor(back, x1 - wall, z0 + wall, c0);
    floor(back, x1 - wall, c1, z1 - wall);
    m.box(back, x1 - wall, Q - 0.34, Q + 0.04, c0 - 0.2, c0 + 0.06, TIMBER);
    m.box(back, x1 - wall, Q - 0.34, Q + 0.04, c1 - 0.06, c1 + 0.2, TIMBER);
    m.box(back - 0.2, back + 0.06, Q - 0.34, Q + 0.04, c0, c1, TIMBER);
    rungs(back + 0.09, 3.6, E);
    for (const x of [92.6, 98.4, 105]) post(x, c0 - 0.5);
    for (const x of [94.6, 100.2]) post(x, c1 + 0.5);

    // The roof: the great hall's, smaller (models/lake.py).
    const cx = (x0 + x1) / 2;
    kit.put("boathouseRoof", cx, Q, mid, E);
    kit.put("boathouseGable", x0, Q, mid, W);
    kit.put("boathouseGable", x1, Q, mid, E);
    const half = (z1 - z0) / 2;
    const k = (H.ridge - H.top) / 16.1;
    for (const dx of [-8, -4, 0, 4, 8]) kit.put("truss", cx + dx, top - 14.5 * k, mid, E, { stretch: [half / 11.6, k, 1] });
    const slope = Math.atan2(H.ridge - H.top, half);
    for (const s of [-1, 1]) kit.boxes.push({ pos: [cx, Q + (H.top + H.ridge) / 2 + 0.05, mid + (s * half) / 2 + s * 0.1], size: [x1 - x0, 0.3, Math.hypot(H.ridge - H.top, half)], color: "#000000", invisible: true, rot: [s * slope, 0, 0] });
    for (const x of [x0 + 0.35, x1 - 0.35]) {
      for (let i = 0; i < 6; i++) kit.solid([x, top + ((H.ridge - H.top) * (i + 0.5)) / 6, mid], [0.7, (H.ridge - H.top) / 6, 2 * half * (1 - (i + 0.5) / 6)]);
    }

    // Windows, and buttresses between them.
    for (const x of [89.4, 94.8, 100.2, 105.2]) {
      const look = { stretch: [0.85, 0.85, 1] as Vec3 };
      kit.put("window3", x, Q + 1.4, z0, N, look);
      kit.put("window3", x, Q + 1.4, z1, S, look);
      kit.glass(x, Q + 1.8, z0 + wall, S, 2);
      kit.glass(x, Q + 1.8, z1 - wall, N, 2);
    }
    for (const x of [86.6, 92.1, 97.5, 102.8, 107.4]) {
      for (const [z, yaw, s] of [[z0, N, -1], [z1, S, 1]]) {
        m.box(x - 0.6, x + 0.6, foot, Q, Math.min(z, z + s * 0.95), Math.max(z, z + s * 0.95), WALL);
        kit.put("buttress", x, Q, z, yaw, { stretch: [1, 0.46, 0.6] });
        kit.solid([x, Q + 3.2, z + s * 0.48], [1.2, 6.4, 0.96]);
      }
    }
    for (const z of [door - 5.2, door + 5.2]) kit.put("window2", x0, Q + 2, z, W, { stretch: [0.85, 0.85, 1] });
    for (const z of [door - 1.9, door + 1.9]) props.push({ kind: "sconce", pos: [x0 - 0.32, Q + 2.6, z], yaw: W, light: z > door });

    // What a boatkeeper needs.
    kit.in("lifeRing", x0 + wall, Q + 1.9, -3.2, E);
    kit.in("lifeRing", x0 + wall, Q + 1.9, 7.2, E);
    kit.in("oarRack", 91.9, Q, z0 + wall, S);
    kit.in("oarRack", 97.5, Q, z1 - wall, N);
    kit.solid([91.9, Q + 1, z0 + wall + 0.2], [1.8, 2, 0.4]);
    kit.solid([97.5, Q + 1, z1 - wall - 0.2], [1.8, 2, 0.4]);
    kit.in("ropeCoil", 88, Q, 9.2, 0.4);
    kit.in("ropeCoil", 103.4, Q, z0 + wall + 0.9, 1.3, { scale: 0.8 });
    kit.in("desk", 88.1, Q, -5, S, { stretch: [0.7, 1, 0.7] });
    kit.solid([88.1, Q + 0.5, -5], [2.2, 1, 1]);
    props.push({ kind: "candle", pos: [87.4, Q + 1.02, -5], scale: 1.2 });
    for (const [x, z] of [[104.2, 9.4], [105.4, 9.5]]) {
      kit.in("larderCrate2", x, Q, z, x);
      kit.solid([x, Q + 0.25, z], [0.9, 0.5, 0.9]);
    }
    // Lanterns under the beams, and what they shine on.
    for (const x of [91.5, 97, 103]) {
      props.push({ kind: "chandelier", pos: [x, Q + 7.2, mid], size: [0.7, 2.2], light: x === 97 });
      lights.push({ pos: [x, Q + 4.4, mid], color: "#ffc07a", intensity: 26, distance: 15 });
    }
    labels.push({ pos: [x0 - 1.1, Q + 4.3, door], title: "The Boathouse", subtitle: "First-years go by boat. Everyone else can swim.", color: "#7fc7d9", near: 17, width: 3.8 });
  }
  // Boats you can stand in.
  for (const { pos: [x, , z], yaw } of MERE.boats) {
    kit.solid([x, WATER + 0.06, z], [1.1, 0.16, 3], yaw);
    for (const s of [-1, 1]) kit.solid([x, WATER + 0.22, z + s * 0.62], [3.2, 0.5, 0.1], 0);
  }

  // ---- The strand, and what grows by the water ----
  for (const [x, z, r] of [[92.5, -23.5, 1], [94.6, -20, 1.2], [93.4, -15.4, 0.8], [86, -25.6, 1.1], [128, 19, 1.1], [139.6, 30, 1.2], [127.6, 28, 0.9], [141, 20.6, 1]]) kit.put("reeds", x, WATER, z, x * z, { scale: r });
  for (const [x, z, r] of [[95.5, -17.4, 1], [97.3, -21.6, 1.2], [91, -27, 0.9], [126.4, 23.6, 1], [135.4, 33.6, 1.2]]) kit.put("lilyPads", x, WATER + 0.02, z, x + z, { scale: r });
  for (const [x, z, k] of [[85.6, -20.6, 0.9], [90.2, -22.6, 0.6], [138.4, 26.6, 0.8]]) props.push({ kind: "rock", pos: [x, WATER + 0.2, z], scale: k });

  // (Solid, but too far out to matter to the castle's light: worldLight.ts.)
  const far = (pos: Vec3, size: Vec3, yaw = 0) => boxes.push({ pos, size, color: "#000000", invisible: true, clear: true, rot: [0, yaw, 0] });

  // ---- The isle: a tree, a bench, and nobody ----
  {
    const { x, z, top } = ISLE;
    props.push({ kind: "tree", pos: [x + 1.2, top - 0.15, z + 1.4], scale: 1.35, color: "#3f8a4a" });
    far([x + 1.2, top + 1.8, z + 1.4], [0.7, 3.8, 0.7]);
    kit.put("bench", x - 1.5, top, z - 0.4, W);
    far([x - 1.5, top + 0.25, z - 0.4], [0.7, 0.5, 2]);
    for (const [dx, dz, i] of [[-2.8, 3, 1], [3.6, -1.6, 2]]) {
      kit.put(`monolith${i}`, x + dx, top - 0.3, z + dz, dx, { scale: 0.7 });
      far([x + dx, top + 1, z + dz], [0.8, 2.4, 0.6], dx);
    }
    kit.put("fern", x + 2.6, top - 0.1, z + 3, 1, { scale: 1.4 });
    kit.put("fern", x - 0.4, top - 0.1, z + 3.4, 2, { scale: 1.2 });
    props.push({ kind: "lamp", pos: [x - 2.2, top, z - 2.6], light: true });
    far([x - 2.2, top + 1.2, z - 2.6], [0.22, 2.4, 0.22]);
    labels.push({ pos: [x - 2.8, top - 0.35, z + 1.35], yaw: W, stands: true, width: 1.5, title: "The Far Isle", subtitle: "Nobody comes here. That's the point of it.", color: "#8fd9a0", near: 16 });
  }

  // ---- What's at the bottom ----
  {
    const { x, z, floor } = DROWNED;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const [px, pz] = [x + Math.sin(a) * 5, z + Math.cos(a) * 5];
      kit.put(`monolith${(i % 3) + 1}`, px, floor - 0.3, pz, a + (i % 2) * 0.3, { scale: 0.9 });
      far([px, floor + 1.2, pz], [1.1, 3, 0.7], a);
    }
    kit.put("statue", x, floor - 0.9, z, 0.6);
    far([x, floor + 1.4, z], [1.3, 4, 1.2]);
    for (const [dx, dz, color] of [[2, 1.2, "#7dffd9"], [-2.2, 0.6, "#6fd0ff"], [0.4, -2.4, "#7dffd9"]] as [number, number, string][]) {
      props.push({ kind: "crystal", pos: [x + dx, floor + 0.35, z + dz], scale: 0.6, color });
    }
  }
  return { labels, ladders, lights };
}
