// The academy's upper floor (Spencer's 2026-10-06 request): a grand staircase
// up from either side of the great doors, and over the Hall of Trials an open
// atrium: the Common Room on its west side, the Study Hall on its east (both
// walled off from it: you can't see into them from the hall), and a bridge over
// the Sanctum's doors. Over
// the Sanctum, the Portrait Gallery (armor and paintings) leads to the
// Library, the Hall of Champions (the leaderboards) and the
// Champions' Chamber (the Goblet of Fire). None of it is gated: it's somewhere to explore and hang out.
//
// Everything is level data like the rest of the hub (its furniture comes from
// furnish.ts); academy.ts calls upperFloor() with its own boxes and props.

import { Furnisher, type Gap } from "./furnish.ts";
import { Mason } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop, Station } from "./types.ts";

export const UPPER = 7.6; // the upper floor's walking height
const SLAB = 0.4;
const CEIL = 14; // underside of the academy's roof

const WALL = "#857f99";
const STONE = "#8d8aa6";
const STONE_DARK = "#57536f";
const WOOD_DARK = "#4e3322";
const GOLD = "#e8c547";
const SILVER = "#c9ccd8";
const BRONZE = "#b0723a";
const CARPET = "#8c2a3c";

export type AcademyFrame = {
  front: number; // z of the facade (its inside face is 0.6 further in)
  mid: number; // z of the wall between the Hall of Trials and the Sanctum
  back: number; // z of the back wall
  inner: number; // inside face of the side walls (x = +-inner)
};

export function upperFloor(boxes: Box[], props: Prop[], f: AcademyFrame): { stations: Station[]; labels: Label[]; lights: PointLightDef[] } {
  const { front, mid, back, inner } = f;
  const F = UPPER;
  const zFront = front - 0.6; // inside face of the facade
  const zMidN = mid + 0.3; // the inner wall's hall-side face
  const zMidS = mid - 0.3; // ...and its Sanctum-side face
  const zBack = back + 0.6; // inside face of the back wall
  const HEAD = CEIL - F; // room height upstairs
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];

  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string, extra: Partial<Box> = {}) =>
    boxes.push({ pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)], color, ...extra });
  const floor = (x0: number, x1: number, z0: number, z1: number) => box(x0, x1, F - SLAB, F, z0, z1, STONE);
  const kit = new Furnisher(boxes, props);
  const mason = new Mason(boxes);
  const rail = (x0: number, z0: number, x1: number, z1: number) => kit.rail(x0, z0, x1, z1, F);
  // A beam under a ceiling.
  const beam = (x0: number, x1: number, z0: number, z1: number, top: number, deep = 0.34) => box(x0, x1, top - deep, top, z0, z1, WOOD_DARK);
  const sconce = (x: number, y: number, z: number, yaw: number) => props.push({ kind: "sconce", pos: [x, y, z], yaw, light: false });
  const painting = (x: number, y: number, z: number, yaw: number, w: number, h: number, subject: string, color?: string) =>
    props.push({ kind: "painting", pos: [x, y, z], yaw, size: [w, h], name: subject, color });
  // A suit of armor on a plinth (solid), facing yaw.
  const armor = (x: number, z: number, yaw: number, plume: string) => {
    box(x - 0.5, x + 0.5, F, F + 0.3, z - 0.5, z + 0.5, STONE_DARK);
    boxes.push({ pos: [x, F + 1.5, z], size: [0.7, 2.4, 0.6], color: STONE_DARK, invisible: true });
    props.push({ kind: "armor", pos: [x, F + 0.3, z], yaw, color: plume });
  };
  // The carved stone arch in a doorway (in a wall along x at z).
  const doorFrame = (x: number, z: number, w: 3 | 4) => kit.put(`doorway${w}`, x, F, z);

  // ---- The grand staircase ----
  // Two flights up from either side of the great doors, along the facade,
  // to landings at the gallery's front corners. Solid steps (nothing to fall
  // through), each 28 cm: the player's autostep takes up to 35.
  const STEPS = 27;
  const X0 = 5.2; // the first step, either side of the doors (clear of the open door leaves)
  const X1 = 15.8; // the top of the flight
  const run = (X1 - X0) / STEPS;
  const rise = F / STEPS;
  const sz0 = zFront - 3.2; // the flight's inner edge (it runs along the facade)
  for (const s of [-1, 1]) {
    for (let i = 0; i < STEPS; i++) {
      const top = rise * (i + 1);
      const a = s * (X0 + i * run);
      const b = s * X1; // each step runs on to the top, so it's solid underneath
      box(Math.min(a, b), Math.max(a, b), 0, top, sz0, zFront, STONE);
    }
    // What you walk on is a smooth slope over the steps' edges, from the
    // first step to the top one; what you see is a carpet up the steps.
    const nx0 = X0;
    const nx1 = X1 - run;
    const slope = Math.atan2(F - rise, nx1 - nx0);
    const len = Math.hypot(F - rise, nx1 - nx0);
    const cx = s * (nx0 + nx1) / 2;
    const cy = (rise + F) / 2 + 0.01;
    boxes.push({ pos: [cx, cy, (sz0 + zFront) / 2], size: [len, 0.02, 1.6], color: CARPET, rot: [0, 0, s * slope], invisible: true });
    kit.put("stairCarpet", s * X0, 0, (sz0 + zFront) / 2, 0, { stretch: [s, 1, 1], color: CARPET });
    // The stone banister on the open side, a lamp at each end.
    boxes.push({ pos: [cx, cy + 0.5, sz0 + 0.12], size: [len, 0.9, 0.26], color: STONE, rot: [0, 0, s * slope], invisible: true });
    kit.put("stairRail", s * X0, 0, sz0 + 0.12, 0, { stretch: [s, 1, 1] });
    kit.solid([s * (X0 - 0.12), 0.7, sz0 + 0.12], [0.44, 1.4, 0.44]);
    kit.solid([s * (X0 + 10.41), F + 0.6, sz0 + 0.12], [0.44, 1.2, 0.44]);
    for (const [x, y] of [[X0 - 0.12, 1.81], [X0 + 10.41, F + 1.66]]) lights.push({ pos: [s * x, y, sz0 + 0.12], color: "#ffd08a", intensity: 5, distance: 9 });
  }

  // ---- The gallery over the Hall of Trials ----
  const WING = 11; // the atrium (open to the roof) is |x| < WING
  const BRIDGE = mid + 2.8; // the bridge over the Sanctum's doors: z from here to the inner wall
  const [SCREEN, SCREEN_IN] = [WING + 0.25, WING + 0.7]; // the rooms' walls: the atrium's side, the room's side
  const LAND = 19.6; // the end wall of the landings at the top of the stairs
  const DOOR = 17.7; // the middle of the doorway from there into the room
  for (const s of [-1, 1]) {
    const lo = (a: number, b: number) => Math.min(s * a, s * b);
    const hi = (a: number, b: number) => Math.max(s * a, s * b);
    floor(lo(WING, inner), hi(WING, inner), zMidN, sz0); // the wing
    floor(lo(X1, inner), hi(X1, inner), sz0, zFront); // the landing at the top of the stairs
    rail(s * WING, sz0, s * WING, BRIDGE); // the atrium's edge
    // The wall that closes the room off from the atrium, just behind the
    // columns, and on past the end of the bridge. A stained window in every bay.
    mason.wallZ(lo(SCREEN, SCREEN_IN), hi(SCREEN, SCREEN_IN), zMidN, sz0, F, CEIL, WALL);
    for (let i = 0; i < 3; i++) kit.glass(s * SCREEN, F + 1.3, sz0 + ((BRIDGE - sz0) * (i + 0.5)) / 3, (-s * Math.PI) / 2, 2.4);
    // The stairs end on a landing of their own. The door is round the corner
    // from the top step, so nobody on the stairs or below sees into the room.
    mason.wallX(sz0 - 0.4, sz0, lo(SCREEN, LAND + 0.3), hi(SCREEN, LAND + 0.3), F, CEIL, WALL, [[s * DOOR - 1.5, s * DOOR + 1.5, F, F + 3.4]]);
    mason.wallZ(lo(LAND, LAND + 0.3), hi(LAND, LAND + 0.3), sz0, zFront, F, CEIL, WALL);
    doorFrame(s * DOOR, sz0 - 0.2, 3);
    sconce(s * (LAND - 0.02), F + 2.6, sz0 + 0.6, (-s * Math.PI) / 2);
    lights.push({ pos: [s * (LAND - 1.6), F + 3.6, (sz0 + zFront) / 2], color: "#ffd08a", intensity: 9, distance: 9 });
    // Columns and arches down both sides of the atrium, holding up the
    // gallery and the ceiling over it.
    const line: [number, number][] = [0, 1, 2, 3].map((i) => [s * WING, sz0 + ((BRIDGE - sz0) * i) / 3]);
    for (const [x, z] of line) {
      kit.pier("pierLow", x, 0, z, 5);
      kit.pier("pierUp", x, F, z, 4.2);
    }
    kit.arches(line, 5, "#4a2a9e");
    kit.arches(line, F + 4.2, "#4a2a9e");
    kit.pier("pierLow", s * 4.2, 0, BRIDGE, 5);
    // Banners down the columns either side of the Sanctum's doors.
    props.push({ kind: "banner", pos: [s * 4.2, 5, BRIDGE + 0.62], yaw: 0, size: [0.95, 3.2], color: "#4a2a9e" });
    props.push({ kind: "banner", pos: [s * WING, 5, BRIDGE + 0.62], yaw: 0, size: [0.95, 3.2], color: s > 0 ? "#7a1f4a" : "#1f4f8f" });
    // Beams under the gallery's floor and its ceiling.
    for (let z = BRIDGE + 2.6; z < sz0; z += 2.57) {
      beam(lo(WING, inner), hi(WING, inner), z - 0.14, z + 0.14, F - SLAB);
      beam(lo(WING, inner), hi(WING, inner), z - 0.14, z + 0.14, CEIL);
    }
  }
  kit.arches([[-WING, BRIDGE], [-4.2, BRIDGE], [4.2, BRIDGE], [WING, BRIDGE]], 5, "#4a2a9e");
  floor(-WING, WING, zMidN, BRIDGE);
  rail(-WING, BRIDGE, WING, BRIDGE);
  // Chandeliers over the atrium, on long chains from the roof's timbers.
  for (const z of [front - 7.4, front - 15.8]) props.push({ kind: "chandelier", pos: [0, 23, z], size: [2.2, 11], light: true });

  // ---- The Common Room (west wing) ----
  const CR = { x: -(WING + inner) / 2, z: (sz0 + zMidN) / 2 };
  kit.planks(-inner, -WING - 0.75, zMidN, sz0, F);
  kit.planks(-inner, -X1, sz0, zFront, F);
  {
    const paint = "#b08d62";
    kit.wall(-inner, zFront, -inner, zMidN, F, CEIL, paint, 1.2, [[zFront - CR.z - 2, zFront - CR.z + 2]]);
    kit.wall(-LAND - 0.3, zFront, -inner, zFront, F, CEIL, paint);
    kit.wall(-inner, zMidN, -WING - 0.6, zMidN, F, CEIL, paint, 1.2, [[2.1, 7.9, 4.3], [7.9, 11.2, 3.6]]);
    kit.wall(-SCREEN_IN, zMidN, -SCREEN_IN, sz0 - 0.4, F, CEIL, paint);
    kit.wall(-SCREEN_IN, sz0 - 0.4, -LAND - 0.3, sz0 - 0.4, F, CEIL, paint, 1.2, [[DOOR - 1.84 - SCREEN_IN, DOOR + 1.84 - SCREEN_IN, 3.6]]);
    kit.wall(-LAND - 0.3, sz0 - 0.4, -LAND - 0.3, zFront, F, CEIL, paint);
  }
  kit.fireplace(-inner, F, CR.z, Math.PI / 2);
  painting(-inner + 0.9, F + 3.55, CR.z, Math.PI / 2, 2.2, 1.7, "landscape|The Academy in Spring");
  kit.rug(-inner + 5.6, F, CR.z, 6, 7.4, "#6a2a4a");
  kit.armchair(-inner + 4, F, CR.z - 2.4, -1.03, "#7a1f3a"); // facing the fire
  kit.armchair(-inner + 4, F, CR.z + 2.4, -2.11, "#1f3a7a");
  // A sofa facing the fire, and a low table.
  kit.armchair(-inner + 8, F, CR.z, -Math.PI / 2, "#3a5a2a", 3.6);
  kit.table(-inner + 5.6, F, CR.z, 1.6, 1, 0.5);
  props.push({ kind: "candle", pos: [-inner + 5.6, F + 0.5, CR.z], scale: 1 });
  kit.in("openBook", -inner + 5.9, F + 0.5, CR.z + 0.1, 0.5, { color: "#7a3b9e" });
  painting(-SCREEN_IN - 0.08, F + 3.2, CR.z - 3.6, -Math.PI / 2, 3.4, 2.2, "landscape|The Hills in Summer");
  painting(-SCREEN_IN - 0.08, F + 3.2, CR.z + 3.6, -Math.PI / 2, 3.4, 2.2, "dragon|A Dragon, Resting");
  // A chess table by the wall.
  const CH = { x: -WING - 3.2, z: front - 17 };
  kit.in("chessTable", CH.x, F, CH.z);
  kit.solid([CH.x, F + 0.4, CH.z], [1.4, 0.8, 1.4]);
  kit.chair(CH.x, F, CH.z - 1.15, 0, "#7a1f3a");
  kit.chair(CH.x, F, CH.z + 1.15, Math.PI, "#1f3a7a");
  // Bookshelves on the inner wall, banners, a window, and plants in urns.
  kit.books(-inner + 5, zMidN + 0.3, 6, 0, F, 4.4);
  for (const [z, color] of [[front - 7.2, "#7a1f4a"], [front - 20.9, "#1f4f8f"]] as const) {
    props.push({ kind: "banner", pos: [-inner + 0.15, F + 5.4, z], yaw: Math.PI / 2, size: [1.2, 3.4], color });
  }
  kit.glass(-inner, F + 1.5, front - 17.3, Math.PI / 2, 2.2);
  for (const [x, z] of [[-inner + 1, sz0 - 1], [-WING - 1.2, zMidN + 1.2]]) kit.potted(x, F, z);
  labels.push({ pos: [-20, F + 4.5, zMidN + 1], title: "The Common Room", color: "#ff9a6a", near: 24 });
  labels.push({ pos: [-LAND + 0.6, F + 4.5, (sz0 + zFront) / 2], yaw: Math.PI / 2, title: "The Common Room", color: "#ff9a6a", near: 12, width: 2 });
  lights.push({ pos: [CR.x, F + 4, CR.z], color: "#ffc890", intensity: 30, distance: 18 });

  // ---- The Study Hall (east wing) ----
  // (Potions was taught here, until it moved down to the dungeons.)
  const SH = { x: (WING + inner) / 2, z: (sz0 + zMidN) / 2 };
  painting(inner - 0.05, F + 3.3, SH.z, -Math.PI / 2, 3.2, 2.1, "castle|The Academy, before the Towers");
  painting(SCREEN_IN + 0.05, F + 3.3, SH.z - 3.6, Math.PI / 2, 3.2, 2.1, "stars|The Winter Sky");
  painting(SCREEN_IN + 0.05, F + 3.3, SH.z + 3.6, Math.PI / 2, 3.2, 2.1, "seascape|The Northern Sea");
  // The desk of whoever has to keep it quiet.
  kit.table(inner - 3, F, SH.z, 1.2, 3, 0.9);
  kit.chair(inner - 1.9, F, SH.z, -Math.PI / 2, "#7a1f3a", true);
  props.push({ kind: "candle", pos: [inner - 3, F + 0.9, SH.z - 1], scale: 1 });
  kit.in("openBook", inner - 3, F + 0.9, SH.z + 0.2, Math.PI / 2, { color: "#3b8c5a" });
  // Six tables to work at, somebody's homework on every one.
  const covers = ["#2f6fa8", "#a8483b", "#5b3a2a", "#3b8c5a", "#7a3b9e", "#c8823c"];
  let n = 0;
  for (const x of [SH.x - 3.2, SH.x + 0.6]) {
    kit.rug(x - 0.4, F, SH.z, 3.4, 13.4, "#1f3a5a");
    for (const z of [SH.z - 5, SH.z, SH.z + 5]) {
      kit.table(x, F, z, 1.6, 2.2, 0.8);
      props.push({ kind: "candle", pos: [x + 0.3, F + 0.8, z], scale: 1.1 });
      for (const s of [-1, 1]) kit.in("openBook", x - 0.3, F + 0.8, z + s * 0.6, Math.PI / 2 + s * 0.2, { color: covers[n++ % covers.length] });
      for (const s of [-1, 1]) kit.chair(x - 1.2, F, z + s * 0.6, Math.PI / 2, "#1f4f8f");
    }
  }
  // Books on the inner wall, either side of the gallery door.
  for (const cx of [14.6, 25.4]) kit.books(cx, zMidN + 0.3, 5.2, 0, F, 4.4);
  kit.glass(inner, F + 1.5, front - 19, -Math.PI / 2, 2.2);
  labels.push({ pos: [20, F + 4.5, zMidN + 1], title: "The Study Hall", color: "#8fb8ff", near: 24 });
  labels.push({ pos: [LAND - 0.6, F + 4.5, (sz0 + zFront) / 2], yaw: -Math.PI / 2, title: "The Study Hall", color: "#8fb8ff", near: 12, width: 2 });
  lights.push({ pos: [SH.x, F + 4, SH.z], color: "#ffd7a0", intensity: 30, distance: 18 });

  // ---- The upper floor over the Sanctum ----
  floor(-inner, inner, zBack, zMidS);
  const CORR = zMidS - 5; // the Portrait Gallery is between the inner wall and here
  const ROOMS = CORR - 0.4; // rooms start behind the gallery's back wall
  const doors: [number, 3 | 4][] = [[-18, 3], [0, 4], [19, 3]]; // library, leaderboards, goblet
  // The gallery's back wall, with three doorways.
  {
    let x = -inner;
    for (const [dx, w] of [...doors, [inner + 1, 0] as [number, number]]) {
      const end = Math.min(inner, dx - w / 2);
      if (end > x) box(x, end, F, CEIL, ROOMS, CORR, WALL);
      if (w) box(dx - w / 2, dx + w / 2, F + 3.4, CEIL, ROOMS, CORR, WALL);
      x = dx + w / 2;
    }
    for (const [dx, w] of doors) doorFrame(dx, (ROOMS + CORR) / 2, w);
  }
  // Walls between the three rooms.
  for (const x of [-8, 8]) box(x - 0.2, x + 0.2, F, CEIL, zBack, ROOMS, WALL);
  // The inner wall's doorways need frames on the gallery side too.
  for (const x of [-20, 0, 20]) doorFrame(x, mid, 3);

  // ---- The Portrait Gallery ----
  box(-inner + 1, inner - 1, F, F + 0.03, CORR + 1.6, zMidS - 1.6, CARPET);
  for (const z of [CORR + 1.72, zMidS - 1.72]) box(-inner + 1, inner - 1, F + 0.03, F + 0.036, z - 0.04, z + 0.04, GOLD);
  for (let x = -27; x <= 27; x += 4.5) beam(x - 0.14, x + 0.14, CORR, zMidS, CEIL);
  {
    const door = (x: number, w: number): Gap => [x - w / 2 - 0.34, x + w / 2 + 0.34, 3.6];
    const plum = "#6e4256";
    kit.wall(-inner, CORR, inner, CORR, F, CEIL, plum, 1, doors.map(([x, w]) => door(x + inner, w)));
    kit.wall(inner, zMidS, -inner, zMidS, F, CEIL, plum, 1, [20, 0, -20].map((x) => door(inner - x, 3)));
  }
  const portraits: [number, string][] = [
    [-25.4, "portrait|Orrin Vale|#4a2a9e"],
    [-14, "dragon|The Wyrm of the Long Winter"],
    [-7.6, "portrait|Seraphine Ashdown|#1f6f5a"],
    [7.6, "seascape|The Drowned Coast"],
    [14, "portrait|Aldous Thorne|#7a1f3a"],
    [25.4, "night|The Academy by Night"],
  ];
  for (const [x, subject] of portraits) {
    const [kind, title, color] = subject.split("|");
    painting(x, F + 3.2, zMidS - 0.08, Math.PI, kind === "portrait" ? 1.9 : 3, kind === "portrait" ? 2.5 : 2, `${kind}|${title}`, color);
  }
  // Suits of armor along the back wall, facing the paintings, and smaller
  // paintings above them.
  const plumes = ["#c8323c", "#3a62c8", "#e8c547", "#3a9e5a"];
  [-27, -23, -13.5, -10, -4.5, 4.5, 10, 14, 24, 27.5].forEach((x, i) => armor(x, CORR + 0.7, 0, plumes[i % plumes.length]));
  for (const [x, subject] of [[-25, "landscape|The Castle Grounds"], [-11.8, "castle|The First Academy"], [12, "stars|The Long Night"], [25.8, "landscape|The Northern Peaks"]] as const) {
    painting(x, F + 4.6, CORR + 0.08, 0, 2.6, 1.7, subject);
  }
  for (const x of [-22, -9, 9, 22]) sconce(x, F + 2.6, zMidS - 0.35, Math.PI);
  // A doorway at either end: to the bridge over the Hourglass Hall, and to
  // the East Range.
  for (const s of [-1, 1]) kit.put("doorway3", s * (inner + 0.3), F, (CORR + zMidS) / 2, Math.PI / 2);
  labels.push(
    { pos: [-18, F + 4.5, (CORR + zMidS) / 2], title: "The Library", color: "#8fb8ff", yaw: 0, near: 14 },
    { pos: [0, F + 4.5, (CORR + zMidS) / 2], title: "Hall of Champions", subtitle: "The leaderboards", color: GOLD, yaw: 0, near: 14 },
    { pos: [19, F + 4.5, (CORR + zMidS) / 2], title: "The Goblet of Fire", subtitle: "The Champions' Chamber", color: "#7fc4ff", yaw: 0, near: 14 },
  );
  lights.push({ pos: [0, F + 4.5, (CORR + zMidS) / 2], color: "#ffd7a0", intensity: 30, distance: 32 });

  // ---- The Library (west) ----
  const LIB = { x0: -inner, x1: -8.2, z0: zBack, z1: ROOMS };
  kit.planks(LIB.x0, LIB.x1, LIB.z0, LIB.z1, F, "#6b4a30");
  // (Its back is open: three arches lead on into the library's great hall,
  // academyLibrary.ts.)
  kit.wall(LIB.x1, LIB.z0, LIB.x1, LIB.z1, F, CEIL, "#4f6152"); // (the side without bookcases)
  // Tall bookcases round the walls (the outer wall, and the gallery wall either
  // side of the door).
  for (const cz of [-61.2, -66.4]) kit.books(LIB.x0 + 0.3, cz, 5, Math.PI / 2, F, 5.2, 0.6, { inside: true });
  // (And two on the outer wall with a gap between them. What fills the gap looks
  // just like them: academyCellars.ts.)
  for (const [a, b] of [[LIB.z0 + 0.6, -72.62], [-70.58, -68.95]]) kit.books(LIB.x0 + 0.3, (a + b) / 2, b - a, Math.PI / 2, F, 5.2, 0.6, { inside: true });
  kit.books(-24.5, LIB.z1 - 0.3, 8, Math.PI, F, 4.4, 0.6, { inside: true });
  kit.books(-11.5, LIB.z1 - 0.3, 6, Math.PI, F, 4.4, 0.6, { inside: true });
  kit.glass(LIB.x0, F + 1.5, -57.4, Math.PI / 2, 2.1);
  // Two freestanding stacks, books on both sides.
  for (const x of [-24, -20.5]) {
    for (const s of [-1, 1]) kit.books(x + s * 0.22, -64.5, 5, (s * Math.PI) / 2, F, 3.6, 0.44, { inside: true });
  }
  // ...and one either side of the way to the arches, with a carpet between them.
  for (const x of [-24.2, -12.6]) {
    for (const s of [-1, 1]) kit.books(x + s * 0.22, -72.4, 4, (s * Math.PI) / 2, F, 3.6, 0.44, { inside: true });
  }
  box(-19.4, -17.4, F + 0.008, F + 0.03, -76, LIB.z1 - 1, "#1f4f8f");
  for (const x of [-19.28, -17.52]) box(x - 0.04, x + 0.04, F + 0.03, F + 0.036, -76, LIB.z1 - 1, GOLD);
  // The reading tables, with candles and open books.
  for (const z of [-61.5, -67.5]) {
    for (const s of [-1, 1]) kit.table(-13.2 + s * 1.05, F, z, 2.1, 1.5);
    for (const s of [-1, 1]) for (const dx of [-1.3, 0, 1.3]) kit.chair(-13.2 + dx, F, z + s * 1.15, s > 0 ? Math.PI : 0, "#1f4f8f");
    for (const dx of [-1.2, 1.2]) props.push({ kind: "candle", pos: [-13.2 + dx, F + 0.85, z], scale: 1.1 });
    kit.in("openBook", -13.4, F + 0.85, z + 0.35, Math.PI + 0.3, { color: "#2f6fa8" });
    kit.in("openBook", -11.9, F + 0.85, z - 0.4, -0.2, { color: "#a8483b" });
  }
  // (One of the open books is a journal somebody shouldn't have left here.)
  stations.push({ id: "journal", kind: "tablet", pos: [-11.9, F, -69.3], label: "Vale's journal", tablet: "journal" });
  props.push({ kind: "globe", pos: [-10.2, F, -58.8] });
  props.push({ kind: "chandelier", pos: [-17.4, CEIL, -64.5], size: [1.6, 1.9], light: false, inside: true });
  for (let z = -58; z > zBack; z -= 4.2) beam(LIB.x0, LIB.x1, z - 0.14, z + 0.14, CEIL);
  lights.push({ pos: [-18.6, F + 4.6, -64.5], color: "#ffd7a0", intensity: 30, distance: 18 }, { pos: [-18.4, F + 4.6, -72], color: "#ffd7a0", intensity: 26, distance: 15 });

  // ---- The Hall of Champions (middle) ----
  const HC = { z0: zBack, z1: ROOMS };
  for (const s of [-1, 1]) kit.wall(s * 7.8, s > 0 ? HC.z0 : HC.z1, s * 7.8, s > 0 ? HC.z1 : HC.z0, F, CEIL, "#47508a", 1);
  kit.wall(-7.8, HC.z0, 7.8, HC.z0, F, CEIL, "#47508a", 1);
  kit.wall(7.8, HC.z1, -7.8, HC.z1, F, CEIL, "#47508a", 1, [[5.4, 10.2, 3.6]]);
  box(-1.3, 1.3, F, F + 0.03, HC.z0 + 2, HC.z1, CARPET);
  // The leaderboards: the most XP on the back wall, the trial records on the
  // side walls (drawn from /api/halloffame by the client).
  props.push({ kind: "board", pos: [0, F + 3.6, HC.z0 + 0.08], yaw: 0, size: [6, 4.2], name: "xp" });
  props.push({ kind: "board", pos: [-7.75, F + 3.4, -65.5], yaw: Math.PI / 2, size: [7, 4.4], name: "trials:1-5" });
  props.push({ kind: "board", pos: [7.75, F + 3.4, -65.5], yaw: -Math.PI / 2, size: [7, 4.4], name: "trials:6-9" });
  // A podium for the top three.
  const POD = HC.z0 + 5.4;
  for (const [x, h, color] of [[0, 0.9, GOLD], [-1.7, 0.6, SILVER], [1.7, 0.4, BRONZE]] as const) {
    kit.in("podium", x, F, POD, 0, { stretch: [1, h, 1], color });
    kit.solid([x, F + h / 2, POD], [1.5, h, 1.5]);
  }
  // Trophies on pedestals down both sides.
  for (const s of [-1, 1]) {
    for (const z of [-59, -63, -70]) {
      const x = s * 5.6;
      kit.in("trophy", x, F, z, (s * Math.PI) / 2 + Math.PI / 2, { color: z === -63 ? SILVER : GOLD });
      kit.solid([x, F + 0.9, z], [0.8, 1.8, 0.8]);
    }
  }
  for (const x of [-4, 4]) props.push({ kind: "banner", pos: [x, CEIL - 0.6, HC.z0 + 0.25], yaw: 0, size: [1.6, 4.4], color: "#7a5a12" });
  props.push({ kind: "chandelier", pos: [0, CEIL, -65], size: [1.6, 1.9], light: false, inside: true });
  for (let z = -58; z > zBack; z -= 4.2) beam(-7.8, 7.8, z - 0.14, z + 0.14, CEIL);
  stations.push({ id: "champions", kind: "leaderboard", pos: [0, F, HC.z0 + 2.4], label: "Hall of Champions" });
  lights.push({ pos: [0, F + 4.8, -65], color: "#ffe2a8", intensity: 30, distance: 16 });

  // ---- The Champions' Chamber (east): the Goblet of Fire ----
  // (The Headmaster's office was here, until he got a tower: academyHead.ts.)
  const CC = { x0: 8.2, x1: inner, z0: zBack, z1: ROOMS };
  const CUP = { x: 19, z: -65.6 };
  kit.planks(CC.x0, CC.x1, CC.z0, CC.z1, F, "#6b4a30");
  {
    const paint = "#5a7d9a";
    kit.wall(CC.x0, CC.z1, CC.x0, CC.z0, F, CEIL, paint);
    kit.wall(CC.x0, CC.z0, CC.x1, CC.z0, F, CEIL, paint);
    kit.wall(CC.x1, CC.z0, CC.x1, CC.z1, F, CEIL, paint, 1.2, [[-64.5 - 2 - CC.z0, -64.5 + 2 - CC.z0]]);
    kit.wall(CC.x1, CC.z1, CC.x0, CC.z1, F, CEIL, paint, 1.2, [[inner - 19 - 1.84, inner - 19 + 1.84, 3.6]]);
  }
  for (let z = -58; z > zBack; z -= 4.2) beam(CC.x0, CC.x1, z - 0.14, z + 0.14, CEIL);
  // The goblet on its plinth, burning blue, and the Age Line round it.
  kit.in("goblet", CUP.x, F, CUP.z);
  kit.solid([CUP.x, F + 0.12, CUP.z], [2.2, 0.24, 2.2]);
  kit.solid([CUP.x, F + 1.2, CUP.z], [0.9, 2.4, 0.9]);
  kit.in("ageLine", CUP.x, F + 0.012, CUP.z);
  props.push({ kind: "fire", name: "bare", pos: [CUP.x, F + 2.12, CUP.z], color: "#3f9dff", light: true });
  stations.push({ id: "goblet", kind: "tablet", pos: [CUP.x, F, CUP.z + 1.9], label: "The Goblet of Fire", tablet: "goblet" });
  // Where you write your name down, on the way in.
  kit.table(24.2, F, -59.4, 1.8, 1.1, 0.85);
  kit.in("deskSet", 24.2, F + 0.86, -59.4, 0, { scale: 0.85 });
  props.push({ kind: "candle", pos: [23.5, F + 0.85, -59.6], scale: 1.1 });
  // The judges' table, under the colors of the three schools: Beauxbatons, this one, Durmstrang.
  const JZ = CC.z0 + 2.6;
  for (const s of [-1, 1]) kit.table(CUP.x + s * 1.6, F, JZ, 3.2, 1.1);
  for (const [i, color] of ["#8fc4e8", "#c8963c", "#4a2a9e", "#2a4a3a", "#7a1f2a"].entries()) kit.chair(CUP.x + (i - 2) * 1.25, F, JZ - 1.1, 0, color, true);
  for (const x of [-2.6, 0, 2.6]) props.push({ kind: "candle", pos: [CUP.x + x, F + 0.85, JZ], scale: 1.1 });
  kit.in("deskSet", CUP.x + 1.2, F + 0.86, JZ, Math.PI, { scale: 0.8 });
  for (const [x, color, name] of [[-3.5, "#5f9fd0", "wands"], [0, "#4a2a9e", undefined], [3.5, "#7a1a22", "ship"]] as const) {
    props.push({ kind: "banner", pos: [CUP.x + x, CEIL - 0.7, CC.z0 + 0.15], yaw: 0, size: [1.7, 4], color, name });
  }
  for (const s of [-1, 1]) kit.glass(CUP.x + s * 1.75, F + 1.9, CC.z0, 0, 1.4);
  // The last four champions.
  for (const [x, name, color] of [[10.3, "Cedric Diggory", "#c8a02a"], [12.9, "Fleur Delacour", "#6fa8d8"], [25.1, "Viktor Krum", "#7a1a22"], [27.7, "Harry Potter", "#a82a2a"]] as const) {
    painting(x, F + 3, CC.z0 + 0.08, 0, 1.8, 2.3, `portrait|${name}`, color);
  }
  // The four dragons of the First Task, and a golden egg one of them sat on.
  for (const [z, name, color] of [[-59, "The Swedish Short-Snout", "#7fa8d8"], [-63.6, "The Common Welsh Green", "#5fae5a"], [-68.2, "The Chinese Fireball", "#d8402a"], [-72.8, "The Hungarian Horntail", "#2e2622"]] as const) {
    painting(CC.x0 + 0.08, F + 3.1, z, Math.PI / 2, 3, 2, `dragon|${name}`, color);
  }
  for (const z of [-61.3, -70.5]) {
    kit.in("bench", CC.x0 + 0.8, F, z, Math.PI / 2);
    kit.solid([CC.x0 + 0.8, F + 0.24, z], [0.6, 0.48, 2]);
  }
  kit.in("goldenEgg", 12.4, F, -65.9, Math.PI / 2);
  kit.solid([12.4, F + 0.75, -65.9], [0.8, 1.5, 0.8]);
  stations.push({ id: "egg", kind: "tablet", pos: [13.7, F, -65.9], label: "The golden egg", tablet: "egg" });
  // Where the champions wait: four armchairs round the fire.
  kit.fireplace(inner, F, -64.5, -Math.PI / 2);
  painting(inner - 0.9, F + 3.62, -64.5, -Math.PI / 2, 2.2, 1.6, "castle|The First Tournament");
  for (const [x, z, color] of [[2.6, -61.9, "#c8a02a"], [4.6, -63.3, "#5f9fd0"], [4.6, -65.7, "#7a1a22"], [2.6, -67.1, "#a82a2a"]] as const) {
    const [ax, az] = [inner - x, z];
    kit.armchair(ax, F, az, Math.atan2(inner - 0.4 - ax, -64.5 - az), color);
  }
  for (const x of [16.2, 21.8]) armor(x, CC.z1 - 0.7, Math.PI, x < 19 ? "#5f9fd0" : "#7a1a22");
  kit.glass(inner, F + 1.5, -57.4, -Math.PI / 2, 2.1);
  // (A carpet from the door to the Age Line, and rugs by the egg and the fire.)
  box(CUP.x - 1.1, CUP.x + 1.1, F + 0.008, F + 0.03, CUP.z + 3.1, CC.z1, "#2a3f7a");
  for (const s of [-1, 1]) box(CUP.x + s * 0.98 - 0.04, CUP.x + s * 0.98 + 0.04, F + 0.03, F + 0.036, CUP.z + 3.1, CC.z1, GOLD);
  kit.rug(12, F, -65.9, 4.6, 6.6, "#2a3f7a");
  kit.rug(inner - 3.8, F, -64.5, 4, 6.6, "#6a2a3a");
  props.push({ kind: "chandelier", pos: [CUP.x, CEIL, -70], size: [1.5, 1.5], light: false, inside: true });
  for (const z of [-61.3, -70.5]) sconce(CC.x0 + 0.35, F + 2.6, z, Math.PI / 2);
  for (const x of [11.6, 26.4]) sconce(x, F + 2.6, CC.z0 + 0.35, 0);
  lights.push({ pos: [20.4, F + 4.4, -67], color: "#ffd7a8", intensity: 40, distance: 22 }, { pos: [11.6, F + 3.6, -66], color: "#ffd7a8", intensity: 20, distance: 13 });

  return { stations, labels, lights };
}
