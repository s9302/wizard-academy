// Finds the ways the castle's people walk (client/src/npcs/castleLife.ts) and
// writes them to client/src/npcs/castleWays.ts. Run it after changing a spot,
// a timetable or the castle:
//
//   node client/scripts/npc-ways.ts
//
// Game-dev note: this is A* on a grid. First, flood the castle: starting where
// people stand, step 25 cm at a time to wherever there's a floor within a
// step's height and room for a body. Then search that for the shortest way,
// where walking close to a wall costs more. Last, pull the zigzag straight.

import { writeFileSync } from "node:fs";
import RAPIER from "@dimforge/rapier3d-compat";
import { academy } from "../../shared/src/levels/academy.ts";
import { inPortal, TELEPORT_RADIUS } from "../../shared/src/levels/types.ts";
import { NOTICES } from "../../shared/src/levels/willow.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { NPCS } from "../../shared/src/npcs.ts";
import { castleSpots, TIMETABLES } from "../src/npcs/castleLife.ts";
import { endOf, isDoor, legs, wayKey } from "../src/npcs/routines.ts";
import { castleWorld } from "./npcWorld.ts";

const CELL = 0.25;
const RADIUS = 0.25; // (a player is 0.35 wide, but these people never miss a step)
const world = castleWorld();
const down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
const body = new RAPIER.Capsule(0.36, RADIUS);
const roomy = new RAPIER.Capsule(0.3, 0.35); // a player's width: a squeeze where this doesn't fit
const straight = { x: 0, y: 0, z: 0, w: 1 };

// Places to keep out of, though nothing solid stands there.
function offLimits(x: number, y: number, z: number): boolean {
  const middle: Vec3 = [x, y + 0.9, z];
  for (const p of academy.portals!) if (Math.hypot(x - p.pos[0], z - p.pos[2]) < 4 && [0, -0.4, 0.4, -0.8].some((d) => inPortal([x + d, middle[1], z], p) || inPortal([x, middle[1], z + d], p))) return true;
  for (const t of academy.teleporters!) if (Math.abs(y - t.pos[1]) < 1 && Math.hypot(x - t.pos[0], z - t.pos[2]) < TELEPORT_RADIUS + 0.35) return true;
  const w = academy.willow!.pos;
  if (y > -1 && y < 8 && Math.hypot(x - w[0], z - w[2]) < NOTICES + 0.4) return true;
  // Under a flight of stairs that swings round.
  for (const s of academy.movingStairs!) if (Math.abs(y - s.pos[1]) < 1 && Math.hypot(x - s.pos[0], z - s.pos[2]) < 6.5) return true;
  // The Gryffindors' hearth, which is a hole.
  const c = academy.courage!.up;
  return Math.abs(y - c[1]) < 1 && Math.hypot(x - c[0], z - c[2]) < 2.3;
}

// (g, back, done, turn: the search's own notes. part: which places hang together.)
type Cell = { ix: number; iz: number; y: number; near: Cell[]; gap: number; tight: boolean; part: number; hall: number; turn: number; g: number; back: Cell | null; done: boolean };
const cell = (ix: number, iz: number, y: number): Cell => ({ ix, iz, y, near: [], gap: 9, tight: !!world.intersectionWithShape({ x: ix * CELL, y: y + 0.42 + 0.3 + 0.35, z: iz * CELL }, straight, roomy), part: 0, hall: 0, turn: 0, g: 0, back: null, done: false });
const cells = new Map<number, Cell[]>();
const key = (ix: number, iz: number) => (ix + 2000) * 4000 + iz + 2000;
// What you'd stand on there, coming from a floor this high (null: nothing, or no room).
function floorAt(x: number, y: number, z: number): number | null {
  down.origin = { x: x + 0.013, y: y + 0.5, z: z + 0.017 }; // (a hair off, or it can slip through the seam between two steps)
  const hit = world.castRay(down, 0.95, true);
  if (!hit || hit.timeOfImpact < 0.02) return null;
  const floor = y + 0.5 - hit.timeOfImpact;
  if (world.intersectionWithShape({ x, y: floor + 0.42 + 0.36 + RADIUS, z }, straight, body)) return null;
  return offLimits(x, floor, z) ? null : floor;
}
function cellAt(ix: number, iz: number, y: number): Cell | null {
  return cells.get(key(ix, iz))?.find((c) => Math.abs(c.y - y) < 0.42) ?? null;
}
function flood(from: Vec3): void {
  const start = nearest(from, 2.2, true);
  if (!start || start.near.length) return;
  const todo = [start];
  while (todo.length) {
    const c = todo.pop()!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [ix, iz] = [c.ix + dx, c.iz + dz];
      let next = cellAt(ix, iz, c.y);
      if (!next) {
        const y = floorAt(ix * CELL, c.y, iz * CELL);
        if (y === null) continue;
        next = cellAt(ix, iz, y);
        if (!next) {
          next = cell(ix, iz, y);
          const k = key(ix, iz);
          cells.set(k, [...(cells.get(k) ?? []), next]);
          todo.push(next);
        }
      }
      if (Math.abs(next.y - c.y) > 0.36) continue;
      if (!c.near.includes(next)) c.near.push(next);
      if (!next.near.includes(c)) next.near.push(c);
    }
  }
}
// The closest walkable place to a spot (a seat isn't one itself).
function nearest(p: Vec3, reach: number, make = false): Cell | null {
  let best: Cell | null = null;
  let bestD = reach;
  const n = Math.ceil(reach / CELL);
  const [cx, cz] = [Math.round(p[0] / CELL), Math.round(p[2] / CELL)];
  for (let ix = cx - n; ix <= cx + n; ix++) for (let iz = cz - n; iz <= cz + n; iz++) {
    const d = Math.hypot(ix * CELL - p[0], iz * CELL - p[2]);
    if (d >= bestD) continue;
    let c = cellAt(ix, iz, p[1]);
    if (!c && make) {
      const y = floorAt(ix * CELL, p[1], iz * CELL);
      if (y !== null) {
        c = cell(ix, iz, y);
        const k = key(ix, iz);
        cells.set(k, [...(cells.get(k) ?? []), c]);
      }
    }
    if (c) [best, bestD] = [c, d];
  }
  return best;
}

const t0 = performance.now();
const spots = castleSpots(academy);
const wanted = new Map<string, [string, string]>();
for (const [id, stops] of Object.entries(TIMETABLES)) {
  if (NPCS[id].ghost) continue;
  stops.forEach((s, i) => {
    const last = stops[(i + stops.length - 1) % stops.length].spot;
    for (const name of [last, s.spot]) if (!spots[name]) throw new Error(`${id}: no such spot as ${name}`);
    if (last !== s.spot) for (const [a, b] of legs(spots, last, s.spot)) if (!isDoor(a, b)) wanted.set(wayKey(a, b), a < b ? [a, b] : [b, a]);
  });
}
const ends = new Set([...wanted.values()].flat());
for (const e of ends) flood(endOf(spots, e));
// How far each place is from the nearest wall, in cells (up to 3).
let edge: Cell[] = [];
let count = 0;
for (const list of cells.values()) for (const c of list) {
  count++;
  if (c.near.length < 4) {
    c.gap = 0;
    edge.push(c);
  }
}
for (let g = 1; g <= 3; g++) {
  const next: Cell[] = [];
  for (const c of edge) for (const n of c.near) if (n.gap > g) {
    n.gap = g;
    next.push(n);
  }
  edge = next;
}
// Which places hang together: you can walk from any of them to any other
// (part), even without a squeeze (hall).
let parts = 0;
for (const what of ["part", "hall"] as const) for (const list of cells.values()) for (const first of list) {
  if (first[what] || (what === "hall" && first.tight)) continue;
  first[what] = ++parts;
  const todo = [first];
  while (todo.length) for (const n of todo.pop()!.near) if (!n[what] && !(what === "hall" && n.tight)) {
    n[what] = parts;
    todo.push(n);
  }
}
// The closest places to stand near a spot, one in each part of the castle.
function standing(p: Vec3, what: "part" | "hall"): Map<number, [Cell, number]> {
  const out = new Map<number, [Cell, number]>();
  const reach = 1.9;
  const n = Math.ceil(reach / CELL);
  const [cx, cz] = [Math.round(p[0] / CELL), Math.round(p[2] / CELL)];
  for (let ix = cx - n; ix <= cx + n; ix++) for (let iz = cz - n; iz <= cz + n; iz++) {
    const d = Math.hypot(ix * CELL - p[0], iz * CELL - p[2]);
    const c = d < reach && cellAt(ix, iz, p[1]);
    if (c && c[what] && d < (out.get(c[what])?.[1] ?? Infinity)) out.set(c[what], [c, d]);
  }
  return out;
}
console.log(`${count} places to stand, ${wanted.size} ways to find (${((performance.now() - t0) / 1000).toFixed(1)} s)`);

const price = (c: Cell) => [4, 1.8, 1.25, 1][Math.min(c.gap, 3)] * (c.tight ? 6 : 1);

class Heap {
  private a: [number, Cell][] = [];
  get size(): number {
    return this.a.length;
  }
  push(k: number, c: Cell): void {
    const a = this.a;
    a.push([k, c]);
    for (let i = a.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): Cell {
    const a = this.a;
    const top = a[0][1];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      for (let i = 0; ; ) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < a.length && a[c][0] < a[m][0]) m = c;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

let turn = 0;
function search(from: Cell, to: Cell, squeeze: boolean): Cell[] {
  turn++;
  const heap = new Heap();
  const guess = (c: Cell) => Math.hypot(c.ix - to.ix, c.iz - to.iz);
  Object.assign(from, { turn, g: 0, back: null, done: false });
  heap.push(guess(from), from);
  while (heap.size) {
    const c = heap.pop();
    if (c === to) {
      const way = [c];
      for (let b = c.back; b; b = b.back) way.push(b);
      return way.reverse();
    }
    if (c.done) continue;
    c.done = true;
    const step = (n: Cell, far: number) => {
      if (n.tight && !squeeze) return;
      const next = c.g + far * (price(c) + price(n)) * 0.5 + Math.abs(n.y - c.y);
      if (n.turn === turn && (n.done || next >= n.g)) return;
      n.turn = turn;
      n.g = next;
      n.back = c;
      n.done = false;
      heap.push(next + guess(n), n);
    };
    for (const n of c.near) {
      step(n, 1);
      // Across a corner, if both ways round it are open.
      for (const d of n.near) if (d.ix !== c.ix && d.iz !== c.iz && c.near.some((o) => o !== n && o.near.includes(d))) step(d, Math.SQRT2);
    }
  }
  throw new Error("not in one piece after all");
}

// Straight from one place to another: is there floor all the way, about as
// high as a straight line would be, and as far from the walls as before?
function clear(a: Cell, b: Cell, gap: number, tight: boolean): boolean {
  const long = Math.hypot(b.ix - a.ix, b.iz - a.iz) * CELL;
  if (Math.abs(b.y - a.y) > Math.max(0.36, long * 1.2)) return false; // (right above each other, on different floors)
  const n = Math.ceil(long / 0.1);
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const y = a.y + (b.y - a.y) * k;
    const c = cellAt(Math.round(a.ix + (b.ix - a.ix) * k), Math.round(a.iz + (b.iz - a.iz) * k), y);
    if (!c || Math.abs(c.y - y) > 0.2 || c.gap < gap || (c.tight && !tight)) return false;
  }
  return true;
}
function straighten(way: Cell[]): Cell[] {
  const out = [way[0]];
  for (let i = 0; i < way.length - 1; ) {
    let next = i + 1;
    let gap = Math.min(way[i].gap, 2);
    let tight = way[i].tight;
    for (let j = i + 1; j < Math.min(way.length, i + 260); j++) {
      gap = Math.min(gap, way[j].gap);
      tight ||= way[j].tight;
      if (clear(way[i], way[j], gap, tight)) next = j;
    }
    out.push(way[next]);
    i = next;
  }
  return out;
}

const cm = (v: number) => Math.round(v * 100);
const lines: string[] = [];
let failed = 0;
let longest = 0;
for (const [k, [a, b]] of [...wanted].sort(([x], [y]) => (x < y ? -1 : 1))) {
  const [p, q] = [endOf(spots, a), endOf(spots, b)];
  let best: [Cell, Cell, number] | null = null;
  let squeeze = false;
  for (const what of ["hall", "part"] as const) {
    if (best) break;
    squeeze = what === "part";
    const far = standing(q, what);
    for (const [part, [c, d]] of standing(p, what)) {
      const other = far.get(part);
      if (other && (!best || d + other[1] < best[2])) best = [c, other[0], d + other[1]];
    }
  }
  if (squeeze) console.log(`(a squeeze: ${k})`);
  if (!best) {
    failed++;
    console.log(`no way: ${k}`);
    continue;
  }
  const way = search(best[0], best[1], squeeze);
  const points = straighten(way).map((c): Vec3 => [c.ix * CELL, c.y, c.iz * CELL]);
  // (Where they stand is where they stand, not the grid's idea of it.)
  for (const [i, id] of [[0, a], [points.length - 1, b]] as const) {
    const e = endOf(spots, id);
    const s = spots[id];
    if ((!s || !(s.sit || s.lie)) && Math.hypot(points[i][0] - e[0], points[i][2] - e[2]) < 0.3) points[i] = [e[0], points[i][1], e[2]];
  }
  let long = 0;
  for (let i = 1; i < points.length; i++) long += Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]);
  longest = Math.max(longest, long);
  lines.push(`  "${k}": [${points.map((v) => v.map(cm).join(",")).join(",")}],`);
}
if (failed) {
  console.log(`${failed} not found: nothing written`);
  process.exit(1);
}
writeFileSync(
  new URL("../src/npcs/castleWays.ts", import.meta.url),
  `// Made by client/scripts/npc-ways.ts: don't edit. The ways the castle's people\n// walk, from one spot to another: x, y, z of every turn, in centimeters.\n\nexport const CASTLE_WAYS: Record<string, number[]> = {\n${lines.join("\n")}\n};\n`,
);
console.log(`${lines.length} ways, the longest ${longest.toFixed(0)} m, ${(lines.join("").length / 1024).toFixed(0)} KB`);
process.exit(0);
