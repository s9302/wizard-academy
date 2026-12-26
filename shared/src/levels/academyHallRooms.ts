// What's in the Great Hall and in the Hourglass Hall before it, and the Great
// Hall's outside. (Their walls and floors: academyHall.ts.)
//
// The four houses' tables run the length of the hall, laid for a feast. The
// teachers' table stands across its end on the dais, under the great west
// window. Candles hang in the air, and the ceiling is bewitched to look like
// the night sky.

import { HOUSES, type HouseId } from "../houses.ts";
import { ANTE, ANTE_BRIDGE, HALL, L1 } from "./academyPlan.ts";
import type { Sorting } from "../sorting.ts";
import { Furnisher } from "./furnish.ts";
import type { Box, Label, Prop, Station } from "./types.ts";

// The way a prop on a wall looks: to the south, north, east, west.
const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const SILL = 4.6; // the Great Hall's windows start this high up
const PLUM = "#4a2a9e"; // the academy's own color

// Each house's table: how far from the middle of the hall.
const TABLES: [HouseId, number][] = [["liondor", -8], ["ravenhand", -3.3], ["simpletonpuff", 3.3], ["snakerins", 8]];
// Its hourglass, on the west wall of the Hourglass Hall.
const HOURGLASSES: [HouseId, number][] = [["snakerins", -58.6], ["ravenhand", -55.8], ["liondor", -47.2], ["simpletonpuff", -44.4]];

// The Sorting Hat's stool: on the dais, beside the owl, looking down the hall.
export const SORTING: Sorting = { pos: [HALL.dais - 1, HALL.daisHigh, HALL.z + 3.6], yaw: E, seat: 0.8 };

export function hallRooms(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[] } {
  const kit = new Furnisher(boxes, props);
  const stations: Station[] = [];
  const labels: Label[] = [];
  const H = HALL;
  const A = ANTE;
  const [n, s] = [H.z - H.half, H.z + H.half];
  const [no, so] = [n - H.wall, s + H.wall]; // the long walls' outsides
  const west = H.x0 - H.wall;
  const bay = (H.x1 - H.x0) / H.bays;
  const line = (i: number) => H.x0 + bay * i; // where the roof's frames stand

  // ---- Outside ----
  for (let i = 0; i < H.bays; i++) {
    const x = line(i + 0.5);
    kit.put("hallWindow", x, SILL, so, S);
    kit.put("hallWindow", x, SILL, no, N);
    if (!i) continue;
    for (const [z, yaw, d] of [[so, S, 1], [no, N, -1]]) {
      kit.put("hallButtress", line(i), 0, z, yaw);
      kit.solid([line(i), 7.3, z + d * 1.25], [1.35, 14.6, 2.5]);
    }
  }
  for (const [name, unit, y] of [["plinth", 4, 0], ["string", 4, 3.6], ["parapet", 2, H.eaves - 0.2]] as const) {
    if (name !== "plinth") kit.row(name, unit, west, so, A.x0, so, y);
    else {
      kit.row(name, unit, west, so, -46.6, so, y); // (not across the terrace door)
      kit.row(name, unit, -43.6, so, A.x0, so, y);
    }
    kit.row(name, unit, A.x0, no, west, no, y);
  }
  kit.put("doorway3", -45.1, 0, so - 0.4, S, { stretch: [2.6 / 3, 3.6 / 3.4, 1.4], color: PLUM });
  kit.put("greatWindow", west, 4.5, H.z, W);
  kit.put("hallGable", west, 0, H.z, W);
  kit.put("hallGable", A.x0, 0, H.z, E);
  kit.put("fleche", line(3), H.ridge + 0.1, H.z);
  kit.solid([line(3), H.ridge + 5, H.z], [1.9, 10, 1.9]);
  // A round turret on each of the west corners. (The stair behind the tapestry
  // comes up in the foot of the northern one. They're a touch slimmer than the
  // model, and turned an eighth, so that neither its ledges nor a window comes
  // through the wall into the hall.)
  for (const z of [H.z - 9, H.z + 9]) {
    const [x, r] = [west - 3.4, 3.95];
    kit.put("hallTurret", x, 0, z, Math.PI / 4, { stretch: [0.96, 1, 0.96] });
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      if (i !== 2) kit.solid([x + Math.sin(a) * (r - 0.3), 11.5, z + Math.cos(a) * (r - 0.3)], [2 * r * Math.tan(Math.PI / 8), 23, 0.6], a);
    }
    for (const [y, h, w] of [[23.3, 0.6, 7], [26, 5, 5], [31, 5, 2.6], [35, 3, 1]]) kit.solid([x, y, z], [w, h, w]);
  }

  // ---- The Great Hall's roof and walls ----
  for (let i = 0; i <= H.bays; i++) kit.in("hallTruss", Math.min(H.x1 - 0.35, Math.max(H.x0 + 0.35, line(i))), 0, H.z, E);
  props.push({ kind: "starryCeiling", pos: [(H.x0 + H.x1) / 2, H.ridge - 0.6, H.z], size: [H.x1 - H.x0, H.half], scale: (H.ridge - H.eaves) / (H.half + H.wall) });
  props.push({ kind: "floatingCandles", pos: [-65, 6.6, H.z], size: [34, 20], scale: 5.6 });
  for (let i = 0; i < H.bays - 1; i++) {
    kit.in("hallWindowIn", line(i + 0.5), SILL, s, N);
    kit.in("hallWindowIn", line(i + 0.5), SILL, n, S);
  }
  kit.in("greatWindow", H.x0, 4.5, H.z, E);
  kit.in("roundel", H.x1, 21.4, H.z, W, { scale: 3.4 });
  // Two great fireplaces on the north side; oak paneling everywhere else.
  const hearths = [line(2), line(4)];
  for (const x of hearths) kit.fireplace(x, 0, n, S, 0.92);
  const panel = (x0: number, z0: number, x1: number, z1: number, y = 0, k = 1) => kit.row("oakPanel", 2.025, x0, z0, x1, z1, y, [k, 1], { inside: true });
  {
    let from = H.x0;
    for (const to of [...hearths, H.x1 + 1.76]) {
      panel(from, n, to - 1.76, n);
      from = to + 1.76;
    }
  }
  panel(H.x1, s, -43.7, s);
  panel(-46.5, s, H.x0, s);
  panel(H.x0, s, H.x0, H.z - 7.55, H.daisHigh, 0.85); // (up to the tapestry)
  // The houses' banners down the walls, between the windows.
  for (let i = 1; i < H.bays; i++) {
    for (const [z, yaw, pair] of [[n + 0.16, S, ["liondor", "ravenhand"]], [s - 0.16, N, ["simpletonpuff", "snakerins"]]] as [number, number, HouseId[]][]) {
      const h = HOUSES[pair[i % 2]];
      props.push({ kind: "banner", pos: [line(i), 11.6, z], yaw, size: [1.5, 4.6], color: h.color, name: h.emblem });
    }
  }
  for (const z of [-6.2, 6.2]) props.push({ kind: "banner", pos: [H.x0 + 0.18, 12.4, H.z + z], yaw: E, size: [1.6, 6], color: PLUM });

  // ---- The house tables ----
  const [t0, t1, unit] = [-79, -50, 3.625];
  const mid = (t0 + t1) / 2;
  TABLES.forEach(([house, dz], j) => {
    const z = H.z + dz;
    const h = HOUSES[house];
    for (let i = 0; i < 8; i++) {
      const x = t0 + (i + 0.5) * unit;
      kit.in("hallTable", x, 0, z, i % 2 ? N : S);
      kit.in(`feast${1 + ((i + j) % 3)}`, x, 0.82, z, (i + (j >> 1)) % 2 ? N : S);
      for (const b of [-1.02, 1.02]) kit.in("hallBench", x, 0, z + b);
    }
    boxes.push({ pos: [mid, 0.825, z], size: [t1 - t0 + 0.1, 0.012, 0.4], color: h.color });
    kit.solid([mid, 0.41, z], [t1 - t0, 0.82, 1.15]);
    for (const b of [-1.02, 1.02]) kit.solid([mid, 0.23, z + b], [t1 - t0, 0.46, 0.4]);
  });

  // ---- The dais: the teachers' table, and the owl ----
  const D = H.daisHigh;
  const tx = -86.7;
  for (let i = 0; i < 4; i++) {
    const z = H.z + (i - 1.5) * unit;
    kit.in("hallTable", tx, D, z, E);
    kit.in(`feast${1 + (i % 3)}`, tx, D + 0.82, z, i % 2 ? E : W);
  }
  boxes.push({ pos: [tx, D + 0.825, H.z], size: [0.4, 0.012, 4 * unit + 0.1], color: PLUM });
  kit.solid([tx, D + 0.41, H.z], [1.15, 0.82, 4 * unit]);
  for (let i = -5; i <= 5; i++) {
    if (i) kit.chair(tx - 1.2, D, H.z + i * 1.28, E, i % 2 ? PLUM : "#8c2a3c", true);
    else {
      kit.in("goldThrone", tx - 1.25, D, H.z, E, { color: "#8c2a3c" });
      kit.solid([tx - 1.25, D + 0.28, H.z], [0.8, 0.56, 0.95]);
      kit.solid([tx - 1.6, D + 1.1, H.z], [0.14, 1.4, 0.95]);
    }
  }
  kit.in("owlLectern", H.dais - 1, D, H.z, E);
  kit.solid([H.dais - 1, D + 0.65, H.z], [0.8, 1.3, 0.9]);
  stations.push({ id: "notices", kind: "tablet", pos: [H.dais - 1.9, D, H.z], label: "The start-of-term notices", tablet: "notices" });
  // The Sorting Hat, on its stool (the hat itself: client/src/levels/SortingHat.ts).
  {
    const [x, y, z] = SORTING.pos;
    kit.in("sortingStool", x, y, z, SORTING.yaw);
    kit.solid([x, y + 0.6, z], [0.44, 1.2, 0.44]);
    stations.push({ id: "sorting", kind: "sorting", pos: [x, y, z], label: "The Sorting Hat" });
    labels.push({ pos: [x + 0.1, y, z - 1.4], yaw: E, stands: true, title: "The Sorting Hat", subtitle: "Which house is yours?", color: "#ffd25a", near: 14, width: 1.1 });
  }
  boxes.push({ pos: [H.dais - 4.6, D + 0.005, H.z], size: [7.2, 0.01, 17], color: "#5a1f3a" });
  for (const z of [-10.2, 10.2]) props.push({ kind: "torch", pos: [H.dais - 0.6, D, H.z + z], light: true });

  // ---- The gallery, and the doors under it ----
  for (const z of [-7.6, 7.6]) kit.in("bench", H.gallery + 2.1, L1, H.z + z, W);
  props.push({ kind: "painting", pos: [H.x1 - 0.1, L1 + 4.3, H.z + 3], yaw: W, size: [4.6, 3], name: "castle|The Academy, before the roof was finished", inside: true });
  for (const z of [H.z - 6.2, H.z + 8.4]) kit.glass(H.x1, L1 + 1.4, z, W, 2.4);
  for (const [z, yaw] of [[n, S], [s, N]]) kit.glass(line(5.5) + 0.4, L1 + 1.3, z, yaw, 2.4);
  // (Two leaves of the great doors, swung back into the hall.)
  kit.put("doorway6", (A.x0 + H.x1) / 2, 0, H.z, E, { stretch: [5 / 6, 6.2 / 6, 1.1], color: PLUM });
  for (const d of [-1, 1]) {
    kit.in("greatDoor", H.x1 - 0.1, 0, H.z + d * 2.66, N, { stretch: [0.83, 0.8, 1] });
    kit.solid([H.x1 - 1.3, 3, H.z + d * 2.66], [2.5, 6, 0.24]);
    for (const z of [5.6, 9.6]) props.push({ kind: "armor", pos: [H.x1 - 0.7, 0, H.z + d * z], yaw: W, color: HOUSES[TABLES[d < 0 ? (z > 6 ? 0 : 1) : z > 6 ? 3 : 2][0]].color });
    for (const z of [5.6, 9.6]) kit.solid([H.x1 - 0.7, 1, H.z + d * z], [0.6, 2, 0.7]);
    props.push({ kind: "sconce", pos: [H.x1 - 0.12, 4.2, H.z + d * 3.9], yaw: W, light: false });
  }
  kit.in("doorway3", (A.x0 + H.x1) / 2, L1, -52.8, E, { stretch: [2.6 / 3, 3.2 / 3.4, 1], color: PLUM });
  // Beams under the gallery.
  for (let i = 0; i < 8; i++) {
    const z = n + ((i + 0.5) * (s - n)) / 8;
    boxes.push({ pos: [(H.gallery + H.x1) / 2, L1 - 0.55, z], size: [H.x1 - H.gallery, 0.3, 0.26], color: "#4e3322" });
  }

  // ---- The Hourglass Hall ----
  const TOP = 14.6;
  for (const [house, z] of HOURGLASSES) {
    const h = HOUSES[house];
    kit.in("hourglass", A.x0, 0, z, E, { color: h.color });
    for (const a of [0, Math.PI / 4]) kit.solid([A.x0 + 1.05, 3, z], [1.76, 6, 1.76], a);
    kit.solid([A.x0 + 0.5, 3, z], [1, 6, 1.6]);
    props.push({ kind: "banner", pos: [A.x0 + 0.14, 13.2, z], yaw: E, size: [1.5, 5], color: h.color, name: h.emblem });
    labels.push({ pos: [A.x0 + 1.6, 6.9, z], title: h.name, color: h.color, near: 9, width: 2.1 });
  }
  labels.push({ pos: [A.x0 + 0.9, 6.7, H.z], width: 2.2, title: "The Great Hall", subtitle: "Mind the candles", color: "#ffd25a", near: 26 });
  // Carpets: from the Hall of Trials' door across to the great doors.
  const red = "#8c2a3c";
  boxes.push({ pos: [-36.6, 0.05, A.door], size: [13.2, 0.03, 2.4], color: red }, { pos: [-37.8, 0.052, (A.door + H.z) / 2], size: [2.4, 0.03, Math.abs(A.door - H.z) + 2.4], color: red }, { pos: [-40.8, 0.051, H.z], size: [3.6, 0.03, 2.4], color: red });
  kit.in("doorway4", A.x1 + 0.1, 0, A.door, W, { stretch: [1, 5.4 / 3.4, 1.7], color: PLUM });
  // The stairs up to the bridge: carpet, and a banister on the open side.
  {
    const [z0, z1] = [-64, ANTE_BRIDGE.z0];
    kit.in("stairCarpet", -31.7, 0, z0, W, { stretch: [(z1 - z0) / 10.6, 1, 1], color: red });
    kit.in("stairRail", -33.27, 0, z0, W, { stretch: [(z1 - z0) / 10.6, 1, 1] });
    const slope = Math.atan2(L1, z1 - z0);
    kit.solid([-33.27, L1 / 2 + 0.6, (z0 + z1) / 2], [0.26, 0.95, Math.hypot(L1, z1 - z0)]);
    boxes[boxes.length - 1].rot = [-slope, 0, 0];
    kit.solid([-33.27, 0.7, z0 - 0.12], [0.44, 1.4, 0.44]);
  }
  // Doors at both ends of the bridge; lamps; the paintings around the walls.
  kit.in("doorway3", A.x1 + 0.1, L1, -52.8, W, { color: PLUM, stretch: [1, 1, 1.7] });
  props.push({ kind: "chandelier", pos: [-36, TOP, -45], size: [2.1, 5], light: true, inside: true }, { kind: "chandelier", pos: [-37.5, TOP, -60.2], size: [1.7, 4.4], light: true, inside: true });
  for (const [x, y, z, yaw] of [[A.x1 - 0.12, 3.4, -39.9, W], [A.x1 - 0.12, 3.4, -47.6, W], [-36, 3.4, -37.72, N], [-38.6, 3.4, -65.28, S]]) props.push({ kind: "sconce", pos: [x, y, z], yaw, light: false });
  panel(A.x0, H.z - 2.7, A.x0, -65.4, 0, 0.8); // (on both sides of the great doors)
  panel(A.x0, -37.6, A.x0, H.z + 2.7, 0, 0.8);
  panel(A.x1, -37.6, A.x0, -37.6, 0, 0.8);
  panel(A.x0, -65.4, -33.6, -65.4, 0, 0.8);
  panel(A.x1, -54.4, A.x1, -45.7, 0, 0.8);
  panel(A.x1, -41.3, A.x1, -37.6, 0, 0.8);
  // The trophy case, and a bench to wait on, between the two doorways.
  kit.in("trophy", A.x1 - 0.55, 0, -49.6, W, { color: "#e8c547" });
  kit.solid([A.x1 - 0.55, 1, -49.6], [0.9, 2, 0.9]);
  kit.in("bench", -36, 0, -38.5, N);
  for (const [x, z] of [[-41.2, -38.4], [-30.9, -38.4], [-41.2, -64.6]]) kit.potted(x, 0, z, 0.8);
  props.push({ kind: "painting", pos: [-36, 9.6, -37.68], yaw: N, size: [5.6, 3.6], name: "landscape|The Hushed Wood, by daylight, for a change", inside: true });
  // Portraits: up the wall by the stairs, over the doors, round the corners.
  const hang = (x: number, y: number, z: number, yaw: number, w = 0.9) => props.push({ kind: "portrait", pos: [x, y, z], yaw, size: [w, w * 1.3], inside: true });
  for (let i = 0; i < 6; i++) {
    const z = -62.6 + i * 1.62;
    const y = L1 * Math.min(1, (z + 64) / 9.5) + 2;
    hang(A.x1 - 0.1, y, z, W, i % 2 ? 0.8 : 1.05);
    if (y < 9) hang(A.x1 - 0.1, y + 1.6, z + 0.7, W, i % 2 ? 0.95 : 0.75);
  }
  for (const [y, z, w] of [[7.4, -40, 1.1], [7.2, -41.7, 0.85], [7.5, -43.4, 1.2], [7.2, -45.2, 0.85], [7.5, -46.9, 1.1], [7.3, -48.6, 0.9], [9.4, -40.8, 0.95], [9.5, -42.6, 0.8], [9.5, -44.4, 1.05], [9.4, -46.2, 0.8], [9.5, -48, 0.95]]) hang(A.x1 - 0.1, y, z, W, w);
  for (const [x, y, w] of [[-41, 6.4, 1], [-39.4, 6.2, 0.8], [-32.6, 6.3, 0.85], [-31, 6.4, 1.05], [-40.6, 8.3, 0.85], [-31.4, 8.5, 0.9]]) hang(x, y, -37.7, N, w);
  for (const [x, y, w] of [[-41, 3, 1.05], [-39.9, 5.2, 0.85], [-41.1, 5.3, 0.8], [-37.2, 5.1, 1.1], [-35.6, 5.3, 0.8], [-38.4, 7.4, 0.9], [-40.4, 7.3, 1], [-36.4, 7.3, 0.85], [-34.4, 7.5, 1.05]]) hang(x, y, -65.3, S, w);
  return { stations, labels };
}
