// Gryffindor Tower: a keep on the castle's south-west corner, with the common
// room's balcony high on its front, over the plaza.
//
// You go in through a gate full of fangs at its foot, and come out on a ledge
// high up inside: under the common room the tower is one deep pit, with a fire
// at the bottom. How you get across, and up: courage.ts. The fire comes up
// through the hearth in the middle of the common room, and so do you.
//
// Over the common room there's a fan vault, and an eye in it into the lantern:
// eight tall windows under the spire, 100 m up at its tip.
//
// Places inside are given from the tower's middle: u to the east, w to the
// south.

import { HOUSES, type HouseId } from "../houses.ts";
import type { Vec3 } from "../protocol.ts";
import { dormWing, WING, type WingPlace } from "./academyDorms.ts";
import type { Courage } from "./courage.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop, Station, Teleporter, Zone } from "./types.ts";

export const LION = {
  x: -35,
  z: -31,
  half: 7.5, // outside, from the middle
  wall: 0.9,
  foot: { x: 5.5, z: 6, high: 16 }, // the narrower part it stands on
  pit: 19.4, // the bottom of the pit
  ledge: 31, // where the test starts
  far: 31.5, // where it ends: the plank
  floor: 40, // the common room
  gallery: 45, // the way to the beds
  top: 60, // where the ceiling is, and the battlements
  drum: { out: 4.3, in: 3, top: 69 }, // the lantern over the middle of it, and its spire:
  spire: 25,
};

const WALL = "#857f99";
const STONE = "#8d8aa6";
const STONE_LIGHT = "#a5a2bb";
const SOOT = "#51454b";
const OAK = "#4e3322";
const PATH = "#9c9384";
const RED = HOUSES.liondor.color;
const PAINT = "#a8503f";
const GOLD = "#c9973a";

const WINDOW = { sill: 46, high: 9.6 }; // the two great ones to the north

// The two dormitories, hung on its sides at the gallery's height. (The stair
// takes up half of the west side, so that one's door is off its middle.)
export const LION_DORMS: WingPlace[] = [
  { dorm: "boys", model: "lionDorm", x: LION.x - LION.half, y: LION.gallery, z: LION.z - 0.6, yaw: -Math.PI / 2, door: -2, back: 0, roof: 9.5 },
  { dorm: "girls", model: "lionDorm", x: LION.x + LION.half, y: LION.gallery, z: LION.z, yaw: Math.PI / 2, door: 0, back: 0, roof: 9.5 },
];
const DOORS = { w: LION_DORMS[0].z - LION.z - 2, e: 0 }; // (w)

// The bridge of fire, along the east wall; where the plank starts and which
// way it points.
const BRIDGE = { u: 4.9, wide: 1.6, w0: -3, w1: 3 };
const GATES = [1.9, 0, -1.9]; // walls of flame across it
const PLANK = { u: 3.2, w: -3.2, yaw: -Math.PI / 4, long: 3.4, wide: 1 };
const HOLE = 1.55; // the hearth: how far from its middle to its sides

export function lionTower(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; teleporters: Teleporter[]; courage: Courage } {
  const kit = new Furnisher(boxes, props);
  const m = new Mason(boxes);
  const labels: Label[] = [];
  const L = LION;
  const { floor: F, gallery: G, top: T, ledge: A, far: B } = L;
  const X = (u: number) => L.x + u;
  const Z = (w: number) => L.z + w;
  const I = L.half - L.wall; // its rooms reach this far from the middle
  const front = Z(L.half);
  const look = { color: RED };
  const hidden = { invisible: true };
  const box = (u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, color: string, extra: Partial<Box> = {}) => m.box(X(u0), X(u1), y0, y1, Z(w0), Z(w1), color, extra);
  const zone = (u0: number, u1: number, y0: number, y1: number, w0: number, w1: number): Zone => ({ min: [X(u0), y0, Z(w0)], max: [X(u1), y1, Z(w1)] });

  // ---- Outside ----
  kit.put("lionKeep", L.x, 0, L.z);
  kit.put("lionTop", L.x, 0, L.z);
  kit.put("lionLantern", L.x, 0, L.z);
  kit.put("lionBalcony", L.x, F, front);
  kit.put("lionGate", L.x, 0, Z(L.foot.z));
  for (const u of [-4.4, 4.4]) props.push({ kind: "banner", pos: [X(u), 50.6, front + 0.34], yaw: 0, size: [2.1, 12], color: RED, name: "lion" });
  for (const u of [-5, 5]) props.push({ kind: "banner", pos: [X(u), 32, front + 0.3], yaw: 0, size: [1.9, 7], color: RED, name: "lion" });
  for (const w of [-4.4, 4.4]) props.push({ kind: "banner", pos: [X(-L.half) - 0.3, 24, Z(w)], yaw: -Math.PI / 2, size: [1.5, 5], color: RED, name: "lion" });

  // Its foot: solid, but for the lion's throat and, beside it, a niche with a
  // shorter way for those it knows.
  const throat: Rect = [X(-1.6), X(1.6), Z(0.6), Z(L.foot.z)];
  const niche: Rect = [X(-3.9), X(-1.6), Z(1.9), Z(4.1)];
  const foot = [X(-L.foot.x), X(L.foot.x), Z(-L.foot.z), Z(L.foot.z)] as const;
  m.slab(0, 2.8, ...foot, WALL, [throat, niche]);
  m.slab(2.8, 3.9, ...foot, WALL, [throat]);
  m.slab(3.9, L.foot.high, ...foot, WALL);
  m.slab(0, 0.04, throat[0], throat[1], throat[2], throat[3], SOOT);
  m.slab(0, 0.04, niche[0], niche[1], niche[2], niche[3], SOOT);
  // A path to it from the court, a pair of lions beside it.
  m.box(X(-1.3), X(1.3), 0, 0.06, Z(L.foot.z), -17.3, PATH);
  for (const s of [-1, 1]) {
    kit.put("lionStatue", X(s * 2.6), 0, -20.6, 0, { scale: 1.35 });
    kit.solid([X(s * 2.6), 2.1, -20.6], [2.3, 4.2, 3]);
    box(s * 3.1 - 0.6, s * 3.1 + 0.6, 0, 9, L.foot.z, L.foot.z + 1.3, WALL, hidden); // the gate's piers
    props.push({ kind: "sconce", pos: [X(s * 3.1), 2.9, Z(L.foot.z) + 1.16], yaw: 0, light: s > 0 });
  }
  labels.push({ pos: [L.x, 7.0, Z(L.foot.z) + 2.4], title: "Gryffindor Tower", subtitle: "Walk in. It hardly ever bites.", color: RED });
  labels.push({ pos: [X(-0.8), 3.35, Z(3)], yaw: Math.PI / 2, title: "For friends of the lion", subtitle: "Straight up, once you've made the leap", color: GOLD, near: 5, width: 1.3 });

  // ---- The keep ----
  m.slab(L.foot.high, L.pit, X(-L.half), X(L.half), Z(-L.half), Z(L.half), WALL);
  // Windows you can look out of: [middle, sill, top], for each of its walls.
  const pane = 1.81; // half as wide as one
  const views: [side: "n" | "e" | "w", at: number, y: number, high: number][] = [
    ["e", 0, F + 0.9, 3],
    ["n", -3.3, WINDOW.sill, WINDOW.high],
    ["n", 3.3, WINDOW.sill, WINDOW.high],
  ];
  const holes = (side: string, middle: number): Rect[] => views.filter((v) => v[0] === side).map(([, at, y, high]) => [middle + at - pane, middle + at + pane, y, y + high]);
  const doorway = (w: number): Rect => [Z(w - WING.door / 2), Z(w + WING.door / 2), G, G + WING.doorHigh];
  m.wallX(Z(I), front, X(-L.half), X(L.half), L.pit, T, WALL, [[X(-1.9), X(1.9), F, F + 3.4]]);
  m.wallX(Z(-L.half), Z(-I), X(-L.half), X(L.half), L.pit, T, WALL, holes("n", L.x));
  m.wallZ(X(-L.half), X(-I), Z(-I), Z(I), L.pit, T, WALL, [doorway(DOORS.w)]);
  m.wallZ(X(I), X(L.half), Z(-I), Z(I), L.pit, T, WALL, [...holes("e", L.z), doorway(DOORS.e)]);
  for (const [side, at, y, high] of views) {
    const mid = I + L.wall / 2;
    const [u, w, yaw] = side === "n" ? [at, -mid, Math.PI] : side === "e" ? [mid, at, Math.PI / 2] : [-mid, at, -Math.PI / 2];
    if (side === "n") kit.put("lionWindow", X(u), y, Z(w), yaw, look);
    else kit.put("ravenWindow", X(u), y, Z(w), yaw, { ...look, stretch: [1, high / 3, 1] });
    boxes.push({ pos: [X(u), y + high / 2, Z(w)], size: side === "n" ? [2 * pane, high, 0.2] : [0.2, high, 2 * pane], color: WALL, clear: true });
  }
  // The top, with the eye in the middle of it; the lantern over that.
  const D = L.drum;
  m.slab(T - 0.4, T + 0.5, X(-L.half), X(L.half), Z(-L.half), Z(L.half), WALL, [[X(-D.in), X(D.in), Z(-D.in), Z(D.in)]]);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const mid = (D.out + D.in) / 2;
    boxes.push({ pos: [X(Math.sin(a) * mid), (T + 0.5 + D.top) / 2, Z(Math.cos(a) * mid)], size: [2 * D.out * Math.tan(Math.PI / 8), D.top - T - 0.5, D.out - D.in], color: WALL, rot: [0, a, 0] });
  }
  // Its roof, the gables and the turrets, for whoever flies into them. (You can
  // land behind the battlements.)
  for (const [k, y0, y1] of [[1.08, 0, 0.08], [0.82, 0.08, 0.28], [0.6, 0.28, 0.52], [0.36, 0.52, 0.77], [0.14, 0.77, 1.1]]) {
    for (const a of [0, Math.PI / 4]) boxes.push({ pos: [L.x, D.top + ((y0 + y1) / 2) * L.spire, L.z], size: [2 * D.out * k * 0.95, (y1 - y0) * L.spire, 2 * D.out * k * 0.95], color: WALL, rot: [0, a, 0], ...hidden });
  }
  for (const s of [-1, 1]) {
    for (const [a, b] of [[L.half - 0.4, L.half + 0.4]]) {
      box(-L.half, L.half, T + 0.5, T + 1.7, s > 0 ? a : -b, s > 0 ? b : -a, WALL, hidden);
      box(s > 0 ? a : -b, s > 0 ? b : -a, T + 0.5, T + 1.7, -L.half, L.half, WALL, hidden);
      for (const [half, y] of [[2.4, 3.4], [1.2, 5.6]]) {
        box(-half, half, T + 0.5, T + y, s > 0 ? a : -b, s > 0 ? b : -a, WALL, hidden);
        box(s > 0 ? a : -b, s > 0 ? b : -a, T + 0.5, T + y, -half, half, WALL, hidden);
      }
    }
  }
  for (const u of [-7.35, 7.35]) {
    for (const w of [-7.35, 7.35]) {
      for (const a of [0, Math.PI / 4]) boxes.push({ pos: [X(u), 44, Z(w)], size: [2.5, 39, 2.5], color: WALL, rot: [0, a, 0], ...hidden });
      box(u - 0.8, u + 0.8, 63.5, 71, w - 0.8, w + 0.8, WALL, hidden);
    }
  }
  const h = L.half;
  box(-2.7, 2.7, F - 0.42, F, h, h + 3.4, WALL, hidden); // the balcony, its brackets and its rail
  box(-2.45, 2.45, F - 1.5, F - 0.42, h, h + 1.8, WALL, hidden);
  for (const s of [-1, 1]) box(s * 2.25, s * 2.55, F, F + 1, h, h + 3.3, WALL, hidden);
  box(-2.55, 2.55, F, F + 1, h + 3, h + 3.3, WALL, hidden);

  // ---- The pit ----
  // The fire's bed, inside a thick low wall black with soot.
  const bed = { u: 4.7, w: 5.3, wall: 24.9 };
  for (const s of [-1, 1]) {
    box(s * bed.u, s * I, L.pit, bed.wall, -I, I, SOOT);
    box(-bed.u, bed.u, L.pit, bed.wall, s * bed.w, s * I, SOOT);
  }
  box(-bed.u, bed.u, L.pit, L.pit + 0.1, -bed.w, bed.w, "#3a1c14");
  // The ledges: where you start, beyond the steps, and before the leap.
  const ledge = (u0: number, u1: number, w0: number, w1: number, y: number) => {
    box(u0, u1, y - 0.55, y, w0, w1, STONE);
    const [a, b] = [u0 < 0 ? -I : u0 + 1, u0 < 0 ? u1 - 1 : I];
    const [c, d] = w0 < 0 ? [-I, w1 - 1] : [w0 + 1, I];
    box(a, b, y - 1.3, y - 0.55, c, d, SOOT);
    box(u0 < 0 ? -I : u0 + 2, u0 < 0 ? u1 - 2 : I, y - 2.3, y - 1.3, w0 < 0 ? -I : w0 + 2, w0 < 0 ? w1 - 2 : I, SOOT);
  };
  ledge(-I, -2.4, 3, I, A);
  ledge(3.2, I, 3, I, B);
  ledge(3, I, -I, -3, B);
  box(BRIDGE.u - BRIDGE.wide / 2, BRIDGE.u + BRIDGE.wide / 2, B - 0.4, B, BRIDGE.w0, BRIDGE.w1, STONE);
  for (const w of GATES) kit.put("flameGate", X(BRIDGE.u), B, Z(w));
  // The steps you can't see, in a bow out over the pit.
  const stones: Vec3[] = [];
  {
    const n = 7;
    const [p, q, r] = [[-1.9, 4.6], [0.4, 0.1], [2.75, 4.5]];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const at = (k: number) => (1 - t) ** 2 * p[k] + 2 * t * (1 - t) * q[k] + t * t * r[k];
      stones.push([X(at(0)), A + ((B - A) * (i + 0.5)) / n, Z(at(1))]);
    }
    for (const [x, y, z] of stones) boxes.push({ pos: [x, y - 0.2, z], size: [1.16, 0.4, 1.16], color: SOOT, ...hidden });
  }
  // The plank.
  {
    const [s, c] = [Math.sin(PLANK.yaw), Math.cos(PLANK.yaw)];
    kit.put("leapPlank", X(PLANK.u), B + 0.03, Z(PLANK.w), PLANK.yaw);
    const mid = PLANK.long / 2 - 0.2;
    boxes.push({ pos: [X(PLANK.u + s * mid), B - 0.05, Z(PLANK.w + c * mid)], size: [PLANK.wide, 0.16, PLANK.long + 0.4], color: OAK, rot: [0, PLANK.yaw, 0], ...hidden });
  }
  // Who's watching.
  kit.in("lionMask", X(-2.3), 29.6, Z(-I));
  for (const [u, w, yaw] of [[-I, 4.4, Math.PI / 2], [I, 4.8, -Math.PI / 2], [I, -5, -Math.PI / 2]]) props.push({ kind: "sconce", pos: [X(u + 0.1 * Math.sign(-u)), A + 2.6, Z(w)], yaw, light: false });
  labels.push(
    { pos: [X(0.6), A + 3.4, Z(3.4)], title: "The Test of Courage", subtitle: "There is a way across. You won't see it from here.", color: GOLD, near: 9, width: 3.4 },
    { pos: [X(4.9), B + 3.7, Z(2.9)], title: "Whatever you do", subtitle: "don't stop", color: GOLD, near: 5.5, width: 2.4 },
    { pos: [X(4.7), B + 3.4, Z(-5.6)], title: "The fire was never your enemy", subtitle: "Leap", color: GOLD, near: 5, width: 2.8 },
  );

  // ---- The common room ----
  m.slab(F - 0.6, F, X(-I), X(I), Z(-I), Z(I), STONE, [[X(-HOLE), X(HOLE), Z(-HOLE), Z(HOLE)]]);
  for (const [u0, u1, w0, w1] of [[-I, I, -I, -HOLE], [-I, I, HOLE, I], [-I, -HOLE, -HOLE, HOLE], [HOLE, I, -HOLE, HOLE]]) kit.planks(X(u0), X(u1), Z(w0), Z(w1), F);
  kit.in("lionHearth", L.x, F, L.z);
  kit.in("hearthRug", L.x, F + 0.01, L.z, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    kit.solid([X(Math.sin(a) * (HOLE + 0.3)), F + 0.2, Z(Math.cos(a) * (HOLE + 0.3))], [1.6, 0.62, 0.56], a);
  }
  // Paneling, and painted plaster over it.
  const low = G - 0.4;
  kit.wall(X(-I), Z(-I), X(I), Z(-I), F, low, PAINT, 1.2);
  kit.wall(X(I), Z(-I), X(I), Z(I), F, low, PAINT, 0.9, [[I - pane, I + pane, 3.9]]);
  kit.wall(X(I), Z(I), X(-I), Z(I), F, T - 0.4, PAINT, 1.2, [[I - 1.95, I + 1.95, 3.45]]);
  kit.wall(X(-I), Z(I), X(-I), Z(-I), F, low, PAINT, 1.2);
  kit.row("wainscot", 2, X(I), Z(-pane), X(I), Z(pane), F, [0.9 / 1.3, 1], { inside: true });
  const sides: [number, number, number, number][] = [[-I, -I, I, -I], [I, -I, I, I], [-I, I, -I, -I]];
  for (const [u0, w0, u1, w1] of sides) {
    // (Windows to the north; to the sides, a door.)
    const door = u0 === u1 ? (u0 > 0 ? DOORS.e + I : I - DOORS.w) : null;
    const gaps: [number, number, number][] = door === null ? [3.3, 2 * I - 3.3].map((t) => [t - pane, t + pane, WINDOW.sill + WINDOW.high - G]) : [[door - WING.door / 2 - 0.1, door + WING.door / 2 + 0.1, WING.doorHigh + 0.1]];
    kit.wall(X(u0), Z(w0), X(u1), Z(w1), G, T - 0.4, PAINT, 1, gaps);
    for (const [a, b] of door === null ? gaps : []) {
      const at = (t: number): [number, number] => [X(u0 + ((u1 - u0) * t) / (2 * I)), Z(w0 + ((w1 - w0) * t) / (2 * I))];
      const [p, q] = [at(a), at(b)];
      kit.row("wainscot", 2, p[0], p[1], q[0], q[1], G, [1 / 1.3, 1], { inside: true });
    }
  }
  // Seats round the fire.
  kit.armchair(X(0), F, Z(-3.7), 0, RED, 3);
  kit.armchair(X(-3.7), F, Z(-2), 1.1, RED);
  kit.armchair(X(-3.6), F, Z(1.4), 1.95, "#7a3a22");
  kit.armchair(X(3.5), F, Z(2.4), -2.1, RED);
  // The founder's lion, books, the house roll.
  kit.in("lionStatue", X(0), F, Z(-5.5), 0);
  kit.solid([X(0), F + 1.5, Z(-5.5)], [1.7, 3, 2.2]);
  for (const s of [-1, 1]) {
    kit.books(X(s * 4.1), Z(-I + 0.3), 4.2, 0, F, 3.9, 0.52, { inside: true });
    kit.in("candelabra", X(s * 1.35), F, Z(-5.9), 0);
    props.push({ kind: "candle", pos: [X(s * 1.35), F + 1.62, Z(-5.9)], scale: 0.9 });
  }
  kit.in("lectern", X(4.9), F, Z(-4.7), Math.PI, look);
  kit.solid([X(4.9), F + 0.6, Z(-4.7)], [0.8, 1.2, 0.8]);
  // A table under the window, and what's been left on it.
  kit.table(X(5.75), F, Z(-0.2), 1.1, 2.6);
  kit.in("openBook", X(5.7), F + 0.85, Z(-0.7), -1.4, look);
  props.push({ kind: "candle", pos: [X(5.8), F + 0.85, Z(0.2)], scale: 1.1 });
  kit.chair(X(4.75), F, Z(-0.8), Math.PI / 2, RED);
  kit.chair(X(4.75), F, Z(0.4), Math.PI / 2, RED);
  // Armor either side of the way to the balcony; its founders' banners.
  for (const s of [-1, 1]) {
    props.push({ kind: "armor", pos: [X(s * 2.75), F, Z(I - 0.55)], yaw: Math.PI, color: RED });
    kit.solid([X(s * 2.75), F + 1, Z(I - 0.55)], [0.8, 2, 0.7]);
    props.push({ kind: "banner", pos: [X(s * 4.7), F + 12.6, Z(I - 0.08)], yaw: Math.PI, size: [2, 6.4], color: RED, name: "lion" });
  }
  props.push({ kind: "painting", pos: [X(0), F + 6.3, Z(I - 0.08)], yaw: Math.PI, size: [2.6, 3], name: `crest|${HOUSES.liondor.name}`, color: RED });
  // Over it all, stone fans open out from the corners round an eye into the
  // lantern, and from the very top of that hangs the chandelier.
  kit.put("lionVault", L.x, T, L.z, 0, { inside: true });
  props.push({ kind: "chandelier", pos: [L.x, D.top + 2.6, L.z], size: [2.4, D.top + 2.6 - (G + 5)], light: false, inside: true });
  for (const s of [-1, 1]) {
    for (const w of [-3.6, 3.6]) props.push({ kind: "banner", pos: [X(s * (I - 0.08)), T - 4.2, Z(w)], yaw: (-s * Math.PI) / 2, size: [2.1, 7], color: RED, name: "lion" });
    props.push({ kind: "painting", pos: [X(s * (I - 0.08)), G + 7, Z(0)], yaw: (-s * Math.PI) / 2, size: [3.8, 2.8], name: s > 0 ? "dragon|The Horntail, before the egg" : "landscape|Godric's Hollow, in October", inside: true });
  }
  for (const [u, w, yaw] of [[-I + 0.08, -4.2, Math.PI / 2], [I - 0.08, -3.6, -Math.PI / 2], [I - 0.08, 3.6, -Math.PI / 2]]) props.push({ kind: "sconce", pos: [X(u), F + 2.6, Z(w)], yaw, light: false });

  // ---- The gallery, and the doors to the dormitories ----
  const inner = 3; // the gallery goes round three sides of the room, as far in as this
  const stair = { u: -5.3, w0: 4.9, w1: -0.8 };
  m.slab(G - 0.4, G, X(-I), X(I), Z(-I), Z(-inner), STONE);
  m.slab(G - 0.4, G, X(inner), X(I), Z(-inner), Z(I), STONE);
  m.slab(G - 0.4, G, X(-I), X(-inner), Z(-inner), Z(stair.w1), STONE);
  kit.planks(X(-I), X(I), Z(-I), Z(-inner), G);
  kit.planks(X(inner), X(I), Z(-inner), Z(I), G);
  kit.planks(X(-I), X(-inner), Z(-inner), Z(stair.w1), G);
  // Its edge, a carved beam on posts.
  for (const [u0, u1, w0, w1] of [[-inner, inner, -inner - 0.24, -inner], [inner, inner + 0.24, -inner, I], [-inner - 0.24, -inner, -inner, stair.w1]]) box(u0, u1, G - 0.62, G - 0.4, w0, w1, OAK);
  for (const [u, w] of [[-inner - 0.12, -inner - 0.12], [inner + 0.12, -inner - 0.12], [inner + 0.12, 0.6], [-inner - 0.12, stair.w1 - 0.14]]) {
    kit.in("lionColumn", X(u), F, Z(w), 0);
    kit.solid([X(u), (F + G) / 2 - 0.3, Z(w)], [0.36, G - F - 0.6, 0.36]);
  }
  kit.rail(X(-inner - 0.13), Z(-inner - 0.13), X(inner + 0.13), Z(-inner - 0.13), G);
  kit.rail(X(inner + 0.13), Z(-inner - 0.13), X(inner + 0.13), Z(I), G);
  kit.rail(X(-inner - 0.13), Z(stair.w1), X(-inner - 0.13), Z(-inner - 0.13), G);
  kit.rail(X(stair.u), Z(stair.w1 - 0.13), X(-inner - 0.13), Z(stair.w1 - 0.13), G);
  {
    const run = stair.w0 - stair.w1;
    m.steps(X((-I + stair.u) / 2), Z(stair.w0), 0, -1, run, I + stair.u, F, G, 17, "#7a5236", 0.42);
    const slope = Math.atan2(G - F, run);
    boxes.push({ pos: [X(stair.u + 0.02), (F + G) / 2 + 0.55, Z((stair.w0 + stair.w1) / 2)], size: [0.2, 0.9, Math.hypot(run, G - F)], color: WALL, rot: [slope, 0, 0], ...hidden });
    kit.put("stairRail", X(stair.u + 0.02), F, Z(stair.w0), Math.PI / 2, { stretch: [(run - 0.3) / 10.21, (G - F) / 7.6, 0.8], inside: true });
  }
  const lights: PointLightDef[] = [];
  for (const d of LION_DORMS) {
    const r = dormWing(boxes, props, d, { house: "Gryffindor", color: RED, pale: "#7a3a22", paint: PAINT, crest: HOUSES.liondor.name, emblem: "lion" });
    labels.push(...r.labels);
    lights.push(...r.lights);
    const [u, w, yaw] = d.dorm === "boys" ? [-I + 0.02, DOORS.w, Math.PI / 2] : [I - 0.02, DOORS.e, -Math.PI / 2];
    kit.put("doorway3", X(u), G, Z(w), yaw, { stretch: [WING.door / 3, WING.doorHigh / 3.4, 0.6], color: RED, inside: true });
  }
  // Where the beds used to be: somewhere to read, over everybody's heads.
  kit.books(X(0), Z(-I + 0.3), 2.8, 0, G, 3.4, 0.5, { inside: true });
  for (const [u, w, yaw] of [[-4.6, -5.6, 0.5], [4.6, -5.6, -0.5], [5.5, 4.9, -2.2]]) kit.armchair(X(u), G, Z(w), yaw, u > 5 ? "#7a3a22" : RED);
  for (const [u, w, yaw] of [[-2.9, -6.15, 0], [2.9, -6.15, 0], [6.15, 2.6, -Math.PI / 2]]) {
    kit.in("trunk", X(u), G, Z(w), yaw, look);
    kit.solid([X(u), G + 0.25, Z(w)], yaw ? [0.65, 0.5, 1] : [1, 0.5, 0.65]);
    props.push({ kind: "candle", pos: [X(u), G + 0.51, Z(w)], scale: 1 });
  }
  kit.potted(X(I - 0.5), G, Z(-3), 0.7);
  kit.rug(X(0), G + 0.01, Z(-4.5), 4.4, 1.8, RED);

  // ---- Up and down ----
  const out: Vec3 = [L.x, 1, -18.6];
  const down = Math.PI; // (facing the plaza)
  const start: Vec3 = [X(-4.7), A, Z(4.9)];
  const east = -Math.PI / 2;
  const teleporters: Teleporter[] = [
    { pos: [L.x, 0.05, Z(1.7)], to: [start[0], A + 1, start[2]], yaw: east, color: "#ff7a2e" }, // down its throat
    { pos: [X(-3), 0.05, Z(3)], to: [X(3.9), F + 1, Z(4.6)], yaw: Math.PI / 4, color: GOLD },
    { pos: [X(-5.75), A + 0.02, Z(I - 0.85)], to: out, yaw: down, color: "#7f8aa6" }, // changed your mind?
    { pos: [X(5.5), F + 0.05, Z(5.5)], to: out, yaw: down, color: RED },
  ];
  labels.push({ pos: [X(-5.75), A + 2.3, Z(I - 0.6)], title: "The sensible way out", color: "#7f8aa6", near: 3.4, width: 1.7 });

  lights.push(
    { pos: [L.x, 22.5, L.z], color: "#ff6a1e", intensity: 70, distance: 20 },
    { pos: [X(-1.5), 27.5, Z(-1)], color: "#ff8a3a", intensity: 26, distance: 17 },
    { pos: [X(1), 35.5, Z(1)], color: "#ff9a4a", intensity: 12, distance: 14 },
    { pos: [L.x, F + 2.4, L.z], color: "#ffab5e", intensity: 34, distance: 15 },
    { pos: [L.x, G + 2.6, Z(0.6)], color: "#ffd09a", intensity: 32, distance: 16 },
    { pos: [L.x, T - 5.5, L.z], color: "#ffd9a8", intensity: 60, distance: 20 }, // up in the vault
    { pos: [L.x, F + 1.9, front + 1.4], color: "#ff7a2a", intensity: 12, distance: 9 }, // the fire in the arch
    { pos: [L.x, 1.8, Z(2.4)], color: "#ff7a2a", intensity: 12, distance: 8 },
  );

  const courage: Courage = {
    shaft: zone(-I, I, L.pit - 2, F - 0.65, -I, I),
    fire: { pos: [L.x, L.pit + 0.3, L.z], size: [2 * bed.u, 2 * bed.w], catches: bed.wall + 0.3 },
    start,
    startYaw: east,
    stones,
    gates: GATES.map((w) => ({ pos: [X(BRIDGE.u), B, Z(w)], yaw: Math.PI })),
    leap: [zone(2.7, I, B, B + 4, -I, -2.7), zone(-0.2, 3.9, B, B + 4, -3.9, 0.5)],
    up: [L.x, F, L.z],
    land: [X(0.6), F, Z(3.5)],
    room: zone(-I, I, F, T, -I, I + 0.4),
    barred: [
      { pos: [L.x, F, Z(I + L.wall / 2)], yaw: 0, size: [3.8, 3.4] },
      { pos: [X(-1.75), 0, Z(3)], yaw: Math.PI / 2, size: [2.2, 2.8] },
    ],
  };

  const house: HouseId = "liondor";
  const stations: Station[] = [{ id: `house:${house}`, kind: "house", pos: [X(4.9), F, Z(-3.55)], label: "Gryffindor house roll", house }];
  return { stations, labels, lights, teleporters, courage };
}
