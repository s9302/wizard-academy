// The Potions Classroom: a vaulted room in the dungeons, straight across the
// passage from the foot of the long stair. (Its walls and its place among the
// rest: academySnake.ts.)
//
// The class looks north, at the blackboard: two rows of three benches, two to
// a bench and a cauldron between them.

import type { Vec3 } from "../protocol.ts";
import { DEEP, POTIONS, POTIONS_DOOR } from "./academyPlan.ts";
import { TOPS } from "./academySnake.ts";
import { Furnisher } from "./furnish.ts";
import type { Box, Label, PointLightDef, Prop } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2]; // which way a thing faces
const STONE = "#7f8f88";
const TEAL = "#2a5b5b";
const FLAME = "#58ff9a"; // what burns down here
const GLOW = "#6fe0a8";
const WARM = "#ffb36a";
const BREWS = ["#7dff5a", "#ff5a8b", "#5ad1ff", "#ffd25a", "#ff8a3a", "#b48cff"];

const [x0, x1, z0, z1] = POTIONS;
const BAY = (x1 - x0) / 3; // it's three bays wide, and three deep
const DEPTH = (z1 - z0) / 3;
export const POTIONS_MID = (x0 + x1) / 2;
// The benches, front row first (west to east), and how far to either side of
// the middle people sit.
export const BENCHES: [number, number][] = [z0 + DEPTH, z0 + 2 * DEPTH].flatMap((z) => [-BAY, 0, BAY].map((dx): [number, number] => [POTIONS_MID + dx, z]));
export const ELBOW = 0.68;
export const STOOL = 1.05; // from the middle of a bench back to its chairs
export const DESK_Z = z0 + 2.5; // the teacher's

export function potionsClassroom(boxes: Box[], props: Prop[]): { labels: Label[]; lights: PointLightDef[] } {
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const F = DEEP;
  const top = TOPS.potions;
  const light = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => lights.push({ pos: [x, y, z], color, intensity, distance });
  const torch = (x: number, z: number, yaw: number) => props.push({ kind: "sconce", pos: [x, F + 2.5, z], yaw, light: false, color: FLAME });
  const candle = (x: number, y: number, z: number, scale = 1) => props.push({ kind: "candle", pos: [x, y, z], scale });
  const cauldron = (x: number, y: number, z: number, scale: number, color: string) => props.push({ kind: "cauldron", pos: [x, y, z], scale, color });

  // ---- The vault: four pillars, and pointed arches to the next and the walls ----
  const up = F + 3.9;
  const xs = [x0 + BAY, x1 - BAY];
  const zs = [z0 + DEPTH, z1 - DEPTH];
  for (const x of xs) for (const z of zs) {
    kit.pier("pierLow", x, F, z, 3.9);
    kit.in("pierCap", x, up, z, 0, { stretch: [1, top - up, 1] });
  }
  for (const x of xs) for (const z of [z0, ...zs]) kit.put("bayArch", x, up, z + DEPTH / 2, E, { stretch: [DEPTH / 5.6, 1, 0.8], inside: true, color: STONE });
  for (const z of zs) for (const x of [x0, ...xs]) kit.put("bayArch", x + BAY / 2, up, z, S, { stretch: [BAY / 5.6, 1, 0.8], inside: true, color: STONE });

  // ---- The front: the blackboard, and the desk nobody goes near ----
  props.push({ kind: "painting", pos: [POTIONS_MID, F + 2.65, z0 + 0.06], yaw: S, size: [5, 2.6], name: "blackboard:potions", inside: true });
  kit.table(POTIONS_MID, F, DESK_Z, 3, 1.1, 0.9);
  cauldron(POTIONS_MID + 0.95, F + 0.9, DESK_Z, 0.6, "#c45aff");
  candle(POTIONS_MID - 1.2, F + 0.9, DESK_Z - 0.2, 1.1);
  kit.in("openBook", POTIONS_MID - 0.3, F + 0.9, DESK_Z, N, { color: "#3b8c5a" });
  light(POTIONS_MID, F + 3.6, z0 + 2, "#d8ffe0", 15, 9); // (to read the board by)

  // ---- The benches ----
  for (const [i, [x, z]] of BENCHES.entries()) {
    kit.table(x, F, z, 2.6, 1.2, 0.8);
    cauldron(x, F + 0.8, z - 0.1, 0.55, BREWS[i]);
    for (const s of [-1, 1]) {
      kit.in("openBook", x + s * 0.85, F + 0.8, z + 0.2, N + s * 0.15, { color: i % 2 ? "#5b3a2a" : "#2f4f7a" });
      kit.chair(x + s * ELBOW, F, z + STOOL, N, TEAL);
    }
  }

  // ---- Round the walls: ingredients, and what became of some of them ----
  const shelf = (x: number, z: number, yaw: number) => {
    kit.in("potionShelf", x, F, z, yaw);
    kit.solid([x, F + 1.8, z], [2.65, 3.6, 0.48], yaw);
  };
  for (const z of [z0 + DEPTH / 2, (z0 + z1) / 2, z1 - DEPTH / 2]) {
    shelf(x1 - 0.24, z, W);
    shelf(x0 + 0.24, z, E);
  }
  for (const dx of [-1.34, 1.34]) shelf(x1 - BAY / 2 + dx, z1 - 0.24, N);
  for (const s of [-1, 1]) for (const z of zs) torch(s < 0 ? x0 + 0.1 : x1 - 0.1, z, s < 0 ? E : W);
  // A basin's worth of trouble in each front corner: the big cauldrons.
  for (const [x, color] of [[x0 + 1.9, "#7dff5a"], [x1 - 1.9, "#ff8a3a"]] as const) {
    cauldron(x, F, z0 + 1.1, 1.25, color);
    kit.solid([x, F + 0.5, z0 + 1.1], [1.15, 1, 1.15]);
  }
  // By the back wall, in the middle: things in jars, and a cabinet of better things.
  kit.in("cabinet", POTIONS_MID, F, z1 - 0.4, N);
  kit.solid([POTIONS_MID, F + 1.1, z1 - 0.4], [1.7, 2.2, 0.8]);

  // ---- Light: green lamps over the aisles ----
  for (const x of [x0 + BAY / 2, POTIONS_MID, x1 - BAY / 2]) for (const z of [(z0 + z1) / 2, z1 - DEPTH / 2]) {
    kit.in("snakeLantern", x, top - 1.7, z, x + z, { color: GLOW });
    kit.in("lanternChain", x, top, z, 0, { stretch: [1, 0.98, 1] });
    light(x, top - 2.6, z, "#a8e8c0", 11, 9);
  }
  for (const x of [x0 + 1.4, x1 - 1.4]) light(x, F + 2.6, (z0 + z1) / 2, WARM, 7, 7);

  // ---- The door ----
  const door = (POTIONS_DOOR[0] + POTIONS_DOOR[1]) / 2;
  const wall = z1 + 0.4;
  kit.put("doorway3", door, F, wall, S, { stretch: [(POTIONS_DOOR[1] - POTIONS_DOOR[0]) / 3, 3.2 / 3.4, 1.7], color: TEAL, inside: true });
  const sign: Vec3 = [door, F + 3.62, wall + 0.55];
  labels.push({ pos: sign, title: "Potions Classroom", subtitle: "No foolish wand-waving", color: "#7dff5a", near: 14, width: 1.9 });
  return { labels, lights };
}
