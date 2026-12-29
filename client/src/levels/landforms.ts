// The shape of the country around a map (outskirts.ts draws it), and of the
// lake below the castle, which is a part of it you can get to. Only numbers in
// here: the drawing, the physics and the test scripts all ask it how high the
// ground is.

import RAPIER from "@dimforge/rapier3d-compat";
import { bumps, ramp, rolling } from "../../../shared/src/levels/noise.ts";
import { floorBelow } from "../../../shared/src/levels/geometry.ts";
import type { Box, Level, Mere, Wood } from "../../../shared/src/levels/types.ts";

export { bumps, ramp, rolling };

export type Land = {
  // Where it lies: level with the map's floor outside its walls ("beside"),
  // under its cliffs ("cliff"), or far below a map that floats ("below").
  lies: "beside" | "cliff" | "below";
  drop: number; // meters down to it (not "beside")
  colors: [low: string, high: string, rock: string];
  hills: number; // meters
  peaks: number;
  snow?: number; // white above this height
  water?: string; // its color...
  waterAt?: number; // ...and how high it stands above the land's own level
  sea?: boolean; // water nearly everywhere
  mesas?: boolean;
  clouds?: boolean; // a floor of clouds instead of land
  embers?: boolean; // glowing cracks
  wood: number; // how much of it is wooded, 0..1
  pines: number; // how many of the trees are pines, 0..1
  leaf: string;
};

export const MEADOW: Land = { lies: "beside", drop: 0, colors: ["#6a9a52", "#5f7f4a", "#7d7a80"], hills: 16, peaks: 120, snow: 74, water: "#2f6f93", waterAt: -2.2, wood: 0.5, pines: 0.45, leaf: "#3f7a3c" };
const FOREST: Land = { ...MEADOW, colors: ["#587f45", "#4a6d3c", "#77747a"], wood: 0.95, pines: 0.6, leaf: "#37693a" };
const DESERT: Land = { lies: "beside", drop: 0, colors: ["#bfa676", "#b08f62", "#9a6e4c"], hills: 12, peaks: 64, mesas: true, wood: 0.07, pines: 0, leaf: "#77784a" };
const CANYON: Land = { ...DESERT, colors: ["#c08a5c", "#a9683f", "#9b4f34"], peaks: 84, wood: 0.05 };
const ASH: Land = { lies: "beside", drop: 0, colors: ["#4a434b", "#3b353d", "#2f2a33"], hills: 14, peaks: 120, embers: true, wood: 0.12, pines: 1, leaf: "#2b2a2e" };
const SNOW: Land = { lies: "below", drop: 26, colors: ["#dfe7f0", "#e9eff6", "#6e7486"], hills: 16, peaks: 130, snow: -99, wood: 0.35, pines: 1, leaf: "#3d5a57" };
const SEA: Land = { ...MEADOW, water: "#1f5f7f", waterAt: -1.6, sea: true, peaks: 80, wood: 0.35 };
const CLOUDS: Land = { lies: "below", drop: 9, colors: ["#ffffff", "#ffffff", "#77788a"], hills: 0, peaks: 95, snow: 34, clouds: true, wood: 0, pines: 1, leaf: "#3f6a4a" };
export const VALLEY: Land = { ...MEADOW, lies: "below", drop: 46, waterAt: 1.5, wood: 0.6 };
const LAKE: Land = { ...MEADOW, lies: "cliff", drop: 19, colors: ["#5f8a4a", "#567545", "#77747e"], waterAt: 2.4, hills: 22, peaks: 150, snow: 92, wood: 0.8, pines: 0.7, leaf: "#35653c" };

export const WHERE: Record<string, Land> = {
  academy: LAKE,
  pit: DESERT, arena: DESERT, quarry: CANYON, canyon: CANYON,
  ziggurat: FOREST, treetops: FOREST, canopy: FOREST, temple: FOREST, graveyard: FOREST, trial9: FOREST,
  forge: ASH, magma: ASH, trial7: ASH, spire: ASH,
  harbor: SEA, lagoon: SEA,
  drowned: FOREST,
  brokenskies: { ...CLOUDS, drop: 0, peaks: 120 }, citadel: CLOUDS, skyspires: CLOUDS, skyrun: CLOUDS,
  trial8: SNOW,
  kalach: { ...SNOW, lies: "beside", drop: 0 }, toujane: DESERT, crossfire: DESERT, hill493: FOREST, pipeline: FOREST,
  trial1: VALLEY, trial2: VALLEY, trial3: VALLEY, trial4: VALLEY, trial5: VALLEY, trial6: VALLEY,
};

// ---- Heights ----

// Mountain ridges, 0..1: sharp along their tops.
function ridges(x: number, z: number): number {
  let [sum, size, k, carry] = [0, 0.54, 1, 1];
  for (let i = 0; i < 5; i++) {
    const r = 1 - Math.abs(bumps(x * k + i * 31.7, z * k + i * 11.9));
    const v = r * r * carry;
    sum += v * size;
    carry = Math.min(1, v * 1.6);
    size *= 0.5;
    k *= 2.1;
  }
  return sum;
}

export type Rect = { x: number; z: number; hx: number; hz: number };

// How high the land is at a spot (from the map's floor), before water fills it.
export function landHeight(land: Land, r: Rect, x: number, z: number, shift: number): number {
  const d = Math.hypot(Math.max(0, Math.abs(x - r.x) - r.hx), Math.max(0, Math.abs(z - r.z) - r.hz));
  const [sx, sz] = [x + shift, z - shift * 0.7];
  if (land.clouds) {
    const puffs = 3.4 * rolling(sx / 34, sz / 34, 4) + 7 * ramp(60, 300, d) * rolling(sx / 90, sz / 90, 2);
    const peak = -land.drop - 40 + land.peaks * ramp(120, 300, d) * ridges(sx / 190, sz / 190) * 1.35;
    return Math.max(-land.drop + puffs, peak);
  }
  // Open on some sides, walled in by mountains on others.
  const way = Math.atan2(z - r.z, x - r.x);
  const open = 0.62 + 0.38 * Math.sin(way * 2 + shift) + 0.2 * Math.sin(way * 5 + shift * 3);
  let h = 3 * ramp(4, 36, d) * rolling(sx / 36, sz / 36, 3);
  h += ramp(26, 150, d) * land.hills * (0.5 + 0.9 * rolling(sx / 105, sz / 105, 3));
  if (land.mesas) {
    // Flat-topped rocks: the land rises in steps.
    const m = ramp(38, 120, d) * Math.max(0, rolling(sx / 82, sz / 82, 4) + 0.12) * land.peaks * 1.5;
    const step = 17;
    const f = m / step - Math.floor(m / step);
    h += (Math.floor(m / step) + ramp(0.55, 0.95, f)) * step;
  } else h += ramp(110, 290, d) * land.peaks * ridges(sx / 200, sz / 200) * Math.max(0.12, open);
  if (land.sea) {
    // Water all round, a few islands, a coast far behind.
    const isles = Math.max(0, rolling(sx / 70, sz / 70, 3) - 0.42) * 40 * ramp(24, 70, d);
    h = -5 * ramp(0, 7, d) + isles + ramp(190, 320, d) * (h + 6);
  }
  if (land.lies === "cliff") {
    // Crags down to a lake, and the far shore beyond it.
    const lake = 7 * ramp(8, 26, d) * (1 - ramp(78, 150, d)) * (0.75 + 0.8 * rolling(sx / 60, sz / 60, 2));
    const crag = 1 - ramp(0, 13, d + 3.2 * rolling(sx / 9, sz / 9, 3) * ramp(0, 4, d));
    h = -land.drop + crag * (land.drop - 0.7) + (h - lake) * ramp(9, 40, d);
  } else if (land.lies === "below") h += -land.drop - 6 * ramp(0.1, 0.5, rolling(sx / 130, sz / 130, 2));
  return h;
}

// The map's outline and floor. floats: all of it, not just its ground.
export function extent(boxes: Box[], floats: boolean): Rect & { floor: number } {
  const map = boxes.find((b) => b.solid); // (its street level is at height 0)
  if (map) return { x: map.pos[0], z: map.pos[2], hx: map.size[0] / 2, hz: map.size[2] / 2, floor: 0 };
  const real = boxes.filter((b) => !b.invisible && !b.part);
  const big = floats ? real : [real.reduce((a, b) => (!b.rot && b.size[0] * b.size[2] > a.size[0] * a.size[2] ? b : a))];
  // (Ground made of several pieces, like the academy's.)
  const floor = big[0].pos[1] + big[0].size[1] / 2;
  const of = floats ? real : real.filter((b) => !b.rot && b.size[0] * b.size[2] > 60 && Math.abs(b.pos[1] + b.size[1] / 2 - floor) < 1.5);
  const side = (a: 0 | 2, s: 1 | -1): number => s * Math.max(...of.map((b) => s * b.pos[a] + b.size[a] / 2));
  const [x0, x1, z0, z1] = [side(0, -1), side(0, 1), side(2, -1), side(2, 1)];
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, floor: floats ? Math.min(...real.map((b) => b.pos[1] - b.size[1] / 2)) : floor };
}

// How a level's land lies: what kind, where the map's own ground ends, and its
// height anywhere.
export type Lie = { land: Land; r: Rect; base: number; shift: number; waterLine: number; height: (x: number, z: number) => number };
export function lieOf(level: Level): Lie {
  const land = WHERE[level.id] ?? (level.id.startsWith("trial") ? VALLEY : MEADOW);
  const r = extent(level.boxes, land.lies === "below");
  const shift = [...level.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7); // every map has its own
  // (An arena full of water: its floor is the bottom of that, and the land around
  // is level with its shores.)
  const base = level.mere?.built ? 0 : r.floor;
  const { wood, knoll } = level;
  return {
    land, r, base, shift,
    waterLine: land.water ? base - (land.lies === "beside" ? 0 : land.drop) + (land.waterAt ?? 0) : -Infinity,
    height: (x, z) => {
      const y = base - (land.lies === "beside" ? 0.12 : 0) + landHeight(land, r, x, z, shift);
      const h = wood ? shoulder(wood, x, z, y) : y;
      return knoll ? knoll.height(x, z, h) : h;
    },
  };
}

// The country falls away from the forest's edges, the way it does from the castle's.
function shoulder({ area, height }: Wood, x: number, z: number, y: number): number {
  const [x0, x1, z0, z1] = area;
  const [nx, nz] = [Math.min(x1, Math.max(x0, x)), Math.min(z1, Math.max(z0, z))];
  const d = Math.hypot(x - nx, z - nz);
  if (d >= 38) return y;
  return y + (height(nx, nz) - y) * (1 - ramp(0, 38, d + 5 * rolling(x / 11, z / 11, 2) * ramp(0, 6, d)));
}

// ---- The lake you can swim in ----

// Its shores and its bed: heights on an even grid, [across + along * nx].
export type Bed = { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array; gone?: readonly [number, number, number, number] }; // (gone: there's none of it there)
const STEP = 1.5; // m
const EDGE = 9; // m: over the last bit, it turns into the coarser land around it
const DEEPEST = -24.5; // (any lower and the server takes you for someone falling out of the world)

// Heights on a grid over a piece of land. around: the coarse land's height at a
// spot, for the `edge` meters along those sides where it has to join up with it.
function gridOf([x0, x1, z0, z1]: Wood["area"], height: (x: number, z: number) => number, lowest: number, around?: (x: number, z: number) => number, edgeAt?: (x: number, z: number) => number): Bed {
  const [nx, nz] = [Math.round((x1 - x0) / STEP) + 1, Math.round((z1 - z0) / STEP) + 1];
  const h = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const [x, z] = [x0 + i * STEP, z0 + k * STEP];
      let y = Math.max(lowest, height(x, z));
      const edge = around && edgeAt ? edgeAt(x, z) : EDGE;
      if (around && edge < EDGE) y += (Math.max(lowest, around(x, z)) - y) * (1 - ramp(0, EDGE, edge));
      h[k * nx + i] = y;
    }
  }
  return { x0, z0, step: STEP, nx, nz, h };
}

// The hill beside the map. around: see bedOf.
const hills = new Map<string, Bed>();
export function hillOf(level: Level, around?: (x: number, z: number) => number): Bed {
  const old = hills.get(level.id);
  if (old && !around) return old;
  const { area, gone } = level.knoll!;
  const [x0, x1, , z1] = area;
  const grid = { ...gridOf(area, lieOf(level).height, DEEPEST, around, (x, z) => Math.min(x - x0, x1 - x, z1 - z)), gone };
  hills.set(level.id, grid);
  return grid;
}

// The forest's floor. around: see bedOf.
const floors = new Map<string, Bed>();
export function floorOf(level: Level, around?: (x: number, z: number) => number): Bed {
  const old = floors.get(level.id);
  if (old && !around) return old;
  const { area, height } = level.wood!;
  const [x0, x1, z0, z1] = area;
  // (Only the last bit: people get within three meters of the edge.)
  const grid = gridOf(area, height, -30, around, (x, z) => Math.min(x - x0, z - z0, z1 - z) * 3 + (x > x1 - 4 ? EDGE : 0));
  floors.set(level.id, grid);
  return grid;
}

const beds = new Map<string, Bed>();
// around: the coarse land's height at a spot, as drawn (leave it out for physics
// alone: nobody gets as far as the edge).
export function bedOf(level: Level, around?: (x: number, z: number) => number): Bed {
  const old = beds.get(level.id);
  if (old && !around) return old;
  const m = level.mere!;
  if (m.built) {
    const bed = blockBed(level);
    beds.set(level.id, bed);
    return bed;
  }
  const lie = lieOf(level);
  const [, x1, z0, z1] = m.area;
  const bed = gridOf(m.area, (x, z) => shaped(m, x, z, lie.height(x, z)), DEEPEST, around, (x, z) => Math.min(x1 - x, z - z0, z1 - z));
  beds.set(level.id, bed);
  return bed;
}

// The same for an arena, where it's all blocks (nobody stands on this grid: it's
// for drawing the water, and for what lives in it). Over land: how high that is.
function blockBed(level: Level): Bed {
  const m = level.mere!;
  const [x0, x1, z0, z1] = m.area;
  const step = 0.75;
  const [nx, nz] = [Math.round((x1 - x0) / step) + 1, Math.round((z1 - z0) / step) + 1];
  const h = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      // (A hair off the grid, which the blocks' edges are on.)
      const [x, z] = [x0 + i * step + 0.01, z0 + k * step + 0.01];
      let y = -Infinity;
      const near: Box[] = [];
      for (const b of level.boxes) {
        const reach = b.rot ? Math.hypot(...b.size) / 2 : 0;
        if (Math.abs(x - b.pos[0]) > Math.max(reach, b.size[0] / 2) || Math.abs(z - b.pos[2]) > Math.max(reach, b.size[2] / 2)) continue;
        near.push(b);
        // Something the surface runs into: a shore, a pillar, a ramp coming up.
        const top = floorBelow(x, z, Infinity, [b]);
        const tall = b.rot ? 0.5 : b.size[1];
        if (top !== null && top > m.y && top - tall < m.y) y = Math.max(y, top);
      }
      h[k * nx + i] = y > -Infinity ? y : (floorBelow(x, z, m.y, near) ?? m.y - 9);
    }
  }
  return { x0, z0, step, nx, nz, h };
}

function shaped(m: Mere, x: number, z: number, y: number): number {
  // Crags, where it's steep: on the way down from the castle.
  if (y > m.y + 1.5) y += 0.9 * rolling(x / 5, z / 5, 2) * ramp(1.5, 5, y - m.y) * ramp(73, 76, x);
  for (const i of m.isles) {
    const d = Math.hypot(x - i.x, z - i.z) + 1.4 * rolling(x / 7 + i.r, z / 7, 2);
    const k = 1 - ramp(i.r * 0.45, i.r * 1.75, d);
    if (k > 0) y += (Math.max(y, i.top + 0.16 * rolling(x / 4, z / 4, 2)) - y) * k;
  }
  for (const [a, b, c, d, top] of m.dug) if (x >= a && x <= b && z >= c && z <= d) y = Math.min(y, top);
  return y;
}

// The bed's height between the grid's points: on the same two triangles that
// are drawn and stood on.
export function bedAt(b: Bed, x: number, z: number): number | null {
  const [u, v] = [(x - b.x0) / b.step, (z - b.z0) / b.step];
  const [i, k] = [Math.floor(u), Math.floor(v)];
  if (i < 0 || k < 0 || i >= b.nx - 1 || k >= b.nz - 1) return null;
  const [s, t] = [u - i, v - k];
  const at = (p: number, q: number): number => b.h[(k + q) * b.nx + i + p];
  return s + t < 1 ? at(0, 0) + (at(1, 0) - at(0, 0)) * s + (at(0, 1) - at(0, 0)) * t : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - s) + (at(1, 0) - at(1, 1)) * (1 - t);
}

// Which corners make the grid's triangles.
export function bedIndex(b: Bed): Uint32Array {
  const out: number[] = [];
  for (let k = 0; k + 1 < b.nz; k++) {
    for (let i = 0; i + 1 < b.nx; i++) {
      const a = k * b.nx + i;
      const [x, z] = [b.x0 + (i + 0.5) * b.step, b.z0 + (k + 0.5) * b.step];
      if (b.gone && x > b.gone[0] && x < b.gone[1] && z > b.gone[2] && z < b.gone[3]) continue;
      out.push(a, a + b.nx, a + 1, a + 1, a + b.nx, a + b.nx + 1);
    }
  }
  return new Uint32Array(out);
}

// Something to stand on: the lake's bed, and the forest's floor with its trees.
export function addBed(world: RAPIER.World, level: Level): void {
  if (level.mere && !level.mere.built) addLand(world, bedOf(level));
  if (level.knoll) addLand(world, hillOf(level));
  const { wood } = level;
  if (!wood) return;
  addLand(world, floorOf(level));
  const upright = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  for (const t of wood.trees) world.createCollider(RAPIER.ColliderDesc.cylinder(4, t.r).setTranslation(t.x, t.y + 3, t.z));
  for (const { pos, size, yaw } of wood.solids) world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...pos).setRotation(upright(yaw)));
}

function addLand(world: RAPIER.World, b: Bed): void {
  const at = new Float32Array(b.nx * b.nz * 3);
  for (let n = 0; n < b.h.length; n++) at.set([b.x0 + (n % b.nx) * b.step, b.h[n], b.z0 + Math.floor(n / b.nx) * b.step], n * 3);
  world.createCollider(RAPIER.ColliderDesc.trimesh(at, bedIndex(b), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
}
