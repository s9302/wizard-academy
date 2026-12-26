// Where the house-elves sleep: a low warm room through an arch in the
// kitchens' south wall, next to the ranges. Bunks their own size along the
// back, a fire with cushions round it, and socks on the line.
// (The walls: academyCellars.ts. The bunks: models/elves.py.)

import { CELLAR } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import type { Rect } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop } from "./types.ts";

export const ELVES: Rect = [-79.4, -67.4, -41.2, -35.5];
export const ELVES_TOP = CELLAR + 2.9;
export const ELVES_DOOR: [from: number, to: number, high: number] = [-75.4, -73.6, 2.3];

const F = CELLAR;
const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const BEAM = "#4e3322";
const [x0, x1, z0, z1] = ELVES;

// The lower beds' middles, for the timetables. (Heads to the east.)
export const ELF_BEDS: [number, number][] = [-77.6, -75.5, -73.4, -71.3].map((x) => [x, z1 - 0.52]);
export const ELF_BED_HIGH = 0.38;
const HEARTH = z0 + 3.1;
export const ELF_SEATS: [number, number, number][] = [[x1 - 2.75, HEARTH - 0.75, -2.0], [x1 - 3.05, HEARTH + 0.15, -1.57], [x1 - 2.7, HEARTH + 1.05, -1.1]]; // x, z, yaw (of the cushion)

export function elvesRoom(boxes: Box[], props: Prop[]): { labels: Label[]; lights: PointLightDef[] } {
  const kit = new Furnisher(boxes, props);
  const lights: PointLightDef[] = [];
  const block = (a: number, b: number, y0: number, y1: number, c: number, d: number, color: string) => boxes.push({ pos: [(a + b) / 2, (y0 + y1) / 2, (c + d) / 2], size: [b - a, y1 - y0, d - c], color });
  kit.planks(x0, x1, z0, z1, F);
  // Low beams, and posts against the back wall between the bunks.
  for (const x of [-78.65, -76.55, -74.45, -72.35, -70.25]) block(x - 0.11, x + 0.11, ELVES_TOP - 0.24, ELVES_TOP, z0, z1, BEAM);
  // The arch's wooden frame, on the kitchens' side.
  const [d0, d1, high] = ELVES_DOOR;
  for (const x of [d0 - 0.18, d1]) block(x, x + 0.18, F, F + high, z0 - 0.86, z0 - 0.8, BEAM);
  block(d0 - 0.28, d1 + 0.28, F + high, F + high + 0.22, z0 - 0.88, z0 - 0.8, BEAM);

  // ---- The bunks ----
  ELF_BEDS.forEach(([x, z], i) => {
    kit.in(`elfBunk${1 + (i % 2)}`, x, F, z, N);
    for (const y of [0.32, 1.22]) kit.solid([x, F + y - 0.03, z], [1.7, 0.22, 0.94]);
    for (const s of [-0.8, 0.8]) kit.solid([x + s, F + 1, z], [0.1, 2, 0.94]);
  });
  kit.rug(-75, F + 0.01, z1 - 2, 4.4, 1.5, "#3b5f8c");
  // ---- A low table for a late cup of cocoa ----
  kit.table(-77.2, F, z0 + 1.55, 1.1, 0.8, 0.45);
  kit.in("feast3", -77.2, F + 0.45, z0 + 1.55, S, { scale: 0.32 });
  for (const [dx, dz, color] of [[-0.05, -0.85, "#8a5a9e"], [0.95, 0.1, "#b8692f"]] as [number, number, string][]) {
    kit.in("pouf", -77.2 + dx, F, z0 + 1.55 + dz, 0, { color, scale: 0.8 });
    kit.solid([-77.2 + dx, F + 0.16, z0 + 1.55 + dz], [0.5, 0.32, 0.5]);
  }
  // ---- By the fire ----
  kit.fireplace(x1, F, HEARTH, W, 0.42);
  lights.push({ pos: [x1 - 1.5, F + 1.1, HEARTH], color: "#ff9a4a", intensity: 11, distance: 9 });
  kit.rug(x1 - 2.6, F + 0.01, HEARTH, 2.2, 3, "#8c2a3c");
  ELF_SEATS.forEach(([x, z, yaw], i) => {
    kit.in("pouf", x, F, z, yaw, { color: ["#c9a227", "#3b6f8c", "#4f8a4f"][i] });
    kit.solid([x, F + 0.2, z], [0.6, 0.4, 0.6]);
  });
  // ---- What they own: a cupboard, two trunks, and a great many socks ----
  kit.in("dresser", x0, F, z0 + 3.3, E, { stretch: [0.85, 0.8, 0.9] });
  kit.solid([x0 + 0.27, F + 1.3, z0 + 3.3], [0.54, 2.6, 2.15]);
  kit.in("trunk", x1 - 1.4, F, z1 - 0.36, N, { color: "#6a4a2e" });
  kit.solid([x1 - 1.4, F + 0.24, z1 - 0.36], [1, 0.48, 0.6]);
  kit.in("larderSacks", x1 - 0.75, F, z0 + 0.65, W, { scale: 0.7 });
  kit.solid([x1 - 0.9, F + 0.3, z0 + 0.65], [0.9, 0.6, 0.9]);
  kit.in("sockLine", -74.8, ELVES_TOP - 0.3, z1 - 1.5, 0);
  kit.in("sockLine", -70.6, ELVES_TOP - 0.3, z0 + 0.9, 0, { stretch: [0.8, 1, 1] });
  for (const [x, z, yaw] of [[-77.4, z0 + 0.1, S], [-71.6, z0 + 0.1, S]]) props.push({ kind: "sconce", pos: [x, F + 1.9, z], yaw, light: false });
  props.push({ kind: "painting", pos: [-69.4, F + 1.75, z0 + 0.06], yaw: S, size: [0.95, 0.7], name: "landscape|A fine field of socks", inside: true });
  lights.push({ pos: [-75.6, F + 2.2, z0 + 2.6], color: "#ffc07a", intensity: 13, distance: 10 });

  return { labels: [{ pos: [(d0 + d1) / 2 + 0.1, F + 2.95, z0 - 1.6], title: "The Elves' Dormitory", subtitle: "Quiet, please. They're up at four.", color: "#ffb36a", near: 7, width: 1.6 }], lights };
}
