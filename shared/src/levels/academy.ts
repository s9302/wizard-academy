// The hub: a plaza in front of the academy, where everyone arrives. A ring of
// portal arches leads to the games: tag, infection and capture the flag on
// the east, the battle royale, Horde and Ditchquid on the west. The trials are all
// inside the academy (north, its doors always open): I to III in the Hall of
// Trials, IV to IX in the Headmaster's Sanctum behind it.
//
// The story opens more of it: Chapter I opens the Spell Garden (southwest
// corner), Chapter II the Observatory (southeast), and Chapter III the
// Sanctum's doors. Around the plaza
// stand the Spellbook (choose your spell), the Wardrobe (hat and robe) and
// the Chronicle (the story so far).

import { FALL_RESPAWN_Y } from "../constants.ts";
import type { Vec3 } from "../protocol.ts";
import { castle } from "./academyCastle.ts";
import { cellars, LIBRARY_DOOR, OPEN, UNDER, WILLOW } from "./academyCellars.ts";
import { wards } from "./academyWards.ts";
import { FLAGSTONE, grounds, tree } from "./academyGrounds.ts";
import { greatHall } from "./academyHall.ts";
import { ANTE, COURT, HALL, L1, MAIN, STAIRS } from "./academyPlan.ts";
import { lionTower } from "./academyLion.ts";
import { ravenTower } from "./academyRaven.ts";
import { dungeons, LAKE, VIGIL } from "./academySnake.ts";
import { grandStairs } from "./academyStairs.ts";
import { cabinets, secrets } from "./academySecrets.ts";
import { Furnisher } from "./furnish.ts";
import { houseTowers } from "./academyHouses.ts";
import { Mason, type Rect } from "./mason.ts";
import { UPPER, upperFloor } from "./academyUpper.ts";
import { type Box, type Label, type Level, type PointLightDef, type Portal, PORTAL_HEIGHT, PORTAL_STEP, PORTAL_WIDTH, portalPoint, type Prop, type Station } from "./types.ts";

const WALL = "#857f99";
const STONE = "#8d8aa6";
const STONE_DARK = "#57536f";
const WOOD = "#7a5236";
const GOLD = "#e8c547";
const SOIL = "#4a3830";
const BARRIER = "#b48cff"; // drawn as a shimmering see-through wall
const CARPET = "#8c2a3c";

const PORTAL_RING = 17; // portals stand on a circle this far from the center
const boxes: Box[] = [];
// Decoration the client draws (trees, banners, torches, roofs...).
const props: Prop[] = [];
const kit = new Furnisher(boxes, props);
const mason = new Mason(boxes);

// The ground, the walls round the court, the wards outside them.
const court = grounds(boxes, props, OPEN, UNDER);
const outside = wards(boxes, props);

// ---- The academy building (north) ----

// 60 m wide and 48 m deep, with the plaza-facing facade at FRONT. Its great
// doors are always open: inside is the Hall of Trials (Trials I to III), and
// behind the hall's inner doors (they open with Chapter III), the
// Headmaster's Sanctum with Trials IV to IX.
const FRONT = MAIN.front; // z of the facade
const BACK = MAIN.back; // z of the back wall
const AW = MAIN.half; // half the building's width
const MID = MAIN.mid; // the wall between the hall and the Sanctum
const HALL_Z = (FRONT + MID) / 2; // the middle of the Hall of Trials
const SANC_Z = (MID + BACK) / 2; // the middle of the Sanctum
const INNER = AW - 0.6; // inside face of the side walls
boxes.push({ pos: [0, 7, BACK + 0.3], size: [AW * 2, 14, 0.6], color: WALL });
// Its side walls lead on into the rest of the castle: to the Hourglass Hall
// on the west side, to the Grand Staircase on the east, and upstairs from both
// ends of the Portrait Gallery. (And one more, behind a bookcase.)
const GALLERY_ENDS: Rect = [-54.3, -51.3, L1, L1 + 3.4];
mason.wallZ(-AW, -INNER, BACK, FRONT, 0, 14, WALL, [[ANTE.door - 2, ANTE.door + 2, 0, 5.4], GALLERY_ENDS, [LIBRARY_DOOR.z - 0.9, LIBRARY_DOOR.z + 0.9, L1, L1 + 2.6]]);
mason.wallZ(INNER, AW, BACK, FRONT, 0, 14, WALL, [[STAIRS.z - 2.1, STAIRS.z + 2.1, 0, 5.2], [-31.4, -29, L1, L1 + 3.2], GALLERY_ENDS]);
for (const s of [-1, 1]) boxes.push({ pos: [s * (3 + (AW - 3) / 2), 7, FRONT - 0.3], size: [AW - 3, 14, 0.6], color: WALL });
boxes.push({ pos: [0, 11, FRONT - 0.3], size: [6, 6, 0.6], color: WALL });
// Its ceiling is open over the middle of the Hall of Trials, right up into
// the great roof (academyCastle.ts, with everything else on the outside).
const NAVE_HALF = 11;
boxes.push({ pos: [0, 14.3, (MID + BACK) / 2], size: [AW * 2, 0.6, MID - BACK], color: WALL });
for (const s of [-1, 1]) boxes.push({ pos: [s * (NAVE_HALF + AW) / 2, 14.3, (FRONT + MID) / 2], size: [AW - NAVE_HALF, 0.6, FRONT - MID], color: WALL });
castle(boxes, props, { front: FRONT, mid: MID, back: BACK, half: AW });
// The great doors stand open (swung back inside), and the steps up to them.
for (const s of [-1, 1]) {
  kit.put("greatDoor", s * 3.2, 0, FRONT - 0.66, Math.PI / 2);
  kit.solid([s * 3.2, 3.8, FRONT - 2.14], [0.24, 7.6, 2.96]);
}
// Solid steps, each running back to the facade (no gaps under or behind
// them), a threshold through the doorway, and two steps down inside.
for (let i = 0; i < 3; i++) {
  const top = 0.3 * (i + 1);
  const depth = 3.4 - i * 0.6;
  boxes.push({ pos: [0, top / 2, FRONT + depth / 2], size: [12.4 - i * 0.8, top, depth], color: STONE });
}
boxes.push({ pos: [0, 0.45, FRONT - 0.3], size: [6, 0.9, 0.6], color: STONE });
for (let i = 0; i < 2; i++) {
  const top = 0.6 - i * 0.3;
  boxes.push({ pos: [0, top / 2, FRONT - 0.6 - 0.4 - i * 0.8], size: [6, top, 0.8], color: STONE });
}
// Banners down the two stair turrets, torches either side of the door, and
// shrubs in urns at the foot of the steps.
for (const x of [-7.1, 7.1]) kit.potted(x, 0, FRONT + 2.9, 0.95);
for (const x of [-11, 11]) props.push({ kind: "banner", pos: [x, 13.6, FRONT + 2.75], yaw: 0, size: [1.25, 5.4], color: "#4a2a9e" });
for (const x of [-4.92, 4.92]) props.push({ kind: "sconce", pos: [x, 4.4, FRONT + 2.05], yaw: 0, light: true });

// ---- The Hall of Trials (inside the doors; always open) ----

// The floor runs right up to the facade and the inner wall (through both
// doorways), so no lawn shows at the thresholds.
boxes.push({ pos: [0, 0.02, HALL_Z], size: [INNER * 2, 0.04, FRONT - MID], color: STONE }); // floor
boxes.push({ pos: [0, 0.05, HALL_Z], size: [2.6, 0.04, FRONT - MID], color: CARPET });
for (const x of [-1.2, 1.2]) boxes.push({ pos: [x, 0.055, HALL_Z], size: [0.08, 0.042, FRONT - MID], color: GOLD });
// The inner wall, with the Sanctum's doors in the middle (Chapter III),
// and upstairs three doorways from the gallery to the Portrait Gallery.
for (const s of [-1, 1]) boxes.push({ pos: [s * (3 + (INNER - 3) / 2), UPPER / 2, MID], size: [INNER - 3, UPPER, 0.6], color: WALL });
boxes.push({ pos: [0, (6 + UPPER) / 2, MID], size: [6, UPPER - 6, 0.6], color: WALL });
{
  const DOOR_TOP = UPPER + 3.4;
  let x = -INNER;
  for (const dx of [-20, 0, 20, INNER + 1.5]) {
    const end = Math.min(INNER, dx - 1.5);
    boxes.push({ pos: [(x + end) / 2, (UPPER + 14) / 2, MID], size: [end - x, 14 - UPPER, 0.6], color: WALL });
    if (dx < INNER) boxes.push({ pos: [dx, (DOOR_TOP + 14) / 2, MID], size: [3, 14 - DOOR_TOP, 0.6], color: WALL });
    x = dx + 1.5;
  }
}
boxes.push({ pos: [0, 3, MID], size: [6, 6, 0.4], color: WOOD, gate: "area:sanctum" });
kit.put("doorway6", 0, 0, MID, 0, { color: "#4a2a9e" });
for (const x of [-3.95, 3.95]) props.push({ kind: "sconce", pos: [x, 4.6, MID + 0.85], yaw: 0, light: false });
// Bookshelves and stained glass along the side walls, and Vale's statue at the
// east end.
for (const s of [-1, 1]) {
  const yaw = (-s * Math.PI) / 2;
  // (Between them, the ways on: to the Great Hall and to the Grand Staircase.)
  kit.books(s * (INNER - 0.3), s < 0 ? -34.6 : -33.2, s < 0 ? 6 : 5, yaw, 0);
  if (s > 0) kit.books(INNER - 0.3, -46.8, 3.6, yaw, 0);
  kit.glass(s * INNER, 1.5, s < 0 ? -39.4 : -43.2, yaw, 2.3);
  if (s < 0) kit.glass(-INNER, 1.5, -47.7, yaw, 2.3);
  // The wall either side of the doors, down to the corners.
  for (const x of [21.2, 26.7]) kit.glass(s * x, 1.5, FRONT - 0.6, Math.PI, 2.4);
  for (const x of [7.35, 15.65, 21.2, 26.7]) kit.glass(s * x, UPPER + 1.3, FRONT - 0.6, Math.PI, 2.4);
  for (const x of [23.95]) kit.potted(s * x, 0, FRONT - 1.4, 0.8);
}
kit.put("statue", 18, 0, MID + 2.5);
kit.solid([18, 0.61, MID + 2.5], [2, 1.22, 2]);
kit.solid([18, 2.8, MID + 2.5], [1.3, 3.2, 1.1]);

// ---- The Headmaster's Sanctum (behind the inner doors, Chapter III) ----

boxes.push({ pos: [0, 0.02, (MID + BACK + 0.6) / 2], size: [INNER * 2, 0.04, MID - BACK - 0.6], color: STONE });
boxes.push({ pos: [0, 0.05, (MID + BACK + 0.6) / 2], size: [2.6, 0.04, MID - BACK - 0.6], color: CARPET });
for (const x of [-1.2, 1.2]) boxes.push({ pos: [x, 0.055, (MID + BACK + 0.6) / 2], size: [0.08, 0.042, MID - BACK - 0.6], color: GOLD });
// Two rows of columns and arches, holding up the floor above, and its beams.
for (const x of [-7, 7]) {
  const row = [0, 1, 2, 3].map((i): [number, number] => [x, SANC_Z + 8.4 - i * 5.6]);
  for (const [px, pz] of row) kit.pier("pierLow", px, 0, pz, 5);
  kit.arches(row, 5, "#4a2a9e");
}
for (let z = MID - 2.4; z > BACK + 1.5; z -= 2.8) boxes.push({ pos: [0, UPPER - 0.57, z], size: [INNER * 2, 0.34, 0.28], color: "#4e3322" });
// Bookshelves along the back wall, between the three portals (further down),
// and stained glass past them.
for (const s of [-1, 1]) {
  kit.books(s * 6.75, BACK + 0.9, 5, 0, 0);
  for (const x of [20.58, 26.2]) kit.glass(s * x, 1.5, BACK + 0.6, 0, 2.4);
  for (const z of [-54.6, -71]) kit.glass(s * INNER, 1.5, z, (-s * Math.PI) / 2, 2.4);
  kit.potted(s * 23.4, 0, BACK + 1.5, 0.8);
}
// The Headmaster's desk (his letter is on it) and chair, just inside the
// doors on the left; the crown on its stand on the right.
const DESK: [number, number] = [-6.5, MID - 3.2];
kit.put("desk", DESK[0], 0, DESK[1], Math.PI, { stretch: [0.75, 1, 0.75], color: "#2a4a3a" });
kit.solid([DESK[0], 0.51, DESK[1]], [3, 1.02, 1.2]);
kit.put("deskSet", DESK[0] + 0.2, 1.03, DESK[1], Math.PI);
props.push({ kind: "candle", pos: [DESK[0] - 1.2, 1.02, DESK[1]], scale: 1.2 });
kit.chair(DESK[0], 0, DESK[1] + 1.15, Math.PI, CARPET, true);
kit.put("crown", 6.5, 0, DESK[1], 0, { color: "#5a2a8a" });
kit.solid([6.5, 0.75, DESK[1]], [0.85, 1.5, 0.85]);

// A clipped hedge from one corner to another: tall enough to hide behind, or
// knee-high along a path.
function hedge(x0: number, z0: number, x1: number, z1: number, tall: boolean): void {
  const h = tall ? 2.6 : 1;
  kit.row(tall ? "hedgeTall" : "hedge", 2, x0, z0, x1, z1, 0);
  kit.solid([(x0 + x1) / 2, h / 2, (z0 + z1) / 2], [Math.hypot(x1 - x0, z1 - z0), h, 0.8], Math.atan2(-(z1 - z0), x1 - x0));
}

// ---- The Spell Garden (southwest corner, Chapter I) ----

const G = { x0: -37.5, x1: -24, z0: 20, z1: 37.5 };
hedge(G.x0, G.z0, G.x1 + 0.4, G.z0, true);
hedge(G.x1, 20, G.x1, 26, true);
hedge(G.x1, 29, G.x1, 37.5, true);
boxes.push({ pos: [G.x1, 1.3, 27.5], size: [0.4, 2.6, 3], color: BARRIER, gate: "area:garden" });
// The pond, a rim of stone round it and ferns at its corners.
for (const [x, z, w, d] of [[-31, 25.4, 4.6, 0.4], [-31, 29.6, 4.6, 0.4], [-33.1, 27.5, 0.4, 3.8], [-28.9, 27.5, 0.4, 3.8]]) boxes.push({ pos: [x, 0.09, z], size: [w, 0.18, d], color: STONE_DARK });
props.push({ kind: "water", pos: [-31, 0.12, 27.5], size: [3.9, 3.9], color: "#24608f" });
for (const [x, z, k] of [[-33.6, 25, 1.1], [-28.5, 30.1, 1], [-33.5, 30, 0.8], [-29.4, 24.6, 0.7], [-36.4, 21.6, 1.3], [-25.4, 36.2, 1.2]]) props.push({ kind: "model", name: "fern", pos: [x, 0, z], yaw: x + z, scale: k });
for (const [x, z, k] of [[-36.6, 23.8, 1.1], [-25.2, 32.2, 1.3], [-29.2, 36.6, 1]]) props.push({ kind: "model", name: "toadstool", pos: [x, 0, z], yaw: x, scale: k, color: "#c8323c" });
// Flower beds, each edged with stone.
for (const [x, z] of [
  [-34.5, 23.5],
  [-34.5, 34],
  [-27.5, 34],
  [-31, 34],
]) {
  boxes.push({ pos: [x, 0.13, z], size: [2.5, 0.26, 1.7], color: STONE_DARK });
  boxes.push({ pos: [x, 0.15, z], size: [2.2, 0.26, 1.4], color: SOIL });
  props.push({ kind: "flowers", pos: [x, 0.27, z], size: [2.1, 1.3] });
}
// The frost shrine.
kit.put("shrine", -35.5, 0, 28.5);
kit.solid([-35.5, 0.7, 28.5], [1.3, 1.4, 1.3]);
kit.put("lectern", -27, 0, 22.4, Math.PI, { color: "#3b8c5a", scale: 0.9 }); // the note
kit.solid([-27, 0.6, 22.4], [0.8, 1.2, 0.7]);

// ---- The Observatory (southeast corner, Chapter II) ----

const O = { x0: 24, x1: 37.5, z0: 20, z1: 37.5 };
boxes.push({ pos: [(O.x0 + O.x1) / 2, 1.3, O.z0], size: [O.x1 - O.x0, 2.6, 0.8], color: STONE_DARK });
boxes.push({ pos: [O.x0, 1.3, 23], size: [0.8, 2.6, 6], color: STONE_DARK });
boxes.push({ pos: [O.x0, 1.3, 33.25], size: [0.8, 2.6, 8.5], color: STONE_DARK });
kit.row("coping", 2.5, O.x0 - 0.4, O.z0, O.x1, O.z0, 2.6, [0.8, 0.86]);
kit.row("coping", 2.5, O.x0, 20.4, O.x0, 26, 2.6, [0.8, 0.86]);
kit.row("coping", 2.5, O.x0, 29, O.x0, 37.4, 2.6, [0.8, 0.86]);
boxes.push({ pos: [O.x0, 1.3, 27.5], size: [0.4, 2.6, 3], color: BARRIER, gate: "area:observatory" });
// The tower (3.5 m up), a ramp to it from the north, a low parapet, and a
// brass dome open to the sky.
const OBS_TOP = 3.5;
const obsRun = 7;
boxes.push({ pos: [32, OBS_TOP / 2, 32], size: [6, OBS_TOP, 6], color: STONE });
boxes.push({ pos: [32, OBS_TOP / 2 - 0.2, 29 - obsRun / 2], size: [3, 0.4, Math.hypot(obsRun, OBS_TOP)], color: WOOD, rot: [-Math.atan2(OBS_TOP, obsRun), 0, 0] });
kit.put("observatory", 32, 0, 32);
for (const s of [-1, 1]) {
  kit.solid([32 + s * 2.8, OBS_TOP + 0.4, 32], [0.4, 0.8, 6]);
  kit.solid([32 + s * 1.66, OBS_TOP / 2, 29 - obsRun / 2], [0.32, OBS_TOP + 0.5, obsRun]);
  for (const t of [-1, 1]) kit.solid([32 + s * 2.9, OBS_TOP + 1.6, 32 + t * 2.9], [0.62, 3.2, 0.62]);
}
kit.solid([32, OBS_TOP + 0.4, 34.8], [6, 0.8, 0.4]);
// The telescope, and Vale's star chart.
kit.put("telescope", 33.4, OBS_TOP, 33.4, 0.5);
kit.solid([33.4, OBS_TOP + 0.8, 33.4], [0.6, 1.6, 0.6]);
kit.put("lectern", 30.8, OBS_TOP, 30.4, Math.PI, { color: "#26306b", scale: 0.9 });
kit.solid([30.8, OBS_TOP + 0.6, 30.4], [0.8, 1.2, 0.7]);

// ---- Stations around the plaza: Spellbook, Wardrobe, Chronicle ----

// A spot on a 10 m circle around the plaza, and the yaw that faces the middle.
const around = (deg: number): { x: number; z: number; yaw: number } => {
  const a = (deg * Math.PI) / 180;
  return { x: 10 * Math.cos(a), z: 10 * Math.sin(a), yaw: Math.atan2(Math.cos(a), Math.sin(a)) };
};
const spellbook = around(120);
kit.put("lectern", spellbook.x, 0, spellbook.z, spellbook.yaw, { color: "#7a3b9e", scale: 1.05 });
kit.solid([spellbook.x, 0.65, spellbook.z], [1, 1.3, 0.8], spellbook.yaw);
const wardrobe = around(60);
kit.put("wardrobe", wardrobe.x, 0, wardrobe.z, wardrobe.yaw + Math.PI);
kit.solid([wardrobe.x, 1.3, wardrobe.z], [1.7, 2.6, 0.6], wardrobe.yaw);
const chronicle = around(240);
const map = around(300);
kit.put("lectern", map.x, 0, map.z, map.yaw, { color: "#7a4a2a", scale: 1.05 });
kit.solid([map.x, 0.65, map.z], [1, 1.3, 0.8], map.yaw);
kit.put("noticeBoard", chronicle.x, 0, chronicle.z, chronicle.yaw + Math.PI);
kit.solid([chronicle.x, 1.3, chronicle.z], [3, 2.6, 0.3], chronicle.yaw);

// Where to stand to use each one: a little in front, toward the plaza.
const front = (p: { x: number; z: number; yaw: number }, d = 1.2): Vec3 => [p.x - Math.sin(p.yaw) * d, 0, p.z - Math.cos(p.yaw) * d];
const stations: Station[] = [
  { id: "spellbook", kind: "spellbook", pos: front(spellbook), label: "Spellbook" },
  { id: "wardrobe", kind: "wardrobe", pos: front(wardrobe), label: "Wardrobe" },
  { id: "chronicle", kind: "chronicle", pos: front(chronicle), label: "The Chronicle" },
  { id: "map", kind: "secrets", pos: front(map), label: "The Prowler's Map" },
  { id: "garden", kind: "tablet", pos: [-27, 0, 23.6], label: "A note", tablet: "garden" },
  { id: "observatory", kind: "tablet", pos: [30.8, OBS_TOP, 31.4], label: "Star chart", tablet: "observatory" },
  { id: "sanctum", kind: "tablet", pos: [DESK[0], 0, DESK[1] - 1.1], label: "The Headmaster's letter", tablet: "sanctum" },
];

const labels: Label[] = [
  { pos: [spellbook.x, 3, spellbook.z], title: "Spellbook", subtitle: "Choose your spell", color: "#b48cff" },
  { pos: [wardrobe.x, 3.6, wardrobe.z], title: "Wardrobe", subtitle: "Hats and robes", color: "#5ac8ff" },
  { pos: [chronicle.x, 3.4, chronicle.z], title: "The Chronicle", subtitle: "The story so far", color: "#e8c547" },
  { pos: [map.x, 3, map.z], title: "The Prowler's Map", subtitle: "What this castle is hiding", color: "#d9a05a" },
  { pos: [-22.8, 4, 27.5], title: "The Spell Garden", color: "#8fe3ff", unlock: "area:garden" },
  { pos: [22.8, 4, 27.5], title: "The Observatory", color: "#ffe066", unlock: "area:observatory" },
  { pos: [0, 9.4, FRONT + 2.6], title: "The Academy", subtitle: "The Hall of Trials", color: "#ff8fb8" },
  { pos: [0, 5.9, MID + 3.2], title: "The Sanctum", color: "#ff8fb8", unlock: "area:sanctum", near: 45 },
  { pos: [-7.6, 4.9, FRONT - 2.4], title: "Upstairs", subtitle: "Common Room · Library", color: "#ffd25a", near: 32 },
  { pos: [7.6, 4.9, FRONT - 2.4], title: "Upstairs", subtitle: "Potions · Champions · Office", color: "#ffd25a", near: 32 },
  { pos: [-13, 3, BACK + 2.6], title: "Trial V", color: "#7b5bd6", unlock: "area:trial5", onlyLocked: true, near: 32 },
  { pos: [13, 3, BACK + 2.6], title: "Trial VI", color: "#c65bd6", unlock: "area:trial6", onlyLocked: true, near: 32 },
  { pos: [INNER - 1.4, 3, SANC_Z], title: "Trial VII", color: "#ffcf5a", unlock: "area:trial7", onlyLocked: true, near: 32 },
  { pos: [-INNER + 1.4, 3, SANC_Z], title: "Trial VIII", color: "#bff4ff", unlock: "area:trial8", onlyLocked: true, near: 32 },
  { pos: [18, 3, MID - 2.4], title: "Trial IX", color: "#9a7bff", unlock: "area:trial9", onlyLocked: true, near: 32 },
];

// (Every light costs every lit pixel, so the ground floor makes do with one
// light per room now that the upper floor has its own.)
const lights: PointLightDef[] = [
  { pos: [0, 6.5, HALL_Z], color: "#ffd7a0", intensity: 50, distance: 30 },
  { pos: [18.6, 4.3, MID + 3], color: "#9fd8ff", intensity: 9, distance: 9 }, // the statue's staff
  { pos: [0, 4.2, SANC_Z], color: "#ffd7a0", intensity: 40, distance: 30 },
];
for (const z of [SANC_Z + 5.6, SANC_Z - 5.6]) props.push({ kind: "chandelier", pos: [0, UPPER - 0.4, z], size: [1.5, 1.7], light: true });

// ---- The upper floor (academyUpper.ts) ----

{
  const upper = upperFloor(boxes, props, { front: FRONT, mid: MID, back: BACK, inner: INNER });
  stations.push(...upper.stations);
  labels.push(...upper.labels);
  lights.push(...upper.lights);
}

// ---- The rest of the castle, each part in its own file ----

const houses = houseTowers(boxes, props);
const lion = lionTower(boxes, props);
const raven = ravenTower(boxes, props);
const deep = dungeons(boxes, props);
const hall = greatHall(boxes, props);
const stairs = grandStairs(boxes, props);
const below = cellars(boxes, props);
const vanishing = cabinets(mason, kit);
for (const part of [houses, lion, raven, deep, hall, stairs, below]) {
  stations.push(...part.stations);
  labels.push(...part.labels);
}
for (const part of [lion, raven, deep, hall, stairs, below]) lights.push(...part.lights);
labels.push(...court.labels, ...outside.labels);
lights.push(...outside.lights);

// ---- Central plaza ----

boxes.push({ pos: [0, 0.15, 0], size: [14, 0.3, 14], color: FLAGSTONE });
// The fountain: a low eight-sided rim round a shallow pool (you can wade in
// it), and two stone bowls.
props.push({ kind: "fountain", pos: [0, 0.3, 0] });
for (let i = 0; i < 8; i++) {
  const a = (i * Math.PI) / 4;
  kit.solid([Math.sin(a) * 3.36, 0.6, Math.cos(a) * 3.36], [3.0, 0.6, 0.6], a);
}
kit.solid([0, 1.2, 0], [1.1, 1.8, 1.1]);
kit.solid([0, 1.7, 0], [2.7, 0.3, 2.7], Math.PI / 8);
// Benches at the plaza's corners, looking at it.
for (const x of [-1, 1]) {
  for (const z of [-1, 1]) {
    kit.put("bench", x * 5.6, 0.3, z * 5.6, Math.atan2(-x, -z));
    kit.solid([x * 5.6, 0.55, z * 5.6], [2.05, 0.5, 0.56], Math.atan2(-x, -z));
  }
}
// The academy's crystal, hovering over the fountain.
props.push({ kind: "crystal", pos: [0, 4.6, 0], color: GOLD, scale: 0.9 });
// The path north to the academy door, and south to where you arrive.
boxes.push({ pos: [0, 0.03, -16], size: [3, 0.06, 18], color: FLAGSTONE }); // plaza edge (-7) to the steps (-25)
boxes.push({ pos: [0, 0.03, 22], size: [3, 0.06, 30], color: FLAGSTONE });

// ---- Portals ----

// Angles around the plaza (0 = east, 90 = south; north is the academy).
// (The trials are all inside the academy; the path north to its doors is clear.)
const portalAngles: [string, number, string][] = [
  ["tag", 30, "#ff5a4a"],
  ["infection", 0, "#7dff5a"],
  ["ctf", 330, "#ffd25a"],
  ["royale", 180, "#ff3d8b"],
  ["horde", 210, "#ff7a2a"],
  ["ditchquid", 150, "#ffd25a"],
];

const ringPortals: Portal[] = portalAngles.map(([room, degrees, color]) => {
  const a = (degrees * Math.PI) / 180;
  // Face the center: front = (-sin yaw, -cos yaw) must point at (-cos a, -sin a).
  return { room, pos: [PORTAL_RING * Math.cos(a), 0, PORTAL_RING * Math.sin(a)] as Vec3, yaw: Math.atan2(Math.cos(a), Math.sin(a)), color };
});

// Inside the academy: Trials I to III on the Hall of Trials' inner wall
// (facing the doors), and IV to IX in the Sanctum behind it: IV to VI on the
// back wall, VII and VIII on the east and west walls, IX by the doors.
// V to IX are behind barriers until the chapter before them is done (IV
// opens with the Sanctum).
const hallPortals: Portal[] = [
  { room: "trial1", pos: [-18, 0, MID + 1.2], yaw: Math.PI, color: "#8f7bff" },
  { room: "trial2", pos: [-7.6, 0, MID + 1.2], yaw: Math.PI, color: "#6f9dff" },
  { room: "trial3", pos: [7.6, 0, MID + 1.2], yaw: Math.PI, color: "#5ad1ff" },
];
const sanctumPortals: Portal[] = [
  { room: "trial4", pos: [0, 0, BACK + 1.2], yaw: Math.PI, color: "#9f7bff" },
  { room: "trial5", pos: [-13, 0, BACK + 1.2], yaw: Math.PI, color: "#7b5bd6" },
  { room: "trial6", pos: [13, 0, BACK + 1.2], yaw: Math.PI, color: "#c65bd6" },
  { room: "trial7", pos: [INNER - 1.2, 0, SANC_Z], yaw: Math.PI / 2, color: "#ffcf5a" },
  { room: "trial8", pos: [-INNER + 1.2, 0, SANC_Z], yaw: -Math.PI / 2, color: "#bff4ff" },
  { room: "trial9", pos: [18, 0, MID - 1.2], yaw: 0, color: "#9a7bff" },
];

// Their signs float lower than outdoors, under the upper floor.
for (const p of [...hallPortals, ...sanctumPortals]) p.signY = PORTAL_STEP + PORTAL_HEIGHT + 1.1;

export const portals: Portal[] = [...ringPortals, ...hallPortals, ...sanctumPortals];

const PILLAR = 0.74;
for (const portal of portals) {
  const rot: Vec3 = [0, portal.yaw, 0];
  const pillarH = PORTAL_HEIGHT + 0.4;
  const side = PORTAL_WIDTH / 2 + PILLAR / 2;
  // A step, the carved arch (a model: what's solid about it is its legs and
  // its top), and a dark back wall (you can only go in the front).
  boxes.push({ pos: portalPoint(portal, 0, PORTAL_STEP / 2, 0.2), size: [PORTAL_WIDTH + 2.4, PORTAL_STEP, 2.6], color: STONE, rot });
  props.push({ kind: "model", name: "portalArch", pos: portalPoint(portal, 0, PORTAL_STEP, 0), yaw: portal.yaw + Math.PI, color: portal.color });
  for (const s of [-side, side]) {
    boxes.push({ pos: portalPoint(portal, s, PORTAL_STEP + pillarH / 2, 0), size: [PILLAR, pillarH, PILLAR], color: STONE_DARK, rot, invisible: true });
  }
  boxes.push({ pos: portalPoint(portal, 0, PORTAL_STEP + pillarH + 0.4, 0), size: [PORTAL_WIDTH + 2 * PILLAR, 0.8, PILLAR + 0.2], color: STONE_DARK, rot, invisible: true });
  // Torches in front of each arch.
  if (ringPortals.includes(portal)) {
    for (const side of [-3.3, 3.3]) props.push({ kind: "torch", pos: portalPoint(portal, side, PORTAL_STEP, 1.3), light: false });
  }
  boxes.push({ pos: portalPoint(portal, 0, PORTAL_STEP + pillarH / 2, -0.6), size: [PORTAL_WIDTH + 0.4, pillarH, 0.3], color: "#241c3a", rot, invisible: true });
  // A flagstone path from the plaza to the portal (the courtyard ones).
  if (ringPortals.includes(portal)) boxes.push({ pos: portalPoint(portal, 0, 0.03, 6), size: [2.4, 0.06, 7], color: FLAGSTONE, rot });
}
for (const [room, gate] of [
  ["trial5", "area:trial5"],
  ["trial6", "area:trial6"],
  ["trial7", "area:trial7"],
  ["trial8", "area:trial8"],
  ["trial9", "area:trial9"],
]) {
  const portal = sanctumPortals.find((p) => p.room === room)!;
  boxes.push({
    pos: portalPoint(portal, 0, PORTAL_STEP + PORTAL_HEIGHT / 2, 0.9),
    size: [PORTAL_WIDTH + 0.6, PORTAL_HEIGHT + 0.4, 0.3],
    color: BARRIER,
    rot: [0, portal.yaw, 0],
    gate,
  });
}

// ---- Greenery ----

for (const [x, z, s] of [
  [-30, 30, 1.2],
  [-28, -10, 1],
  [31, -10.5, 1.3],
  [-12, 31, 0.9],
  [12, 31, 1],
  [-28, 8, 0.8],
  [28, 6, 0.9],
  [-18, 34, 1.1],
  [18, 34, 1.05],
  [-34, -2, 1],
  [34, -4, 1.1],
  [-20, 13, 0.85],
  [20, 12, 0.9],
]) {
  tree(boxes, props, x, z, s);
}
// Pines along the walls.
for (const [x, z] of [[35, -22.5], [35, 14], [-35, 14], [-8, 35], [8, 35]]) {
  tree(boxes, props, x, z, 0.9 + ((x * 7 + z * 3) % 5 + 5) / 25, "pine");
}
// Bushes, rocks and flower beds.
for (const [x, z] of [[-9, -8], [9, -8], [-9, 8], [9, 8], [-24, -12.6], [24, -12.6]]) props.push({ kind: "bush", pos: [x, 0, z] });
for (const [x, z, sc] of [[-33, 4, 1], [33, 22.5, 0.8]]) props.push({ kind: "rock", pos: [x, 0, z], scale: sc });
for (const [x, z] of [[-6.5, -12], [6.5, -12], [-6.5, 12.5], [6.5, 12.5]]) props.push({ kind: "flowers", pos: [x, 0, z], size: [3, 1.2] });
// Lamps along the paths (a few give real light on Ultra).
for (const z of [-11, -19]) for (const x of [-2.2, 2.2]) props.push({ kind: "lamp", pos: [x, 0, z], light: z === -19 });
for (const z of [12, 19, 25, 32]) for (const x of [-2.2, 2.2]) props.push({ kind: "lamp", pos: [x, 0, z], light: z === 12 });
// Hedges lining the arrival path.
for (const x of [-3, 3]) for (const z of [16, 22, 28]) hedge(x, z - 2, x, z + 2, false);

// ---- People (Phase 16): teachers to talk to, students wandering about ----
// (Drawn and moved by your own browser only; see client/src/npcs/Npcs.ts.)
props.push(
  { kind: "npc", talk: "thistle", pos: [-7.4, 0, 9.4], yaw: 2.4 },
  { kind: "npc", talk: "rook", pos: [-12.6, 0, 3.6], yaw: -1.9 },
  { kind: "npc", talk: "quill", pos: [-7.8, 0, -7.4], yaw: 0.9 },
  { kind: "npc", talk: "bram", pos: [-20.5, 0, 25], yaw: -1.2 },
  { kind: "npc", talk: "grimble", pos: [-36.6, 0.04, -40], yaw: 0.5 },
  { kind: "npc", talk: "ned", pos: [-60, 0.04, HALL.z], yaw: Math.PI / 2, scale: 2 },
  { kind: "npc", talk: "poultice", pos: [48.9, 0.04, -57.8], yaw: -Math.PI / 2 },
);
for (const [x, z, r] of [
  [-48.4, HALL.z - 1.4, 1.2],
  [-70, HALL.z + 0.8, 1.4],
  [-37, -52, 1.6],
  [36.4, -42.6, 2],
  [47, -33.6, 2],
  [8, 20, 4],
  [-9, 22, 4],
  [12, -6, 4],
  [-13, -3, 3],
  [9, -21, 3],
  [-10, -20, 3],
  [20, 20, 5],
  [-15, 10, 3],
]) {
  props.push({ kind: "student", pos: [x, 0, z], scale: r });
}

export const academy: Level = {
  id: "academy",
  name: "The Academy",
  spawn: [0, 1.2, 25],
  spawnSpread: 1.5,
  spawnYaw: 0, // facing north, at the plaza and the academy
  killY: FALL_RESPAWN_Y,
  sky: "#a9c8f5",
  skyStyle: "golden",
  lightDetail: 3.6,
  shadowReach: 110,
  boxes,
  props,
  portals,
  stations,
  labels,
  lights,
  teleporters: [...houses.teleporters, ...lion.teleporters, ...raven.teleporters, ...deep.teleporters, ...vanishing],
  ladders: [...below.ladders, ...outside.ladders],
  movingStairs: stairs.movingStairs,
  doors: [...raven.doors, ...deep.doors, ...stairs.doors, ...below.doors],
  vigil: VIGIL,
  lake: LAKE,
  willow: { pos: [WILLOW.x, 0, WILLOW.z], limbs: [0.55, 1.75, 3.05, 4.4, 5.65], door: "willow" },
  secrets,
  courage: lion.courage,
};
