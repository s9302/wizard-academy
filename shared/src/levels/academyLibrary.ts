// The library's great hall, on the back of the main building: through three
// arches in what used to be the old library's back wall (academyUpper.ts) you
// come into a hall that's open right up to its roof, with a gallery of books
// round three sides of it. Under it, down the turret stair, the Restricted
// Section has a vault to itself.
//
//   gallery        G   books round the walls, and a view of the hall
//   the hall       L1  level with the old library
//   the vault      0   the Restricted Section
//
// The turret (LIBRARY_STAIR) stands against its east side and stops at all
// three. The broom pitch starts a few meters behind it (academyWards.ts).

import { L1, LIBRARY, LIBRARY_STAIR, MAIN } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop, Station } from "./types.ts";

const WALL = "#857f99";
const STONE = "#8d8aa6";
const FLAGS = "#57536f";
const PLANKS = "#6b4a30";
const BLUE = "#1f4f8f";
const PLUM = "#4a2a9e";
const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];

const G = LIBRARY.gallery;
// Its inside.
const X0 = LIBRARY.x0 + LIBRARY.wall;
const X1 = LIBRARY.x1 - LIBRARY.wall;
const Z0 = LIBRARY.z0 + LIBRARY.wall;
const Z1 = MAIN.back;
const MID = (LIBRARY.x0 + LIBRARY.x1) / 2;
// Three windows look north; the columns stand between them.
const WINDOWS = [-5.1, 0, 5.1].map((d) => MID + d);
const COLUMNS = [-7.6, -2.55, 2.55, 7.6].map((d) => MID + d);
const DEEP = 2.7; // the gallery
const EDGE = { w: X0 + DEEP, e: X1 - DEEP, n: Z0 + DEEP };

// What's cut out of the main building's back wall for it (x, y).
export const LIBRARY_ARCHES: Rect = [MID - 8.8, MID + 8.8, L1, 14];

export function libraryHall(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const { x0, x1, z0, wall, top } = LIBRARY;
  const T = LIBRARY_STAIR;
  const lights: PointLightDef[] = [];
  const labels: Label[] = [];
  const candle = (x: number, y: number, z: number, scale = 1) => props.push({ kind: "candle", pos: [x, y, z], scale });

  // ---- Walls and floors ----
  const landing = T.z + T.half - T.wall - T.wide / 2; // z of the turret's doors
  const doors = [0, L1, G].map((y): Rect => [landing - T.wide / 2 + 0.05, landing + T.wide / 2 - 0.05, y, y + 2.8]);
  m.wallX(z0, Z0, x0, x1, 0, top, WALL);
  m.wallZ(x0, X0, Z0, Z1, 0, top, WALL);
  m.wallZ(X1, x1, Z0, Z1, 0, top, WALL, doors);
  // Over the arches. (Thick, because the foot of the great roof's gable is in it.)
  m.box(X0, X1, 14, 14.6, Z1 - 0.4, Z1, WALL);
  m.box(x0, x1, 14.6, top, Z1 - 0.4, Z1 + 0.6, WALL);
  m.slab(0, 0.04, X0, x1, Z0, Z1, FLAGS);
  m.box(X0, X1, L1 - 0.4, L1, Z0, Z1, STONE);
  kit.planks(X0, X1, Z0, Z1 + 0.6, L1, PLANKS);
  // The gallery.
  for (const [a, b, c, d] of [[X0, EDGE.w, EDGE.n, Z1], [EDGE.e, X1, EDGE.n, Z1], [X0, X1, Z0, EDGE.n]]) {
    m.box(a, b, G - 0.6, G, c, d, STONE);
    kit.planks(a, b, c, d, G, PLANKS);
  }
  // (The long one runs on over the ends of the other two, so the corners are shut.)
  kit.rail(EDGE.w - 0.13, Z1, EDGE.w - 0.13, EDGE.n, G);
  kit.rail(EDGE.w - 0.3, EDGE.n - 0.13, EDGE.e + 0.3, EDGE.n - 0.13, G);
  kit.rail(EDGE.e + 0.13, EDGE.n, EDGE.e + 0.13, Z1, G);
  for (const [a, b] of [[X0, EDGE.w], [EDGE.e, X1]]) kit.rail(a, Z1 - 0.13, b, Z1 - 0.13, G);

  // ---- The arches from the old library ----
  {
    const [a, b] = LIBRARY_ARCHES;
    const line = [0, 1, 2, 3].map((i): [number, number] => [a + ((b - a) * i) / 3, Z1 + 0.3]);
    for (const [x, z] of line) kit.pier("pierUp", x, L1, z, 4.2);
    kit.arches(line, L1 + 4.2, BLUE);
  }

  // ---- Columns: under the gallery, and the vault's under those ----
  const south = Z1 - 2.6;
  for (const x of COLUMNS) {
    kit.pier("pierUp", x, L1, EDGE.n + 0.1, 4.2);
    for (const z of [EDGE.n + 0.1, south]) kit.pier("pierLow", x, 0, z, 5);
  }
  for (const x of [COLUMNS[0], COLUMNS[3]]) kit.pier("pierUp", x, L1, south, 4.2);
  for (const z of [EDGE.n + 0.1, south]) kit.arches(COLUMNS.map((x): [number, number] => [x, z]), 5, PLUM);

  // ---- The roof ----
  const [rz, half] = [(z0 + Z1) / 2 + 0.3, (x1 - x0) / 2];
  kit.put("libraryRoof", MID, 0, rz);
  kit.put("libraryGable", MID, 0, z0, N);
  kit.put("libraryGable", MID, 0, Z1 + 0.3, S);
  // (The great hall's frames, a little smaller.)
  const k = (LIBRARY.ridge - top) / 16.1;
  for (const dz of [-4.2, -1.4, 1.4, 4.2]) kit.put("truss", MID, top - 14.5 * k, rz + dz, 0, { stretch: [half / 11.6, k, 1] });
  const slope = Math.atan2(LIBRARY.ridge - top, half);
  for (const s of [-1, 1]) kit.boxes.push({ pos: [MID + (s * half) / 2 + s * 0.1, (top + LIBRARY.ridge) / 2 + 0.05, rz], size: [Math.hypot(LIBRARY.ridge - top, half), 0.3, Z1 - z0], color: "#000000", invisible: true, rot: [0, 0, -s * slope] });
  for (const z of [z0 + 0.35, Z1 - 0.05]) {
    for (let i = 0; i < 6; i++) kit.solid([MID, top + ((LIBRARY.ridge - top) * (i + 0.5)) / 6, z], [2 * half * (1 - (i + 0.5) / 6), (LIBRARY.ridge - top) / 6, 0.7]);
  }

  // ---- The turret with the stairs ----
  {
    const [a, b, c, d] = [x1, T.x + T.half, T.z - T.half, T.z + T.half];
    m.slab(0, 0.04, a, b, c, d, STONE);
    m.wallX(c, c + T.wall, a, b, 0, T.top, WALL);
    m.wallX(d - T.wall, d, a, b, 0, T.top, WALL);
    m.wallZ(b - T.wall, b, c + T.wall, d - T.wall, 0, T.top, WALL);
    m.box(a - T.wall, a, top - 0.4, T.top, c, d, WALL); // over the library's own wall
    m.box(a - T.wall, b, T.top - 0.4, T.top, c, d, WALL);
    const inner = T.half - T.wall;
    m.spiral(T.x, T.z, inner, T.wide, 0.04, L1, 0, 4, 6, STONE, null);
    m.spiral(T.x, T.z, inner, T.wide, L1, G, 0, 4, 5, STONE, null);
    const core = inner - T.wide;
    m.box(T.x - core, T.x + core, 0.04, T.top - 0.4, T.z - core, T.z + core, WALL);
    kit.rail(a, landing - T.wide / 2 - 0.13, a + T.wide, landing - T.wide / 2 - 0.13, G); // (it goes no further up)
    doors.forEach(([, , y], i) => kit.put("doorway3", x1 - wall / 2, y, landing, E, { stretch: [1.3 / 3, 2.8 / 3.4, 1.2], color: i ? BLUE : PLUM }));
    for (const y of [3.2, 9.6, G + 2.6]) lights.push({ pos: [T.x - 2.1, y, T.z + 2.1], color: "#ffb36a", intensity: 9, distance: 9 });
    kit.put("stairTop", T.x, T.top, T.z);
    for (const [y, h, w] of [[0.8, 1.8, 6.4], [3.2, 3, 4], [6.4, 3.6, 1.8]]) kit.solid([T.x, T.top + y, T.z], [w, h, w]);
    for (const y of [2.6, 8.8, 14.4]) {
      kit.put("window2", T.x, y, c, N, { stretch: [0.9, 0.85, 1] });
      kit.put("window2", b, y, T.z, E, { stretch: [0.9, 0.85, 1] });
    }
    for (const y of [L1 - 0.3, G - 0.3]) {
      kit.row("string", 4, a, d, b, d, y);
      kit.row("string", 4, b, d, b, c, y);
      kit.row("string", 4, b, c, a, c, y);
    }
    kit.row("plinth", 4, a, d, b, d, 0);
    kit.row("plinth", 4, b, d, b, c, 0);
    kit.row("plinth", 4, b, c, a, c, 0);
  }

  // ---- Its outside ----
  // (The Owlery's tower covers the west side's first two meters.)
  for (const [y, tall] of [[2.3, 1], [8.5, 1], [G + 1, 0.7]]) {
    const look = { stretch: [tall, tall, 1] as [number, number, number] };
    for (const x of WINDOWS) kit.put("window3", x, y, z0, N, look);
    kit.put("window3", x0, y, -83, W, look);
    kit.put("window3", x1, y, -78.3, E, look);
  }
  for (const x of COLUMNS) {
    kit.put("buttress", x, 0, z0, N, { stretch: [1, 1.15, 0.6] });
    kit.solid([x, 8, z0 - 0.48], [1.24, 16, 0.96]);
  }
  for (const y of [L1 - 0.3, G - 0.3]) {
    kit.row("string", 4, x1, z0, x0, z0, y);
    kit.row("string", 4, x0, z0, x0, -78, y);
    kit.row("string", 4, x1, Z1, x1, T.z + T.half, y);
  }
  kit.row("plinth", 4, x1, z0, x0, z0, 0);
  kit.row("plinth", 4, x0, z0, x0, -78, 0);
  kit.row("plinth", 4, x1, Z1, x1, T.z + T.half, 0);

  // ---- Books, round the walls of the hall and of the gallery ----
  for (const [y, h] of [[L1, 4.2], [G, 4]]) {
    const row = (x: number, z: number, len: number, yaw: number) => kit.books(x, z, len, yaw, y, h, 0.6, { inside: true });
    const span = (from: number, to: number, put: (mid: number, len: number) => void) => put((from + to) / 2, to - from);
    const [a, b, c] = WINDOWS;
    for (const [from, to] of [[X0 + 0.6, a - 1.35], [a + 1.35, b - 1.35], [b + 1.35, c - 1.35], [c + 1.35, X1 - 0.6]]) span(from, to, (x, len) => row(x, Z0 + 0.3, len, S));
    for (const [from, to] of [[Z0, -84.35], [-81.65, Z1 - 0.3]]) span(from, to, (z, len) => row(X0 + 0.3, z, len, E));
    for (const [from, to] of [[Z0, landing - 1.05], [landing + 1.05, Z1 - 0.3]]) span(from, to, (z, len) => row(X1 - 0.3, z, len, W));
    for (const x of WINDOWS) kit.glass(x, y + 1.3, Z0, S, 2.1);
    kit.glass(X0, y + 1.3, -83, E, 2.1);
  }
  // Ladders on wheels lean on some of them.
  for (const [x, y, z, yaw] of [[X0 + 0.6, L1, -79.4, E], [MID + 2.3, L1, Z0 + 0.6, S], [X1 - 0.6, L1, -78.2, W], [MID - 2.9, G, Z0 + 0.6, S]] as const) {
    kit.in("bookLadder", x, y, z, yaw);
    const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
    kit.solid([x + dx * 0.5, y + 1, z + dz * 0.5], [dx ? 1 : 0.56, 2, dz ? 1 : 0.56]);
  }

  // ---- The hall ----
  // Two long tables with green lamps, and between them the sphere of the
  // heavens.
  const TZ = -80.2;
  for (const s of [-1, 1]) {
    const cx = MID + s * 4.3;
    kit.rug(cx, L1, TZ, 6.4, 4.6, BLUE);
    for (const d of [-1.05, 1.05]) kit.table(cx + d, L1, TZ, 2.1, 1.5);
    for (const side of [-1, 1]) for (const d of [-1.3, 0, 1.3]) kit.chair(cx + d, L1, TZ + side * 1.15, side > 0 ? N : S, BLUE);
    for (const d of [-1.05, 1.05]) kit.in("readingLamp", cx + d, L1 + 0.85, TZ);
    kit.in("openBook", cx - 0.2, L1 + 0.85, TZ + 0.36, N + 0.2, { color: "#7a3b9e" });
    kit.in("openBook", cx + 1.4, L1 + 0.85, TZ - 0.4, 0.15, { color: "#3b8c5a" });
    kit.in("bookPile", cx - 1.75, L1 + 0.85, TZ - 0.3, s, { scale: 0.7 });
  }
  kit.in("armillary", MID, L1, TZ, 0.4, { scale: 0.85 });
  kit.solid([MID, L1 + 0.45, TZ], [1.5, 0.9, 1.5]);
  kit.solid([MID, L1 + 1.8, TZ], [1.7, 1.8, 1.7]);
  props.push({ kind: "floatingCandles", pos: [MID, G + 1.6, (EDGE.n + Z1) / 2], size: [12.5, 6], scale: 3.4 });
  // Chairs by the windows, under the gallery.
  for (const [x, z, yaw] of [[WINDOWS[0] - 0.9, Z0 + 1.2, 0.5], [WINDOWS[0] + 0.9, Z0 + 1.2, -0.5], [WINDOWS[2] - 0.9, Z0 + 1.2, 0.5], [WINDOWS[2] + 0.9, Z0 + 1.2, -0.5]] as const) kit.armchair(x, L1, z, yaw, "#3a5a2a");
  kit.in("bookPile", WINDOWS[1] + 0.5, L1, Z0 + 0.6, 0.7);
  kit.in("bookPile", WINDOWS[1] - 0.3, L1, Z0 + 0.5, 2.1, { scale: 0.8 });
  // ...and up on the gallery, one in each.
  for (const x of [WINDOWS[0], WINDOWS[2]]) kit.armchair(x, G, Z0 + 0.65, 0, "#7a1f3a");
  kit.in("bookPile", WINDOWS[1], G, Z0 + 0.5, 0.4);
  for (const x of COLUMNS) props.push({ kind: "sconce", pos: [x, L1 + 2.7, EDGE.n + 0.66], yaw: S, light: false });
  for (const [x, z] of [[X0 + 1.2, Z1 - 0.9], [X1 - 1.2, Z1 - 0.9]]) kit.potted(x, L1, z, 0.75);
  lights.push(
    { pos: [MID, G + 1.4, -79.6], color: "#ffd7a0", intensity: 60, distance: 26 },
    { pos: [MID - 6.5, L1 + 3.6, -85.6], color: "#ffcf94", intensity: 16, distance: 13 },
    { pos: [MID + 6.5, L1 + 3.6, -85.6], color: "#ffcf94", intensity: 16, distance: 13 },
  );

  // ---- The vault: the Restricted Section ----
  // An iron fence with a gap in it, and behind that shelves where some of the
  // books shine.
  const fence = X1 - 3.5;
  for (const [a, b] of [[Z0, landing - 1], [landing + 1, Z1]]) {
    kit.row("grille", 2, fence, b, fence, a, 0.04, [1, 1], { inside: true });
    kit.solid([fence, 2.04, (a + b) / 2], [0.12, 4, b - a]);
  }
  for (const x of WINDOWS) {
    for (const s of [-1, 1]) kit.row("bookcase3", 2, x + s * 0.24, -82 + s * 2.5, x + s * 0.24, -82 - s * 2.5, 0.04, [0.9, 0.86], { inside: true });
    kit.solid([x, 2, -82], [0.98, 4, 5]);
  }
  kit.row("bookcase3", 2, X0 + 0.3, Z1 - 0.3, X0 + 0.3, Z0 + 0.3, 0.04, [1.1, 1.03], { inside: true });
  kit.solid([X0 + 0.3, 2.4, (Z0 + Z1) / 2], [0.6, 4.8, Z1 - Z0 - 0.6]);
  kit.in("lectern", MID, 0.04, Z1 - 1, S, { color: "#5a1f7a" }); // a book chained to it
  kit.solid([MID, 0.6, Z1 - 1], [0.8, 1.2, 0.8]);
  for (const [x, z, r] of [[MID - 5, Z1 - 0.6, 0.3], [MID + 1.2, Z0 + 0.6, 1.9], [COLUMNS[0] + 0.8, Z0 + 1.4, 4]]) kit.in("bookPile", x, 0.04, z, r);
  for (const x of [MID - 2.55, MID + 2.55]) {
    kit.in("candelabra", x, 0.04, Z1 - 0.6);
    for (const [dx, y] of [[0, 1.72], [-0.2, 1.62], [0.2, 1.62]]) candle(x + dx, 0.04 + y - 0.1, Z1 - 0.6, 0.7);
  }
  props.push({ kind: "armor", pos: [X1 - 0.7, 0.04, landing + 1.7], yaw: W, color: "#4a2a9e" });
  kit.solid([X1 - 0.7, 1.2, landing + 1.7], [0.7, 2.4, 0.7]);
  lights.push(
    { pos: [MID, 4.2, -78], color: "#a878ff", intensity: 32, distance: 14 },
    { pos: [MID - 5, 4.2, -84.4], color: "#9a5aff", intensity: 24, distance: 12 },
    { pos: [X1 - 1.8, 3.6, landing], color: "#ffb36a", intensity: 12, distance: 9 },
  );
  labels.push(
    { pos: [X1 - 1.6, L1 + 3.7, landing], title: "The Library Turret", subtitle: "Up: the Gallery · Down: the Restricted Section", color: "#8fb8ff", near: 10, width: 1.8 },
    { pos: [fence, 4.5, landing], title: "Restricted Section", subtitle: "Absolutely no students", color: "#c58fff", near: 12, width: 3.4 },
  );
  const stations: Station[] = [{ id: "library", kind: "tablet", pos: [MID, 0.04, Z1 - 2.1], label: "A chained book", tablet: "library" }];
  return { stations, labels, lights };
}
