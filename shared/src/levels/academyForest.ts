// The Forbidden Forest, west of the castle: through the gate by the
// groundskeeper's hut, and then as far as you dare. Paths lead from clearing to
// clearing, each with somebody living in it (forestLife.ts): the hippogriff's
// paddock and the thestrals near the edge, then the centaurs' glade, the
// unicorns' pool, Grawp's clearing, and at the far end the hollow of the spiders.
//
// Unlike the castle it isn't built of blocks. It's a height for every spot, and
// a list of what grows there, worked out once from a fixed seed: so the server,
// which moves the animals between the trees, knows the same forest you see.

import type { Vec3 } from "../protocol.ts";
import { GROUNDS } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { bumps, ramp, rolling } from "./noise.ts";
import type { Box, Label, PointLightDef, Prop, Wood, WoodTree, Zone } from "./types.ts";

// The gate in the wall at the edge of the castle's lawn (z from, z to).
export const WOOD_GATE: [number, number] = [9.4, 13.6];
export const GATE_Z = (WOOD_GATE[0] + WOOD_GATE[1]) / 2;

const [X0, X1, Z0, Z1] = [-237.5, GROUNDS.x0 - 1.5, -83, 46]; // (it begins where the lawn's own ground ends; whole steps of 1.5 m each way, see gridOf)
const FENCE = 3; // m inside the edge: as far as you get

// The clearings: where, how wide, how high its floor is, and how much sky you
// see from it (0: none). slope: over how many meters the land around comes down to it.
type Clearing = { x: number; z: number; r: number; y: number; sky: number; slope: number };
const clearing = (x: number, z: number, r: number, y: number, sky: number, slope = 7): Clearing => ({ x, z, r, y, sky, slope });
export const PLACES = {
  paddock: clearing(-125, 20, 9, 0.2, 0.7),
  thestrals: clearing(-138, -48, 10, 0.4, 0.35),
  deer: clearing(-151, -14, 8, 0.7, 0.45),
  centaurs: clearing(-173, -47, 13.5, 1.6, 0.8),
  pool: clearing(-194, -13, 12, 0.6, 0.65),
  grawp: clearing(-159, 21, 13.5, 1.0, 0.7),
  spiders: clearing(-211, -50, 14, -5.2, 0.12, 13),
};
export type PlaceId = keyof typeof PLACES;
const CLEARINGS = Object.values(PLACES);
const POOL = { x: PLACES.pool.x - 3, z: PLACES.pool.z - 2, r: 4.6 };

type Point = [x: number, z: number];
const at = (id: PlaceId): Point => [PLACES[id].x, PLACES[id].z];
export const PATHS: Point[][] = [
  [[X1, GATE_Z], [-116, 9], [-130, 0], [-141, -8], at("deer"), [-170, -18], at("pool")],
  [[-116, 9], [-119, 15], at("paddock")],
  [[-130, 0], [-131, -24], at("thestrals")],
  [at("thestrals"), [-155, -53], at("centaurs")],
  [at("centaurs"), [-182, -31], at("pool")],
  [at("centaurs"), [-190, -55], at("spiders")],
  [at("deer"), [-149, 4], at("grawp")],
  [at("grawp"), [-177, 12], at("pool")],
];

// How far it is to the nearest path. (They wander a little: nobody laid them.)
function path(x: number, z: number): number {
  const w = 1.6 * ramp(X1, X1 - 14, x);
  const [px, pz] = [x + w * bumps(x / 9, z / 9), z + w * bumps(x / 9 + 40, z / 9)];
  let best = Infinity;
  for (const way of PATHS) {
    for (let i = 0; i + 1 < way.length; i++) {
      const [[ax, az], [bx, bz]] = [way[i], way[i + 1]];
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(px - ax - dx * t, pz - az - dz * t));
    }
  }
  return best;
}

export function forestHeight(x: number, z: number): number {
  const rough = ramp(0.8, 3.5, path(x, z));
  let y = 1.5 * rolling(x / 33 + 3, z / 33, 2) + 0.4 * rough * rolling(x / 7, z / 7, 2) + 1.4 * ramp(-125, -190, x);
  // Round the far sides the land rises steeply: that's the end of it.
  const edge = Math.min(x - X0, z - Z0, Z1 - z) + 2.5 * bumps(x / 12, z / 12);
  y += 9 * (1 - ramp(2.5, 15, edge));
  for (const c of CLEARINGS) {
    const d = Math.hypot(x - c.x, z - c.z);
    const k = 1 - ramp(c.r * 0.7, c.r + c.slope, d);
    if (k > 0) y += (c.y + 0.25 * bumps(x / 6, z / 6) - y) * k;
  }
  y -= 0.75 * (1 - ramp(POOL.r * 0.55, POOL.r * 1.15, Math.hypot(x - POOL.x, z - POOL.z)));
  y -= 0.1 * (1 - ramp(0.6, 1.5, path(x, z))); // (trodden down)
  // Level with the lawn, where it begins.
  return -0.05 + (y + 0.05) * ramp(X1 - 1.5, X1 - 15, x);
}

// How dark it is under the trees.
function gloom(x: number, z: number): number {
  let sky = 1 - ramp(X1 - 3, X1 - 20, x);
  for (const c of CLEARINGS) sky = Math.max(sky, c.sky * (1 - ramp(c.r * 0.55, c.r + 3, Math.hypot(x - c.x, z - c.z))));
  return 1 - sky;
}

let seed = 52413;
const rand = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];

const trees: WoodTree[] = [];
const growth: WoodTree[] = [];
const solids: Wood["solids"] = [];
const plant = (list: WoodTree[], model: string, x: number, z: number, s: number, r = 0): WoodTree => {
  // (A thick trunk goes down to the lowest ground around it.)
  const y = Math.min(...(r ? [[r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]]).map(([dx, dz]) => forestHeight(x + dx, z + dz))) - 0.1 * s;
  const t = { model, x, y, z, yaw: rand(0, Math.PI * 2), s, r, tone: rand() };
  list.push(t);
  return t;
};
// How far inside a clearing (below 0) or outside all of them.
const outside = (x: number, z: number): number => Math.min(...CLEARINGS.map((c) => Math.hypot(x - c.x, z - c.z) - c.r));
const fromHollow = (x: number, z: number): number => Math.hypot(x - PLACES.spiders.x, z - PLACES.spiders.z);

// Dead trees stand round the spiders' hollow, but for where the path comes in.
const DEAD = 10;
const ring: WoodTree[] = [];
for (let i = 0; i < DEAD; i++) {
  const a = ((i + 0.5) / DEAD) * Math.PI * 2 + rand(-0.08, 0.08);
  const r = rand(9.8, 11.4);
  ring.push(plant(trees, `snag${1 + (i % 3)}`, PLACES.spiders.x + Math.cos(a) * r, PLACES.spiders.z + Math.sin(a) * r, rand(0.95, 1.25), 0.42));
}
// The rest: one to every patch of ground of 4.7 m, somewhere in it.
const PATCH = 4.7;
for (let x = X0 + 1; x < X1 - 4; x += PATCH) {
  for (let z = Z0 + 1; z < Z1 - 1; z += PATCH) {
    const [px, pz] = [x + rand(0.4, PATCH - 0.4), z + rand(0.4, PATCH - 0.4)];
    const [kind, size, skip] = [rand(), rand(0.86, 1.16), rand()];
    if (skip < 0.08 || px > X1 - 4 || path(px, pz) < 2.5 || outside(px, pz) < 0.6) continue;
    const deep = ramp(X1 - 6, X1 - 24, px);
    if (rand() > 0.35 + deep) continue;
    if (kind > deep) plant(trees, pick(["tree1", "tree2", "tree3"]), px, pz, size * 1.35, 0.36);
    else if (fromHollow(px, pz) < 26 && rand() < 0.55) plant(trees, pick(["snag1", "snag2", "snag3"]), px, pz, size * 1.1, 0.42);
    else if (rand() < 0.4) plant(trees, pick(["fir1", "fir2"]), px, pz, size, 0.42);
    else plant(trees, pick(["oldTree1", "oldTree2", "oldTree3"]), px, pz, size, 0.66);
  }
}

// What grows at their feet.
for (let i = 0; i < 9000 && growth.length < 2300; i++) {
  const [x, z] = [rand(X0 + 5, X1 - 1), rand(Z0 + 5, Z1 - 5)];
  // In patches, more of it along the paths, less in the clearings.
  const thick = 0.5 + 0.9 * bumps(x / 8 + 9, z / 8) + 0.3 * (1 - ramp(2, 6, path(x, z)));
  if (rand() > thick || path(x, z) < 1.7 || fromHollow(x, z) < 15 || (outside(x, z) < -2 && rand() < 0.75)) continue;
  if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r * 1.15 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 0.35)) continue;
  if (i % 14 === 0) plant(growth, pick(["bush1", "bush2"]), x, z, rand(0.7, 1.35));
  else plant(growth, "fern", x, z, rand(0.9, 1.9));
}

export const FOREST: Wood = {
  area: [X0, X1, Z0, Z1],
  height: forestHeight,
  path,
  gloom,
  trees,
  growth,
  solids,
  pool: { ...POOL, y: PLACES.pool.y - 0.22 },
};

// What's in the clearings, the gate, and its signs.
export function forest(boxes: Box[], props: Prop[]): { labels: Label[]; lights: PointLightDef[] } {
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const put = (name: string, x: number, z: number, yaw: number, scale = 1, up = 0, color?: string) =>
    kit.put(name, x, forestHeight(x, z) + up, z, yaw, { scale, ...(color ? { color } : {}) });
  const block = (x: number, z: number, size: Vec3, yaw = 0) => solids.push({ pos: [x, forestHeight(x, z) + size[1] / 2 - 0.3, z], size, yaw });

  // ---- The gate ----
  const G = GROUNDS.x0;
  kit.put("gateArch", G, 0, GATE_Z, Math.PI / 2, { color: "#2f4a33" });
  for (const t of [-1, 1]) {
    kit.solid([G, 2.2, GATE_Z + t * 1.82], [0.8, 4.4, 0.84]);
    // (Between the arch and the ends of the wall there's nothing to squeeze through.)
    kit.solid([G, 3, GATE_Z + t * 2.3], [0.5, 6, 0.4]);
    lights.push({ pos: [G + 0.9, 2.9, GATE_Z + t * 2.1], color: "#9fd0a8", intensity: 6, distance: 8 });
  }
  labels.push({ pos: [G + 2.4, 0, GATE_Z - 3.4], yaw: Math.PI / 2, stands: true, width: 2.3, title: "The Forbidden Forest", subtitle: "Out of bounds to all students. You have been told.", color: "#8fbf8a", near: 34 });
  labels.push({ pos: [-88.9, 0, 16.2], yaw: Math.PI / 2, stands: true, title: "Into the Forest", subtitle: "West, past the pumpkins. Walk softly, keep to the path, and don't follow the spiders.", color: "#8fbf8a", near: 16 });
  for (const [i, [x, z]] of [[-88.6, 13.8], [-90.4, 13.4], [-92.1, 12.7], [-93.9, 12.5], [-95.8, 12.1], [-97.6, 11.9], [-99.4, 11.6], [-101.3, 11.6]].entries()) {
    boxes.push({ pos: [x, 0.02, z], size: [0.8 + (i % 3) * 0.09, 0.1, 0.68 + (i % 2) * 0.13], color: "#9c9384", rot: [0, i * 1.9, 0] });
  }

  // ---- The end of it ----
  const wall = (x0: number, x1: number, z0: number, z1: number) =>
    solids.push({ pos: [(x0 + x1) / 2, 8, (z0 + z1) / 2], size: [x1 - x0, 34, z1 - z0], yaw: 0 });
  wall(X0 + FENCE - 1, X0 + FENCE, Z0, Z1);
  wall(X0, G, Z0 + FENCE - 1, Z0 + FENCE);
  wall(X0, G, Z1 - FENCE, Z1 - FENCE + 1);

  // ---- The centaurs' stones ----
  const C = PLACES.centaurs;
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const [x, z] = [C.x + Math.cos(a) * 8.6, C.z + Math.sin(a) * 8.6];
    if (path(x, z) < 1.4) continue;
    put(`starStone${1 + (i % 2)}`, x, z, Math.PI / 2 - a, 1.1);
    block(x, z, [1.2, 3, 0.7], Math.PI / 2 - a);
  }

  // ---- What Grawp has pulled up ----
  const log = (name: string, x: number, z: number, yaw: number, s: number) => {
    put(name, x, z, yaw, s);
    block(x, z, [(name === "log1" ? 5.8 : 4.1) * s, 1.25 * s + 0.3, 1.2 * s], yaw);
  };
  const W = PLACES.grawp;
  log("log1", W.x - 7.5, W.z + 5.5, 0.7, 1.35);
  log("log2", W.x + 7.6, W.z + 6.4, 2.3, 1.4);
  log("log1", W.x + 1.5, W.z + 10.6, 0.1, 1.3);
  log("log2", W.x - 6.5, W.z - 9.5, 0.5, 1.3);
  // And a few that fell by themselves.
  for (const [i, [x, z]] of ([[-122, -8], [-143, -30], [-165, -30], [-183, -40], [-142, 14], [-180, 2], [-205, -26], [-121, 34], [-160, -66], [-196, 14]] as Point[]).entries()) {
    if (path(x, z) > 3) log(i % 2 ? "log1" : "log2", x, z, i * 1.3, 1);
  }

  // ---- The spiders' hollow ----
  const S = PLACES.spiders;
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length];
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
    if (path(x, z) > 2.6) put(`web${1 + (i % 2)}`, x, z, yaw, Math.hypot(b.x - a.x, b.z - a.z) / 4.2, 2.9);
    put(`cocoon${1 + (i % 2)}`, a.x + (S.x - a.x) * 0.14, a.z + (S.z - a.z) * 0.14, i, 1, 4.6);
  }
  for (const [dx, dz, s] of [[-6, 3, 1.1], [-7, -2.5, 0.9], [-3.5, 6.5, 0.8], [2, -7, 1], [4.5, 6, 0.7]]) put("eggs", S.x + dx, S.z + dz, dx, s);
  // On the way there, more and more of them, from tree to tree.
  let webs = 0;
  for (const [i, a] of trees.entries()) {
    if (webs >= 34 || fromHollow(a.x, a.z) > 40 || fromHollow(a.x, a.z) < 13) continue;
    const b = trees.find((t, k) => k > i && Math.abs(Math.hypot(t.x - a.x, t.z - a.z) - 4.6) < 1.5);
    if (!b) continue;
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    if (path(x, z) < 1.9) continue;
    put(`web${1 + (webs++ % 2)}`, x, z, Math.atan2(-(b.z - a.z), b.x - a.x), Math.hypot(b.x - a.x, b.z - a.z) / 4.3, rand(2.2, 3.6));
    if (webs % 3 === 0) put(`cocoon${1 + (webs % 2)}`, x, z, webs, 0.9, 5.4);
  }

  // ---- The unicorns' pool ----
  props.push({ kind: "water", pos: [POOL.x, FOREST.pool.y, POOL.z], size: [POOL.r * 2.1, POOL.r * 2.1], color: "#2f6f7a" });

  // ---- Small things ----
  // Mushrooms that glow, along the paths: more, and colder, the deeper you go.
  let caps = 0;
  for (let i = 0; i < 2600 && caps < 95; i++) {
    const [x, z] = [rand(X0 + 8, X1 - 8), rand(Z0 + 8, Z1 - 8)];
    const p = path(x, z);
    if (p < 1.5 || p > (i % 3 ? 3.4 : 9) || rand() > gloom(x, z) || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r * 1.2) continue;
    caps++;
    const cold = ramp(-115, -200, x) + rand(-0.3, 0.3);
    put("glowcaps", x, z, rand(0, 6), rand(0.7, 1.5), 0, cold < 0.45 ? "#8fffc0" : cold < 0.8 ? "#6fd8ff" : "#b08cff");
  }
  for (let i = 0; i < 90; i++) {
    const [x, z] = [rand(X0 + 8, X1 - 6), rand(Z0 + 8, Z1 - 8)];
    if (path(x, z) < 1.6 || fromHollow(x, z) < 12) continue;
    if (i % 3) put("toadstool", x, z, rand(0, 6), rand(0.7, 1.3), 0, pick(["#b3382c", "#c98a3a", "#8a5a9e"]));
    else {
      const s = rand(0.7, 1.5);
      put(pick(["rock1", "rock2", "rock3"]), x, z, rand(0, 6), s);
      if (s > 0.9) block(x, z, [1.1 * s, 0.75 * s + 0.3, 1.1 * s]);
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3;
    const [x, z] = [POOL.x + Math.cos(a) * POOL.r * rand(1.15, 1.5), POOL.z + Math.sin(a) * POOL.r * rand(1.15, 1.5)];
    if (path(x, z) > 1.5) put(i % 3 ? "flowers2" : "rock2", x, z, a, i % 3 ? 1 : 0.7, 0, i % 3 ? "#e8f0ff" : undefined);
  }
  return { labels, lights };
}

export const HOLLOW_ZONE: Zone = { min: [PLACES.spiders.x - 9, -5.5, PLACES.spiders.z - 9], max: [PLACES.spiders.x + 9, 1, PLACES.spiders.z + 9] }; // (for the map of secrets)
