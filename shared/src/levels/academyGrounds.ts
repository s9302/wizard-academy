// The castle's grounds: the rock it stands on, the walled court with the
// plaza, and the wards outside the court's walls, out to the cliffs.
//
// The earth is a thick slab with holes in it where the cellars and tunnels
// are (academyCellars.ts), so from down there you see their walls, and the
// light doesn't leak in.

import type { Vec3 } from "../protocol.ts";
import { cornerTower, gardenWall } from "./academyCastle.ts";
import { WOOD_GATE } from "./academyForest.ts";
import { LAKE_GATE } from "./academyMere.ts";
import { COURT, COURT_GATE, GROUNDS, STAIRS } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, Prop } from "./types.ts";

export const GRASS = "#6fae5c";
export const FLAGSTONE = "#9c9384";
const WALL = "#857f99";
const TRUNK = "#6b4a30";
const LEAVES = "#3f8a4a";

const DEEP = -8.4; // how far down the earth goes
const GATE_W = 4; // the opening an archway fills

// A tree: a solid (invisible) trunk to bump into, and the prop that draws it.
export function tree(boxes: Box[], props: Prop[], x: number, z: number, scale = 1, kind: "tree" | "pine" = "tree"): void {
  boxes.push({ pos: [x, 1.4 * scale, z], size: [0.5 * scale, 2.8 * scale, 0.5 * scale], color: TRUNK, invisible: true });
  props.push({ kind, pos: [x, 0, z], scale, color: kind === "tree" ? LEAVES : undefined });
}

// open: where the ground is open right to the surface (stairs down);
// under: what's dug out underneath it.
export function grounds(boxes: Box[], props: Prop[], open: Rect[], under: Rect[]): { labels: Label[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const G = GROUNDS;

  // ---- The earth ----
  // (It reaches a little under the land around it.)
  m.slab(-1, 0, G.x0 - 1.5, G.x1 + 1.5, G.z0 - 1.5, G.z1 + 1.5, GRASS, open);
  m.slab(DEEP, -1, G.x0 - 1.5, G.x1 + 1.5, G.z0 - 1.5, G.z1 + 1.5, GRASS, [...open, ...under]);

  // ---- The court ----
  // High walls on three sides (the castle is the fourth), an archway in
  // either side wall.
  const [g0, g1] = [COURT_GATE - GATE_W / 2, COURT_GATE + GATE_W / 2];
  gardenWall(boxes, props, "x", COURT, -COURT, COURT, WALL);
  gardenWall(boxes, props, "z", -COURT, g1, COURT, WALL);
  gardenWall(boxes, props, "z", COURT, g1, COURT, WALL);
  gardenWall(boxes, props, "z", -COURT, -25, g0, WALL);
  gardenWall(boxes, props, "z", COURT, STAIRS.z + STAIRS.half, g0, WALL);
  for (const s of [-1, 1]) {
    cornerTower(boxes, props, s * COURT, COURT);
    const x = s * COURT;
    kit.put("gateArch", x, 0, COURT_GATE, (s * Math.PI) / 2, { color: s < 0 ? "#3b8c5a" : "#3a5a9e" });
    for (const t of [-1, 1]) kit.solid([x, 2.2, COURT_GATE + t * 1.82], [0.8, 4.4, 0.84]);
    kit.solid([x, 5, COURT_GATE], [0.8, 1.6, GATE_W]);
    // The path through it, from the foot of the castle's steps.
    m.box(Math.min(s * 6.4, s * 50), Math.max(s * 6.4, s * 50), 0, 0.06, COURT_GATE - 1.3, COURT_GATE + 1.3, FLAGSTONE);
  }

  // ---- The edge of the cliffs ----
  // A low wall you can look over, and above it a fence nobody sees.
  const edge = 1.05;
  const low = (along: "x" | "z", at: number, from: number, to: number) => {
    gardenWall(boxes, props, along, at, from, to, WALL, edge);
    const mid = (from + to) / 2;
    const pos: Vec3 = along === "x" ? [mid, 3.4, at] : [at, 3.4, mid];
    boxes.push({ pos, size: along === "x" ? [to - from, 5, 0.4] : [0.4, 5, to - from], color: "#000000", clear: true });
  };
  low("x", G.z0, G.x0, G.x1);
  low("x", G.z1, G.x0, -COURT);
  low("x", G.z1, COURT, G.x1);
  low("z", G.x0, G.z0, WOOD_GATE[0]); // (a gate: the Forbidden Forest)
  low("z", G.x0, WOOD_GATE[1], G.z1);
  low("z", G.x1, G.z0, LAKE_GATE[0]); // (a gate: the stair down to the lake)
  low("z", G.x1, LAKE_GATE[1], G.z1);
  for (const x of [G.x0, G.x1]) for (const z of [G.z0, G.z1]) cornerTower(boxes, props, x, z);

  return { labels };
}
