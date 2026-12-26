// The Triwizard Maze, on the lawn between the court's west wall and the
// groundskeeper's pumpkins: tall hedges, one way in (Chapter I opens it) and
// the Triwizard Cup in the middle. The cup is a Portkey: touch it, and you're
// back outside.
//
// The hedges are worked out here from one number, SEED, so everybody (and the
// server, and the scripts that walk through) gets the same maze.

import { Furnisher } from "./furnish.ts";
import type { Box, Label, PointLightDef, Prop, Station, Teleporter } from "./types.ts";

const SEED = 308841;
const N = 9; // cells along each side
const CELL = 2.5;
const HIGH = 4.4;
const THICK = 0.7;
export const MAZE = { x0: -63.6, z0: 14.8, size: N * CELL };
const [DOOR, HEART] = [4, 4]; // the column of the way in (north side); the middle row and column
const BARRIER = "#b48cff";
const STONE = "#57536f";

type Cell = [col: number, row: number];
const key = ([c, r]: Cell) => r * N + c;
const heart = ([c, r]: Cell) => Math.abs(c - HEART) <= 1 && Math.abs(r - HEART) <= 1; // the clearing: 3 x 3 cells
const middle = ([c, r]: Cell): [number, number] => [MAZE.x0 + (c + 0.5) * CELL, MAZE.z0 + (r + 0.5) * CELL];
const next = ([c, r]: Cell): Cell[] => ([[c, r - 1], [c + 1, r], [c, r + 1], [c - 1, r]] as Cell[]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N);

// Carving a maze: walk at random to cells nobody's been in, and when stuck,
// go back to the last one with a way on. Every cell ends up with exactly one
// way to every other.
function carve(): { open: Set<string>; from: Map<number, Cell>; end: Cell } {
  let seed = SEED;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const open = new Set<string>(); // pairs of cells with no hedge between them
  const from = new Map<number, Cell>(); // the cell each was reached from
  const steps = new Map<number, number>();
  const start: Cell = [DOOR, 0];
  const been = new Set([key(start)]);
  steps.set(key(start), 0);
  const trail: Cell[] = [start];
  while (trail.length) {
    const at = trail[trail.length - 1];
    const ways = next(at).filter((n) => !been.has(key(n)) && !heart(n));
    if (!ways.length) {
      trail.pop();
      continue;
    }
    const to = ways[Math.floor(rand() * ways.length)];
    open.add(pair(at, to));
    from.set(key(to), at);
    steps.set(key(to), steps.get(key(at))! + 1);
    been.add(key(to));
    trail.push(to);
  }
  // The clearing opens onto the cell that's furthest from the way in.
  let end: [Cell, Cell] | null = null;
  for (const i of [-1, 0, 1]) {
    for (const [a, b] of [[[HEART + i, HEART - 2], [HEART + i, HEART - 1]], [[HEART + i, HEART + 2], [HEART + i, HEART + 1]], [[HEART - 2, HEART + i], [HEART - 1, HEART + i]], [[HEART + 2, HEART + i], [HEART + 1, HEART + i]]] as [Cell, Cell][]) {
      if (!end || steps.get(key(a))! > steps.get(key(end[0]))!) end = [a, b];
    }
  }
  open.add(pair(...end!));
  from.set(key(end![1]), end![0]);
  return { open, from, end: end![1] };
}
const pair = (a: Cell, b: Cell) => [key(a), key(b)].sort((p, q) => p - q).join();
const { open, from, end } = carve();

export const CUP = middle([HEART, HEART]);
// The way to the cup, from in front of the entrance (for the scripts that walk there).
export const MAZE_WAY: [number, number][] = (() => {
  const way: [number, number][] = [];
  for (let c: Cell | undefined = end; c; c = from.get(key(c))) way.unshift(middle(c));
  return [[way[0][0], MAZE.z0 - 2], ...way];
})();

export function maze(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; teleporters: Teleporter[] } {
  const kit = new Furnisher(boxes, props);
  const { x0, z0 } = MAZE;

  // ---- The hedges ----
  // Along every line of the grid, both ways: runs of cells with a hedge between.
  const hedge = (ax: number, az: number, bx: number, bz: number) => {
    kit.row("mazeHedge", CELL, ax, az, bx, bz, 0);
    const [w, d] = [Math.abs(bx - ax), Math.abs(bz - az)];
    kit.solid([(ax + bx) / 2, HIGH / 2, (az + bz) / 2], [w + THICK, HIGH, d + THICK]);
  };
  for (const across of [true, false]) {
    for (let line = 0; line <= N; line++) {
      let start = -1;
      for (let i = 0; i <= N; i++) {
        const [a, b]: [Cell, Cell] = across ? [[i, line - 1], [i, line]] : [[line - 1, i], [line, i]];
        const edge = line === 0 || line === N;
        const door = across && line === 0 && i === DOOR;
        const grown = i < N && !door && (edge || (!open.has(pair(a, b)) && !(heart(a) && heart(b))));
        if (grown && start < 0) start = i;
        if (!grown && start >= 0) {
          const [p, q] = [start * CELL, i * CELL];
          if (across) hedge(x0 + p, z0 + line * CELL, x0 + q, z0 + line * CELL);
          else hedge(x0 + line * CELL, z0 + p, x0 + line * CELL, z0 + q);
          start = -1;
        }
      }
    }
  }

  // ---- The way in ----
  const [dx] = middle([DOOR, 0]);
  boxes.push({ pos: [dx, HIGH / 2, z0], size: [CELL - THICK, HIGH, 0.3], color: BARRIER, gate: "area:garden" });
  for (const s of [-1, 1]) props.push({ kind: "torch", pos: [dx + s * 1.9, 0, z0 - 0.9], light: s > 0 });

  // ---- The clearing, and the cup ----
  const [cx, cz] = CUP;
  boxes.push({ pos: [cx, 0.06, cz], size: [3, 0.12, 3], color: STONE }, { pos: [cx, 0.05, cz], size: [3, 0.1, 3], color: STONE, rot: [0, Math.PI / 4, 0] });
  kit.put("triwizardCup", cx, 0.12, cz);
  // The note's on the far side from where you come in.
  const [ex, ez] = middle(end);
  const [ux, uz] = Math.abs(ex - cx) > Math.abs(ez - cz) ? [Math.sign(ex - cx), 0] : [0, Math.sign(ez - cz)];
  const [nx, nz] = [cx - ux * 2.7 + uz * 1.6, cz - uz * 2.7 + ux * 1.6];
  kit.put("lectern", nx, 0, nz, Math.atan2(-ux, -uz), { color: "#2f6fb0", scale: 0.9 });
  kit.solid([nx, 0.6, nz], [0.8, 1.2, 0.8]);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.put("fern", cx + a * 3, 0, cz + b * 3, a + b, { scale: 1.3 });

  // ---- The dead ends ----
  // Something small grows in each of them, and it glows.
  const lights: PointLightDef[] = [{ pos: [cx, 2.4, cz], color: "#7fb8ff", intensity: 9, distance: 9 }];
  let n = 0;
  for (let i = 0; i < N * N; i++) {
    const c: Cell = [i % N, Math.floor(i / N)];
    if (heart(c) || key(c) === key([DOOR, 0]) || next(c).filter((o) => open.has(pair(c, o))).length !== 1) continue;
    const [x, z] = middle(c);
    const [out] = next(c).filter((o) => open.has(pair(c, o))).map(middle);
    const [px, pz] = [x - (out[0] - x) * 0.18, z - (out[1] - z) * 0.18];
    const color = ["#6fd0ff", "#c58fff", "#9adf7a"][n % 3];
    kit.put("toadstool", px, 0, pz, n * 2, { scale: 1.6 + (n % 3) * 0.3, color });
    kit.put("fern", px + 0.3, 0, pz - 0.3, n, { scale: 1.1 });
    if (n % 3 === 0) lights.push({ pos: [px, 0.9, pz], color, intensity: 4, distance: 5 });
    n++;
  }

  return {
    stations: [{ id: "garden", kind: "tablet", pos: [nx + ux * 1.2, 0, nz + uz * 1.2], label: "A note", tablet: "garden" }],
    labels: [
      { pos: [dx - 3.6, 0, z0 - 1.7], yaw: Math.PI, stands: true, width: 2, title: "The Triwizard Maze", subtitle: "People change in there", color: "#8fe3ff", unlock: "area:garden", near: 60 },
      { pos: [cx - ux * 2.3 - uz * 1.5, 0, cz - uz * 2.3 - ux * 1.5], yaw: Math.atan2(ux, uz), stands: true, width: 1.4, title: "The Triwizard Cup", subtitle: "Do not touch. Unless you want to leave.", color: "#8fe3ff", near: 7 },
    ],
    lights,
    // The Portkey: out to the lawn, looking back at the way in.
    teleporters: [{ pos: [cx, 0.12, cz], to: [dx, 1, z0 - 4], yaw: Math.PI, hidden: true }],
  };
}
