// What's in the rooms under the castle: the larder corridor with its bowl of
// fruit, the kitchens (their tables stand right under the Great Hall's), the
// cider cellar with its barrels, and the tunnel. (Walls, stairs and secret
// doors: academyCellars.ts.)

import { CELLAR } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import type { Rect } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const RIB = "#8d8aa6";
const BEAM = "#4e3322";
const F = CELLAR;

export type CellarPlan = { corridor: Rect; landing: Rect; kitchen: Rect; cider: Rect; tunnel: Rect[] };

export function cellarRooms(boxes: Box[], props: Prop[], at: CellarPlan): { labels: Label[]; lights: PointLightDef[] } {
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const sconce = (x: number, z: number, yaw: number, y = 2.3) => props.push({ kind: "sconce", pos: [x, F + y, z], yaw, light: false });
  const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string) => boxes.push({ pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [x1 - x0, y1 - y0, z1 - z0], color });
  // A stone rib across a passage or a room that runs north-south.
  const rib = (x0: number, x1: number, z: number, feet: number) => {
    for (const s of [-1, 1]) {
      const x = s < 0 ? x0 : x1 - 0.3;
      block(x, x + 0.3, F, F + feet, z - 0.28, z + 0.28, RIB);
    }
    kit.put("bayArch", (x0 + x1) / 2, F + feet, z, 0, { stretch: [(x1 - x0) / 5.6, 1, 0.55], inside: true });
  };
  // A cask on its end, a stack of crates, sacks.
  const cask = (x: number, z: number, yaw = 0) => {
    kit.in("cask", x, F, z, yaw);
    kit.solid([x, F + 0.85, z], [1.4, 1.7, 1.4]);
  };
  const crates = (x: number, z: number, yaw: number, which: number[]) => {
    which.forEach((n, i) => kit.in(`larderCrate${n}`, x + (i % 2) * 0.05, F + i * 0.36, z - (i % 2) * 0.04, yaw + (i % 2 ? 0.12 : -0.05)));
    kit.solid([x, F + which.length * 0.19, z], [0.95, which.length * 0.38, 0.95]);
  };
  const sacks = (x: number, z: number, yaw: number) => {
    kit.in("larderSacks", x, F, z, yaw);
    kit.solid([x + Math.sin(yaw) * 0.25, F + 0.4, z + Math.cos(yaw) * 0.25], [1.2, 0.8, 1.2]);
  };

  // ---- The foot of the stairs, and the larder corridor ----
  {
    const [x0, x1, z0, z1] = at.corridor;
    const [, lx1, lz0] = at.landing;
    sconce(-38.6, lz0 + 0.1, S);
    sconce(-31.6, lz0 + 0.1, S);
    props.push({ kind: "painting", pos: [-33.4, F + 2.3, lz0 + 0.06], yaw: S, size: [1.7, 1.25], name: "night|The cellars, with the candle out", inside: true });
    props.push({ kind: "armor", pos: [lx1 - 0.7, F, lz0 + 0.7], yaw: -0.8, color: "#8c2a3c" });
    kit.solid([lx1 - 0.7, F + 1, lz0 + 0.7], [0.7, 2, 0.7]);
    cask(-39.9, lz0 + 0.85);
    for (const z of [-48.3, -54.9, -61.4]) rib(x0, x1, z, 1.8);
    // Somebody down here likes pictures of food.
    for (const [z, name, w] of [[-45.6, "landscape|A fine field of turnips", 1.9], [-58, "seascape|Herring, before", 1.9], [-64.4, "dragon|Our second-best cook", 1.7]] as [number, string, number][]) props.push({ kind: "painting", pos: [x0 + 0.06, F + 2, z], yaw: E, size: [w, w * 0.72], name, inside: true });
    for (const z of [-46.9, -56.4, -62.8]) sconce(x1 - 0.1, z, W);
    for (const z of [-49.6, -53.4]) sconce(x0 + 0.1, z, E, 2.1);
    crates(x1 - 0.62, -45.3, E, [1, 2, 3, 1]);
    crates(x1 - 0.62, -44.2, E, [3, 2]);
    crates(x1 - 0.62, -58.4, E, [2, 1, 3]);
    crates(x1 - 0.62, -59.6, E, [1, 3]);
    sacks(x1 - 0.95, -57.1, W);
    sacks(x0 + 0.95, -43.4, E);
    cask(x1 - 0.85, z1 - 0.9);
    for (const z of [-45.8, -58.3]) kit.in("larderPole", x1 - 0.7, -2.6, z, E);
    labels.push({ pos: [(x0 + x1) / 2, F + 3.2, -51.5], title: "The Larder Corridor", subtitle: "Do not touch the art", color: "#ffb36a", near: 6, width: 1.7 });
    void z0;
  }

  // ---- The kitchens ----
  // Four long tables under the four upstairs, ranges along the end wall.
  {
    const [x0, x1, z0, z1] = at.kitchen;
    const top = -1.2;
    const mid = (z0 + z1) / 2;
    const columns = [-76, -70.4, -64.8, -59.2, -53.6, -48];
    for (const z of [mid - 5.65, mid + 5.65]) {
      for (const x of columns) {
        kit.in("pierUp", x, F, z, 0, { stretch: [1, 3.15 / 4.2, 1] });
        kit.solid([x, F + 1.6, z], [0.8, 3.2, 0.8]);
      }
      for (let i = 0; i + 1 < columns.length; i++) kit.put("bayArch", (columns[i] + columns[i + 1]) / 2, F + 3.15, z, 0, { inside: true });
    }
    // Beams across, from wall to wall.
    for (const x of columns) block(x - 0.16, x + 0.16, top - 0.34, top, z0, z1, BEAM);
    const feasts: Record<string, number> = { "0,1": 1, "0,4": 3, "1,3": 2, "2,2": 3, "2,4": 1, "3,0": 2 };
    [-59.5, -54.8, -48.2, -43.5].forEach((z, row) => {
      for (let i = 0; i < 5; i++) {
        const x = -70.2 + i * 3.62;
        kit.in("hallTable", x, F, z);
        const what = feasts[`${row},${i}`];
        if (what) kit.in(`feast${what}`, x, F + 0.82, z, row % 2 ? N : S);
      }
      kit.solid([-62.96, F + 0.41, z], [18.1, 0.82, 1.1]);
    });
    for (const [x, n] of [[-68.6, 1], [-61.4, 2]]) {
      kit.in(`prepTable${n}`, x, F, mid, n === 1 ? S : N);
      kit.solid([x, F + 0.46, mid], [3.4, 0.92, 1.35]);
      kit.in("larderPole", x, top - 0.34, mid, S);
    }
    for (const z of [mid - 3.75, mid, mid + 3.75]) {
      kit.in("kitchenRange", x0, F, z, E);
      kit.solid([x0 + 0.6, F + 1.2, z], [1.2, 2.4, 3.6]);
      lights.push({ pos: [x0 + 2, F + 1, z], color: "#ff9a4a", intensity: 9, distance: 9 });
    }
    kit.in("panRack", x0 + 3.1, top, mid, E);
    for (const [x, z, yaw] of [[x1, -57.4, W], [x1, -46.4, W], [-50.4, z0, S], [-50.4, z1, N], [-75, z1, N]]) {
      kit.in("dresser", x, F, z, yaw);
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      kit.solid([x + s * 0.29, F + 1.6, z + c * 0.29], Math.abs(s) > 0.5 ? [0.58, 3.2, 2.5] : [2.5, 3.2, 0.58]);
    }
    crates(-78.9, z1 - 0.7, 0, [1, 2, 3]);
    crates(-77.8, z1 - 0.7, 0, [3, 1]);
    sacks(-79.1, z1 - 2.3, E);
    sacks(-47.4, z0 + 1.1, W);
    cask(-46.8, z1 - 0.9);
    for (const x of [-70.4, -59.2]) props.push({ kind: "chandelier", pos: [x, top - 0.34, mid], size: [1.3, 1.1], light: false, inside: true });
    for (const x of [-73.2, -62, -56.4]) for (const [z, yaw] of [[z0 + 0.1, S], [z1 - 0.1, N]]) sconce(x, z, yaw, 2.6);
    props.push({ kind: "npc", talk: "dumpling", pos: [-57.6, F, mid - 0.3], yaw: E });
    for (const [x, z, r] of [[-75.5, mid + 1.8, 1], [-65, mid + 1.7, 1.1], [-66, mid - 5, 0.8]]) props.push({ kind: "student", name: "Kitchen hand", pos: [x, F, z], yaw: x % 2, scale: r });
    for (const x of [-73, -62.5, -52]) lights.push({ pos: [x, F + 3.7, mid], color: "#ffc07a", intensity: 34, distance: 17 });
    labels.push({ pos: [x1 - 2.2, F + 3.6, mid], title: "The Kitchens", subtitle: "You didn't see this", color: "#ffb36a", near: 7, width: 1.7 });
  }

  // ---- The cider cellar ----
  // Barrels up both walls, and one great barrel at the end that isn't full.
  {
    const [x0, x1, , z1] = at.cider;
    for (const z of [-59.6, -54.9, -49.1, -44.2]) rib(x0, x1, z, 2.1);
    for (const z of [-56.8, -52.8, -48.8, -44.9]) {
      kit.in("caskRack", x1, F, z, W);
      kit.solid([x1 - 0.85, F + 1.7, z], [1.7, 3.4, 3.5]);
    }
    for (const z of [-57.4, -47.6]) {
      kit.in("caskRack", x0, F, z, E);
      kit.solid([x0 + 0.85, F + 1.7, z], [1.7, 3.4, 3.5]);
    }
    kit.in("bigBarrel", -37.6, F, z1, N);
    cask(x0 + 0.85, z1 - 0.9, 0.4);
    sconce(x0 + 0.1, -54.05, E);
    sconce(x0 + 0.1, -49.95, E);
    sconce(-35.1, z1 - 0.1, N, 2.9);
    props.push({ kind: "candle", pos: [x0 + 0.85, F + 1.72, z1 - 0.9], scale: 1.4 });
    labels.push({ pos: [-37.6, F + 3.5, z1 - 1.4], title: "The Cider Cellar", subtitle: "Eighteen barrels, all full. Nearly.", color: "#c98a4a", near: 7, width: 1.7 });
  }

  // ---- The tunnel ----
  // Lanterns, stones, and things that glow by themselves.
  {
    const glow = (x: number, z: number, scale: number, color: string) => props.push({ kind: "crystal", pos: [x, F, z], scale, color });
    for (const [x, z, s, c] of [[-38.5, -36, 0.45, "#6fd0ff"], [-36.7, -26.4, 0.55, "#9adf7a"], [-46, -20, 0.5, "#6fd0ff"], [-57.6, -18, 0.4, "#c58fff"], [-64.4, -20, 0.55, "#9adf7a"], [-70.9, -12, 0.5, "#6fd0ff"], [-69.1, -2.4, 0.45, "#9adf7a"]] as [number, number, number, string][]) glow(x, z, s, c);
    for (const [x, z, s] of [[-36.8, -33, 0.7], [-38.4, -23, 0.8], [-51, -18.1, 0.7], [-60.5, -19.9, 0.8], [-71, -16.4, 0.8], [-69.2, -7.6, 0.7]]) props.push({ kind: "rock", pos: [x, F, z], scale: s * 0.5 });
    for (const [x, z] of [[-36.55, -39.4], [-38.65, -29.2], [-54.2, -20.05], [-70.95, 1.2]]) kit.in("toadstool", x, F, z, x, { scale: 0.9, color: "#6fd0ff" });
    for (const [x, z, yaw] of [[-36.35, -30.6, W], [-55, -20.25, S], [-68.75, -5.4, W], [-37.6, -17.75, N]]) sconce(x, z, yaw, 1.9);
  }
  return { labels, lights };
}
