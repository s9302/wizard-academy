// Ravenclaw Tower's outside, and what's in it: the winding stair, the common
// room under its painted dome, the gallery round it. (Walls, floors and
// the door that asks riddles: academyRaven.ts.)
//
// Everything stands in a ring, so places are given as a side of the tower
// (0 to 15, from the south by way of the east) and how far out they are.

import { HOUSES } from "../houses.ts";
import { BRIDGE, L3, RAVEN } from "./academyPlan.ts";
import type { Vec3 } from "../protocol.ts";
import { WING } from "./academyDorms.ts";
import { Furnisher } from "./furnish.ts";
import type { Box, Label, Prop } from "./types.ts";

const SIDE = Math.PI / 8;
const BLUE = "#1f4f9e";
const PALE = "#4a72b8";
const BRONZE = "#b8863c";

// The stair up to the gallery runs along the wall, from beside the door round
// to the south: angles, how far out its open side is, how many steps.
export const STAIR = { from: (76 * Math.PI) / 180, to: (11.25 * Math.PI) / 180, r: 6.4, n: 17 };
export const GALLERY_WELL = [1, 2]; // the sides where the gallery is open over it
export const DORM_SIDES = [0, 12]; // up on the gallery, a door to a dormitory
export const WALLED = [15, 1, 11, 13]; // ...and either side of it plain wall (you'd look out at the dormitory's)

export function ravenRooms(boxes: Box[], props: Prop[], windingAt: (y: number) => number): { labels: Label[] } {
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const R = RAVEN;
  const T = R.turret;
  const F = R.floor;
  const G = R.gallery;
  const inside = R.r - R.wall;
  const look = { color: BLUE };
  // A spot in the tower: a (an angle), how far out, and off to the side.
  const spot = (a: number, r: number, off = 0): [number, number] => [R.x + Math.sin(a) * r + Math.cos(a) * off, R.z + Math.cos(a) * r - Math.sin(a) * off];
  const inward = (a: number) => a + Math.PI;

  // ---- From outside ----
  kit.put("ravenShaft", R.x, 0, R.z, 0, look);
  kit.put("ravenTop", R.x, 0, R.z, 0, look);
  kit.put("ravenTurret", T.x, 0, R.z, 0, look);
  kit.put("doorway3", T.x, L3, R.z + T.r - T.wall / 2, 0, { stretch: [2 / 3, 3 / 3.4, 1.5], color: BLUE });
  for (const side of [5, 8, 10, 11, 12]) {
    const [x, z] = spot(side * SIDE, R.r);
    kit.put("window2", x, F + 0.7, z, side * SIDE);
  }
  for (const side of [13, 15]) {
    const [x, z] = spot(side * SIDE, R.r + 0.24);
    props.push({ kind: "banner", pos: [x, F - 0.7, z], yaw: side * SIDE, size: [1.7, 6], color: BLUE, name: "eagle" });
  }
  const house = spot(14 * SIDE, R.r + 2.2);
  labels.push({ pos: [house[0], F + 8.4, house[1]], title: "Ravenclaw", subtitle: HOUSES.ravenhand.motto, color: BLUE });

  // ---- The winding stair ----
  // Portraits on the way up, a flame every little while.
  const wall = T.r - T.wall;
  for (let i = 0; i < 17; i++) {
    const y = L3 + 1.9 + i * 1.18;
    const a = Math.round(windingAt(y) / (Math.PI / 6)) * (Math.PI / 6); // (in the middle of a flat piece of its wall)
    const quarter = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (y > F - 2.2 && Math.abs(quarter - 1.5 * Math.PI) < 0.9) continue; // (the tower's door)
    const pos: Vec3 = [T.x + Math.sin(a) * (wall - 0.06), y + 1.75, R.z + Math.cos(a) * (wall - 0.06)];
    if (i % 4 === 1) props.push({ kind: "sconce", pos: [pos[0], pos[1] + 0.3, pos[2]], yaw: inward(a), light: false });
    else props.push({ kind: "portrait", pos, yaw: inward(a), size: i % 3 ? [0.8, 1.04] : [1, 1.3], inside: true });
  }
  labels.push({ pos: [T.x - 1.6, F + 4.1, R.z], title: "No handle, no keyhole", subtitle: "Knock, and answer the eagle", color: BRONZE, near: 7, width: 1.7 });

  // ---- Its doors ----
  for (const side of [4, 14]) {
    const [x, z] = spot(side * SIDE, R.r - R.wall / 2);
    kit.put("ravenPortal", x, F, z, side * SIDE, look);
  }

  // ---- The common room ----
  kit.in("ravenFloor", R.x, F + 0.006, R.z);
  kit.in("ravenGallery", R.x, F, R.z, 0, look);
  kit.in("ravenDome", R.x, G + 4.2, R.z);
  kit.in("starCarpet", R.x, F + 0.02, R.z);
  const chord = 2 * inside * Math.tan(SIDE / 2);
  for (let side = 0; side < 16; side++) {
    const a = side * SIDE;
    const [l, r] = [spot(a, inside, chord / 2), spot(a, inside, -chord / 2)]; // (as you look at it, from the middle)
    const [wx, wz] = spot(a, R.r - R.wall / 2);
    const blind = [5, 8, 10, 11, 12].includes(side);
    // Downstairs: paneling, and a window over it, or painted wall.
    if (blind) kit.wall(l[0], l[1], r[0], r[1], F, G - 0.4, "#33558f", 0.95, side === 8 ? [[0.3, chord - 0.3]] : []);
    else if (side !== 4 && side !== 14) {
      kit.row("wainscot", 2, l[0], l[1], r[0], r[1], F, [0.9 / 1.3, 1], { inside: true });
      kit.put("ravenWindow", wx, F + 0.9, wz, a, look);
    }
    // Upstairs: windows, but for the dormitories' doors and beside them.
    if (DORM_SIDES.includes(side)) {
      const half = WING.door / 2 + 0.05;
      kit.wall(l[0], l[1], r[0], r[1], G, G + 4.2, "#33558f", 1, [[chord / 2 - half, chord / 2 + half, WING.doorHigh + 0.1]]);
      const [dx, dz] = spot(a, inside + 0.02);
      kit.put("doorway3", dx, G, dz, inward(a), { stretch: [WING.door / 3, WING.doorHigh / 3.4, 0.6], color: BLUE, inside: true });
    } else if (WALLED.includes(side)) kit.wall(l[0], l[1], r[0], r[1], G, G + 4.2, "#33558f", 1);
    else {
      kit.row("wainscot", 2, l[0], l[1], r[0], r[1], G, [1 / 1.3, 1], { inside: true });
      kit.put("ravenWindow", wx, G + 1, wz, a, { ...look, stretch: [1, 3.2 / 3, 1] });
    }
    // Silk in every corner between them (not where the stair goes up).
    const c = a + SIDE / 2;
    const [sx, sz] = spot(c, inside + 0.02);
    if (side > 3) kit.in("silk", sx, G - 0.68, sz, inward(c), { color: side % 2 ? BLUE : PALE, stretch: [1, 0.9, 1] });
    if (side % 2 === 0) kit.in("silk", sx, G + 4.1, sz, inward(c), { color: BLUE, stretch: [1, 0.95, 1] });
    // The gallery's railing (the model shows it).
    const [rx, rz] = spot(a, 5.13);
    kit.solid([rx, G + 0.5, rz], [2 * 5.2 * Math.tan(SIDE / 2), 1, 0.2], a);
    if (side % 2) {
      const [px, pz] = spot(c, 5.1 / Math.cos(SIDE / 2));
      kit.solid([px, F + (G - F) / 2, pz], [0.24, G - F, 0.24], c);
    }
  }
  // Round the hole over the stair: along its side, and across its foot's end.
  {
    const edge = [1.5, 2.5].map((s) => spot(s * SIDE, STAIR.r / Math.cos(SIDE / 2)));
    const start = spot(SIDE / 2, STAIR.r / Math.cos(SIDE / 2));
    const end = spot(2.5 * SIDE, inside);
    kit.rail(start[0], start[1], edge[0][0], edge[0][1], G);
    kit.rail(edge[0][0], edge[0][1], edge[1][0], edge[1][1], G);
    kit.rail(edge[1][0], edge[1][1], end[0], end[1], G);
  }

  // Books, floor to gallery.
  for (const side of [5, 10, 11]) {
    const [x, z] = spot(side * SIDE, inside - 0.29);
    kit.books(x, z, 2.7, inward(side * SIDE), F, 3.5, 0.5, { inside: true });
  }
  // The founder, looking at whoever comes in; the house roll in front of her.
  {
    const a = 12 * SIDE;
    const [x, z] = spot(a, inside - 1.05);
    kit.in("ravenStatue", x, F, z, inward(a));
    kit.solid([x, F + 0.5, z], [1.8, 1, 1.8]);
    kit.solid([x, F + 2.1, z], [0.8, 2.6, 0.8]);
    kit.in("lectern", R.x - 5.1, F, R.z, -Math.PI / 2, look);
    kit.solid([R.x - 5.1, F + 0.6, R.z], [0.8, 1.2, 0.8]);
    for (const s of [-1, 1]) {
      const [cx, cz] = spot(a, inside - 0.7, s * 1.25);
      kit.in("candelabra", cx, F, cz, inward(a));
      props.push({ kind: "candle", pos: [cx, F + 1.62, cz], scale: 0.9 });
    }
  }
  // The fireside.
  kit.fireplace(R.x, F, R.z - inside, 0, 0.62);
  kit.armchair(R.x + 2.3, F, R.z - 5, -2.5, BLUE);
  kit.armchair(R.x - 2.3, F, R.z - 5, 2.5, BLUE);
  kit.armchair(R.x, F, R.z - 3.4, Math.PI, PALE, 3);
  kit.table(R.x, F, R.z - 4.75, 1.3, 0.6, 0.45);
  kit.in("openBook", R.x - 0.2, F + 0.45, R.z - 4.75, 0.4, { color: BRONZE });
  props.push({ kind: "candle", pos: [R.x + 0.4, F + 0.45, R.z - 4.7], scale: 1 });
  // In the middle, the planets.
  kit.in("podium", R.x, F, R.z, SIDE / 2, { stretch: [0.9, 0.75, 0.9], color: "#2f4f8c" });
  kit.solid([R.x, F + 0.38, R.z], [1.4, 0.76, 1.4]);
  props.push({ kind: "orrery", pos: [R.x, F + 0.75, R.z], scale: 2.1 });
  // Desks at the windows.
  for (const side of [13, 15]) {
    const a = side * SIDE;
    const [x, z] = spot(a, inside - 0.5);
    kit.in("desk", x, F, z, inward(a), { stretch: [0.44, 0.8, 0.45], color: BLUE });
    kit.solid([x, F + 0.41, z], [1.8, 0.82, 0.76], a);
    kit.in("deskSet", x, F + 0.82, z, inward(a), { scale: 0.72, color: BRONZE });
    const [cx, cz] = spot(a, inside - 1.35);
    kit.chair(cx, F, cz, a, BLUE);
  }
  // By the south window a game of chess, waiting for a move; under the stair
  // somewhere to read, and a globe.
  {
    const [x, z] = spot(-0.1, 6.55);
    kit.in("chessTable", x, F, z, 0.2, { scale: 0.86 });
    kit.solid([x, F + 0.4, z], [1.3, 0.8, 1.3], 0.2);
    kit.chair(x - 1.15, F, z + 0.1, Math.PI / 2, BLUE);
    kit.chair(x + 1.15, F, z - 0.1, -Math.PI / 2, BLUE);
    const [ax, az] = spot(1.05 * SIDE, 7.1);
    kit.armchair(ax, F, az, inward(1.05 * SIDE) - 0.3, PALE);
    const [gx, gz] = spot(1.75 * SIDE, 7.3);
    props.push({ kind: "globe", pos: [gx, F, gz] });
    kit.solid([gx, F + 0.8, gz], [0.9, 1.6, 0.9]);
  }
  for (const side of [7, 9]) {
    const [x, z] = spot(side * SIDE, inside - 0.6);
    kit.potted(x, F, z, 0.8);
  }
  props.push({ kind: "chandelier", pos: [R.x, G + 8.8, R.z], size: [2.3, 5.4], light: false, inside: true });

  // ---- The gallery: quiet corners under the windows ----
  for (const side of [4, 6, 8, 10, 14]) {
    const a = side * SIDE;
    const [x, z] = spot(a, inside - 0.66);
    kit.armchair(x, G, z, inward(a), side % 4 ? BLUE : PALE);
  }
  for (const [side, what] of [[5, "trunk"], [7, "potted"], [9, "trunk"], [11, "wardrobe"], [13, "trunk"], [15, "potted"], [3, "wardrobe"]] as [number, string][]) {
    const a = side * SIDE;
    const [x, z] = spot(a, inside - 0.52);
    if (what === "potted") kit.potted(x, G, z, 0.7);
    else if (what === "trunk") {
      kit.in("trunk", x, G, z, inward(a), look);
      kit.solid([x, G + 0.25, z], [1, 0.5, 0.65], a);
      props.push({ kind: "candle", pos: [x, G + 0.51, z], scale: 1 });
    } else {
      kit.in("wardrobe", x, G, z, inward(a), look);
      kit.solid([x, G + 1.3, z], [1.86, 2.6, 0.82], a);
    }
  }

  // ---- The balcony ----
  {
    const a = 14 * SIDE;
    const [x, z] = spot(a, R.r + 1.5, 1.2);
    kit.put("telescope", x, F, z, a);
    kit.solid([x, F + 0.8, z], [0.5, 1.6, 0.5]);
    const [ux, uz] = spot(a, R.r + 1.75, -1.35);
    kit.potted(ux, F, uz, 0.7);
  }

  return { labels };
}
