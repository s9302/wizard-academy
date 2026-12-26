// Ravenclaw Tower: the tallest of them all, on its own rock at the back of
// the castle. You reach it over the high bridge, climb the winding stair in
// the turret at its side, and come to a door with no handle and no keyhole,
// only a bronze knocker in the shape of an eagle. It asks you a riddle.
//
// Inside: a round common room with windows on every side, a gallery round it
// with the doors to the two dormitories, and a dome painted with stars.

import { HOUSES, type HouseId } from "../houses.ts";
import { dormWing, WING, type WingPlace } from "./academyDorms.ts";
import { L3, RAVEN } from "./academyPlan.ts";
import type { Vec3 } from "../protocol.ts";
import { DORM_SIDES, GALLERY_WELL, ravenRooms, STAIR, WALLED } from "./academyRavenRooms.ts";
import type { Box, Door, Label, PointLightDef, Prop, Station } from "./types.ts";

const WALL = "#857f99";
const STONE = "#8d8aa6";
const STONE_LIGHT = "#a5a2bb";

export const SIDES = 16; // the tower's walls: this many flat ones
export const DOOR_SIDE = 4; // to the east, into the turret (they count from the south, by way of the east)
export const BALCONY_SIDE = 14; // south-west: what you see from the plaza
const BLIND = [5, 8, 10, 11, 12]; // no window in the common room: books, the fireplace, the statue

// The dormitories, hung on its south and west sides at the gallery's height;
// by them the gallery has no windows.
export const RAVEN_DORMS: WingPlace[] = [
  { dorm: "girls", model: "ravenDorm", x: RAVEN.x, y: RAVEN.gallery, z: RAVEN.z + RAVEN.r, yaw: 0, door: 0, back: 1.9, roof: 11 },
  { dorm: "boys", model: "ravenDorm", x: RAVEN.x - RAVEN.r, y: RAVEN.gallery, z: RAVEN.z, yaw: -Math.PI / 2, door: 0, back: 1.9, roof: 11 },
];

export function ravenTower(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; doors: Door[] } {
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const doors: Door[] = [];
  const R = RAVEN;
  const T = R.turret;
  const F = R.floor;

  // A block on one of a round wall's flat sides. a: which way it looks out
  // (0 south, a quarter turn is east); r: how far out its middle is.
  const around = (cx: number, cz: number, a: number, r: number, y0: number, y1: number, wide: number, deep: number, color: string, extra: Partial<Box> = {}) =>
    boxes.push({ pos: [cx + Math.sin(a) * r, (y0 + y1) / 2, cz + Math.cos(a) * r], size: [wide, y1 - y0, deep], color, rot: [0, a, 0], ...extra });
  // A solid round thing: a few long blocks across each other.
  // (Each a hair lower than the one before, or their tops would flicker.)
  const drum = (cx: number, cz: number, r: number, y0: number, y1: number, color: string, sides = SIDES, extra: Partial<Box> = {}) => {
    const wide = 2 * r * Math.tan(Math.PI / sides);
    for (let i = 0; i < sides / 2; i++) {
      const top = y1 - i * 0.003;
      boxes.push({ pos: [cx, (y0 + top) / 2, cz], size: [wide, top - y0, 2 * r], color, rot: [0, (i * 2 * Math.PI) / sides, 0], ...extra });
    }
  };

  // ---- The tower, solid up to the common room ----
  drum(R.x, R.z, R.r, 0, F, WALL);
  const wide = 2 * R.r * Math.tan(Math.PI / SIDES) + 0.02;
  for (let i = 0; i < SIDES; i++) {
    const a = (i * 2 * Math.PI) / SIDES;
    const mid = R.r - R.wall / 2;
    const piece = (y0: number, y1: number, extra: Partial<Box> = {}) => around(R.x, R.z, a, mid, y0, y1, wide, R.wall, WALL, extra);
    const door = i === DOOR_SIDE || i === BALCONY_SIDE;
    // Either side of an opening.
    const jambs = (y: number, high: number, open: number) => {
      for (const s of [-1, 1]) {
        const off = (open + wide) / 4 + 0.001;
        const [x, z] = [R.x + Math.sin(a) * mid + Math.cos(a) * s * off, R.z + Math.cos(a) * mid - Math.sin(a) * s * off];
        boxes.push({ pos: [x, y + high / 2, z], size: [(wide - open) / 2, high, R.wall], color: WALL, rot: [0, a, 0] });
      }
    };
    const dorm = DORM_SIDES.includes(i);
    const sill = dorm ? R.gallery : R.gallery + 1; // (where the wall round the common room ends)
    if (door) {
      jambs(F, 2.9, 1.7);
      piece(F + 2.9, sill);
    } else if (BLIND.includes(i)) piece(F, sill);
    else {
      piece(F, F + 0.9);
      piece(F + 0.9, F + 3.9, { clear: true });
      piece(F + 3.9, sill);
    }
    if (dorm) {
      jambs(R.gallery, WING.doorHigh, WING.door);
      piece(R.gallery + WING.doorHigh, R.gallery + 4.2);
    } else piece(R.gallery + 1, R.gallery + 4.2, WALLED.includes(i) ? {} : { clear: true });
    piece(R.gallery + 4.2, R.top + 1);
  }
  // Over the dome a lid, up inside the roof. Then the roof itself, and the
  // turret's, for whoever flies into them.
  const lid = R.gallery + 4.2 + 4.8;
  for (let i = 0; i < SIDES; i++) around(R.x, R.z, (i * 2 * Math.PI) / SIDES, 7.74, R.top + 0.98, lid, 2 * 7.92 * Math.tan(Math.PI / SIDES) + 0.02, 0.36, WALL);
  drum(R.x, R.z, 7.6, lid, lid + 0.5, WALL, 8);
  const hidden = { invisible: true };
  for (const [r, y0, y1] of [[6.6, lid + 0.5, 63], [4.8, 63, 70], [2.6, 70, 77], [0.9, 77, 86]]) drum(R.x, R.z, r, y0, y1, WALL, 8, hidden);
  for (let i = 0; i < SIDES; i++) around(R.x, R.z, (i * 2 * Math.PI) / SIDES, R.r + 0.1, R.top + 1, R.top + 2, wide, 0.7, WALL, hidden);
  for (const [r, y0, y1] of [[3, F + 5.5, F + 10], [1.8, F + 10, F + 15.5], [0.6, F + 15.5, F + 21]]) drum(T.x, R.z, r, y0, y1, WALL, 8, hidden);
  // The feet of both, where they flare out.
  drum(R.x, R.z, R.r + 1.1, 0, 2.2, WALL, SIDES, hidden);
  drum(T.x, R.z, T.r + 0.5, 0, 1.5, WALL, 8, hidden);

  // The gallery round the common room.
  const inside = R.r - R.wall;
  for (let i = 0; i < SIDES; i++) {
    const a = (i * 2 * Math.PI) / SIDES;
    // (Over the stair it's narrower.)
    const outer = GALLERY_WELL.includes(i) ? STAIR.r : inside;
    around(R.x, R.z, a, (inside - 3 + outer) / 2, R.gallery - 0.4 - (i % 2) * 0.004, R.gallery - (i % 2) * 0.004, 2 * outer * Math.tan(Math.PI / SIDES), outer - inside + 3, STONE);
  }
  // The stair up to it, along the wall.
  for (let i = 0; i < STAIR.n; i++) {
    const step = (STAIR.to - STAIR.from) / STAIR.n;
    const y = F + ((R.gallery - F) * (i + 1)) / STAIR.n;
    const w = 2 * inside * Math.tan(Math.abs(step) / 2) + 0.06;
    around(R.x, R.z, STAIR.from + (i + 0.5) * step, (STAIR.r + inside) / 2, y - 0.32, y - (i === STAIR.n - 1 ? 0.006 : 0), w, inside - STAIR.r, "#7a5236");
    around(R.x, R.z, STAIR.from + (i + 0.5) * step, STAIR.r + 0.06, y, y + 1, w * 0.84, 0.12, WALL, hidden); // (the banister)
  }

  // ---- The turret with the winding stair ----
  // You come in from the bridge on its south side, and at the top go out to
  // the west, into the tower.
  const inT = T.r - T.wall;
  drum(T.x, R.z, T.r, 0, L3, WALL, 8);
  const facets = 12;
  const tw = 2 * T.r * Math.tan(Math.PI / facets) + 0.02;
  for (let i = 0; i < facets; i++) {
    const a = (i * 2 * Math.PI) / facets;
    const at = (y0: number, y1: number) => around(T.x, R.z, a, T.r - T.wall / 2, y0, y1, tw, T.wall, WALL);
    if (i === 0) at(L3 + 3, F + 5); // the way in from the bridge
    else if (i >= 8 && i <= 10) at(L3, F); // (above that it's open to the tower's own wall)
    else at(L3, F + 5);
  }
  drum(T.x, R.z, T.r, F + 5, F + 5.5, WALL, 8);
  // (Where its walls meet the tower's, a pier either side closes the gap.)
  for (const s of [-1, 1]) boxes.push({ pos: [R.x + 9.15, (L3 + F + 5) / 2, R.z + s * 2.85], size: [1.9, F + 5 - L3, 0.7], color: WALL });
  // The steps: thin blocks fanning out from a post in the middle.
  const n = 76;
  const from = 0.75; // radians, just past the way in
  const turn = 3 * 2 * Math.PI + 1.5 * Math.PI - 0.72 - from;
  const step = turn / n;
  for (let i = 0; i < n; i++) {
    const y = L3 + ((F - L3) * (i + 1)) / n;
    around(T.x, R.z, from + (i + 0.5) * step, inT / 2 + 0.05, y - 0.3, y, 2 * inT * Math.tan(step / 2) + 0.12, inT - 0.1, STONE);
  }
  boxes.push({ pos: [T.x, (L3 + F + 5) / 2, R.z], size: [0.6, F + 5 - L3, 0.6], color: STONE_LIGHT });
  // The landing at the top, before the door.
  for (let i = -1; i <= 1; i++) around(T.x, R.z, 1.5 * Math.PI + i * 0.48, inT / 2 + 0.05, F - 0.3, F - Math.abs(i) * 0.004 - (i > 0 ? 0.002 : 0), 2 * inT * Math.tan(0.26), inT - 0.1, STONE_LIGHT);

  // ---- The balcony ----
  {
    const a = (BALCONY_SIDE * 2 * Math.PI) / SIDES;
    around(R.x, R.z, a, R.r + 1.2, F - 0.4, F, 3.6, 2.4, STONE_LIGHT);
    around(R.x, R.z, a, R.r + 2.3, F, F + 1, 3.6, 0.2, STONE_LIGHT);
  }

  // ---- The doors: no handle, no keyhole, a bronze eagle ----
  // The balcony's has one too, for whoever comes by broom.
  for (const [id, side, reach] of [["raven", DOOR_SIDE, 1.5], ["raven-balcony", BALCONY_SIDE, 1.1]] as const) {
    const a = (side * 2 * Math.PI) / SIDES;
    const at = (r: number): Vec3 => [R.x + Math.sin(a) * r, F, R.z + Math.cos(a) * r];
    doors.push({
      id,
      pos: at(R.r - R.wall / 2),
      yaw: a,
      size: [1.7, 2.9, 0.16],
      look: { model: "ravenDoor", color: "#1f4f9e" },
      move: { hinge: "right", turn: -1.75 },
      how: "riddle",
      front: at(R.r + reach),
      back: at(R.r - R.wall - 1.2),
      ask: { front: "Knock with the bronze eagle", back: "Open the door" },
      seconds: 9,
      sound: "wood",
    });
  }

  lights.push({ pos: [R.x, F + 3.4, R.z], color: "#cfe0ff", intensity: 34, distance: 18 }, { pos: [R.x, R.gallery + 4, R.z], color: "#ffd7a0", intensity: 34, distance: 18 });
  for (const y of [L3 + 3, L3 + 8, L3 + 14, F + 3]) lights.push({ pos: [T.x + 1.5, y, R.z + 1], color: "#ffb36a", intensity: 14, distance: 9 });
  // The winding stair's angle at a height, for what hangs along it.
  labels.push(...ravenRooms(boxes, props, (y) => from + (turn * (y - L3)) / (F - L3)).labels);
  for (const d of RAVEN_DORMS) {
    const r = dormWing(boxes, props, d, { house: "Ravenclaw", color: "#1f4f9e", pale: "#4a72b8", paint: "#33558f", crest: HOUSES.ravenhand.name, emblem: "eagle" });
    labels.push(...r.labels);
    lights.push(...r.lights);
  }
  const house: HouseId = "ravenhand";
  stations.push({ id: `house:${house}`, kind: "house", pos: [R.x - 4, F, R.z], label: "Ravenclaw house roll", house });
  return { stations, labels, lights, doors };
}
