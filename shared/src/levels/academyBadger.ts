// The way up to Hufflepuff's common room, on foot: steps to a front door on
// the back lawn, a hall in the foot of the tower with something growing in every
// corner, and a stair round its walls. Nobody has to prove anything here.
//
// The last flight comes up under the stair to the dormitories (academyHouses.ts
// leaves the hole in the floor). Everything's in the tower's own terms: u goes
// across it from the academy's side (0 to 10), w from the front wall to the
// back (0 to 11).

import { HOUSES } from "../houses.ts";
import type { Furnisher } from "./furnish.ts";
import { Mason } from "./mason.ts";
import type { Box, Label, Prop } from "./types.ts";

export const HALL_FLOOR = 1.92; // over the stone foot that runs round the tower
export const STAIR_W = 1.8; // how wide the stair is
const DOOR = { wide: 2.6, high: 3.5 };
const STEP_OUT = 1.8; // the doorstep, from the wall out
const WALL = "#857f99";
const LIGHT = "#a5a2bb";
const FLOOR = "#8d8aa6";
const THICK = 0.45; // a step you can walk under

// (x0, z0): the inside corner where u and w are 0. top: the common room's floor.
export function badgerStair(boxes: Box[], props: Prop[], labels: Label[], kit: Furnisher, x0: number, z0: number, top: number): void {
  const m = new Mason(boxes);
  const H = HOUSES.simpletonpuff;
  const [U, W, F, S] = [10, 11, HALL_FLOOR, STAIR_W];
  const X = (u: number) => x0 + u;
  const Z = (w: number) => z0 + w;
  const [south, north, east, west] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
  const mid = X(U / 2);
  const out = Z(-0.5); // the front wall's outside
  const under = top - 0.5; // the hall's ceiling

  // ---- The foot of the tower, hollow ----
  m.box(X(-0.5), X(U + 0.5), 0, F, Z(-0.5), Z(W + 0.5), WALL);
  m.wallX(Z(-0.5), Z(0), X(-0.5), X(U + 0.5), F, top, WALL, [[mid - DOOR.wide / 2, mid + DOOR.wide / 2, F, F + DOOR.high]]);
  m.wallX(Z(W), Z(W + 0.5), X(-0.5), X(U + 0.5), F, top, WALL);
  m.wallZ(X(-0.5), X(0), Z(0), Z(W), F, top, WALL);
  m.wallZ(X(U), X(U + 0.5), Z(0), Z(W), F, top, WALL);
  // The common room's floor, but for where the stair comes up.
  m.slab(under, top, X(0), X(U), Z(0), Z(W), FLOOR, [[X(U - S), X(U), Z(1), Z(8.6)]]);
  kit.planks(X(0), X(U), Z(0), Z(W), F, "#7a5236");
  kit.planks(X(U - S), X(U), Z(8.6), Z(W), top);

  // ---- Up to the door ----
  const steps = 7;
  const run = 2.8;
  const wide = 3.6;
  m.box(mid - wide / 2, mid + wide / 2, 0, F, out - STEP_OUT, out, LIGHT);
  m.steps(mid, out - STEP_OUT - run, 0, 1, run, wide, 0, F - 0.004, steps, LIGHT);
  for (const s of [-1, 1]) {
    const x = mid + s * (wide / 2 - 0.16);
    kit.rail(x, out - STEP_OUT, x, out - 0.45, F);
    kit.potted(mid + s * (wide / 2 + 0.7), 0, out - STEP_OUT - run + 0.4, 0.9);
    props.push({ kind: "sconce", pos: [mid + s * 2.1, F + 2.4, out - 0.05], yaw: north, light: s > 0 });
  }
  kit.put("doorway3", mid, F, out + 0.25, north, { stretch: [DOOR.wide / 3, DOOR.high / 3.4, 0.95], color: H.color });
  labels.push({ pos: [mid, F + 4.9, out - 2.6], title: `${H.name} Tower`, subtitle: "Come in, it's open. It's always open.", color: H.color });

  // ---- The stair: up along the academy's side, over the door, along the outer wall ----
  const y1 = F + 4.7;
  const y2 = y1 + 4.06;
  m.steps(X(S / 2), Z(9.2), 0, -1, 7.4, S, F, y1, 17, LIGHT);
  m.box(X(0), X(S), F, y1, Z(0), Z(S), LIGHT);
  m.steps(X(S), Z(S / 2), 1, 0, U - 2 * S, S, y1, y2, 15, LIGHT, THICK);
  m.box(X(U - S), X(U), y2 - THICK, y2, Z(0), Z(S), LIGHT);
  const last = 8.6 - S;
  m.steps(X(U - S / 2), Z(S), 0, 1, last, S, y2, top, 16, LIGHT, THICK);
  // Its rails. (A slope you can't see is what stops you; the model shows it.)
  const rail = (u: number, w: number, dx: number, dz: number, long: number, y: number, rise: number) => {
    const slope = Math.atan2(rise, long);
    const at: [number, number, number] = [X(u + (dx * long) / 2), y + rise / 2 + 0.6, Z(w + (dz * long) / 2)];
    boxes.push({ pos: at, size: dx ? [Math.hypot(long, rise), 0.95, 0.2] : [0.2, 0.95, Math.hypot(long, rise)], color: LIGHT, rot: dx ? [0, 0, slope] : [-dz * slope, 0, 0], invisible: true });
    kit.in("stairRail", X(u), y, Z(w), Math.atan2(-dz, dx), { stretch: [(long - 0.3) / 10.21, rise / 7.6, 0.8] });
  };
  rail(S - 0.1, 9.1, 0, -1, 7.1, F, 4.51);
  rail(S + 0.1, S - 0.1, 1, 0, U - 2 * S - 0.2, y1, 3.93);
  // (Where the last flight gets near the ceiling, a wall takes over.)
  const wallFrom = 6.3;
  rail(U - S + 0.1, S + 0.1, 0, 1, wallFrom - S - 0.1, y2, ((wallFrom - S) / last) * (top - y2) - 0.06);
  for (let i = 0; i < 16; i++) {
    const w = S + (i * last) / 16;
    const y = y2 + ((top - y2) * i) / 16;
    if (w + last / 16 > wallFrom && y < under) m.box(X(U - S), X(U - S + 0.14), y - 0.2, under, Z(Math.max(w, wallFrom)), Z(w + last / 16), LIGHT);
  }

  // ---- The hall ----
  kit.rug(mid, F, Z(5.6), 4.4, 5.4, H.color);
  props.push({ kind: "painting", pos: [mid, F + 3.4, Z(W - 0.06)], yaw: north, size: [2.2, 2.6], name: `crest|${H.name}`, color: H.color });
  for (const u of [2.9, 7.1]) props.push({ kind: "banner", pos: [X(u), F + 7.6, Z(W - 0.06)], yaw: north, size: [1.4, 4.6], color: H.color, name: H.emblem });
  kit.in("bench", mid, F, Z(W - 0.6), north);
  kit.solid([mid, F + 0.25, Z(W - 0.6)], [2, 0.5, 0.7]);
  for (const [u, w, k] of [[3.3, 10.4, 0.8], [7.5, 10.3, 0.95], [9.3, 10.3, 1.15], [9.4, 3.4, 0.9], [9.4, 0.7, 1.1], [2.5, 0.7, 0.8]]) kit.potted(X(u), F, Z(w), k);
  // Boots off, and a crate of something for whoever comes home hungry.
  kit.in("larderSacks", X(9.2), F, Z(5.2), west);
  kit.solid([X(9.2), F + 0.4, Z(5.2)], [1.2, 0.8, 1.2]);
  kit.in("larderCrate1", X(9.3), F, Z(7.2), west + 0.1);
  kit.in("larderCrate2", X(9.3), F + 0.36, Z(7.2), west - 0.1);
  kit.solid([X(9.3), F + 0.45, Z(7.2)], [0.95, 0.9, 0.95]);
  // Windows (their outsides are the tower's own), and light.
  for (const y of [3.7, 9.3]) kit.glass(X(U), y, Z(5.5), west, 1.7);
  props.push({ kind: "chandelier", pos: [mid, under, Z(6)], size: [1.5, 4.6], light: true, inside: true });
  for (const [u, w, y, yaw, light] of [[3.2, W - 0.02, F + 2.5, north, true], [6.8, W - 0.02, F + 2.5, north, false], [0.02, 5.4, F + 5.2, east, false], [0.02, 1, y1 + 2.4, east, true], [5, 0.02, y1 + 4.6, south, false], [U - 0.02, 1, y2 + 2.3, west, true], [U - 0.02, 9, F + 2.5, west, false]] as [number, number, number, number, boolean][]) {
    props.push({ kind: "sconce", pos: [X(u), y, Z(w)], yaw, light });
  }
}
