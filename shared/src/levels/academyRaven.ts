// Ravenhand Tower: the tallest of them all, on its own rock at the back of
// the castle. You reach it over the high bridge, climb the winding stair in
// the turret at its side, and come to a door with no handle and no keyhole,
// only a bronze knocker in the shape of an eagle. It asks you a riddle.
//
// Inside: a round common room with windows on every side, a gallery with the
// beds round it, and a dome painted with stars.

import type { HouseId } from "../houses.ts";
import { BRIDGE, L3, RAVEN } from "./academyPlan.ts";
import type { Vec3 } from "../protocol.ts";
import { Furnisher } from "./furnish.ts";
import type { Box, Door, Label, PointLightDef, Prop, Station, Teleporter } from "./types.ts";

const WALL = "#857f99";
const STONE = "#8d8aa6";
const STONE_LIGHT = "#a5a2bb";

export const SIDES = 16; // the tower's walls: this many flat ones
export const DOOR_SIDE = 4; // to the east, into the turret (they count from the south, by way of the east)
export const BALCONY_SIDE = 14; // south-west: what you see from the plaza

export function ravenTower(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; teleporters: Teleporter[]; doors: Door[] } {
  const kit = new Furnisher(boxes, props);
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const teleporters: Teleporter[] = [];
  const doors: Door[] = [];
  const R = RAVEN;
  const T = R.turret;
  const F = R.floor;

  // A block on one of a round wall's flat sides. a: which way it looks out
  // (0 south, a quarter turn is east); r: how far out its middle is.
  const around = (cx: number, cz: number, a: number, r: number, y0: number, y1: number, wide: number, deep: number, color: string, extra: Partial<Box> = {}) =>
    boxes.push({ pos: [cx + Math.sin(a) * r, (y0 + y1) / 2, cz + Math.cos(a) * r], size: [wide, y1 - y0, deep], color, rot: [0, a, 0], ...extra });
  // A solid round thing: a few long blocks across each other.
  const drum = (cx: number, cz: number, r: number, y0: number, y1: number, color: string, sides = SIDES, extra: Partial<Box> = {}) => {
    const wide = 2 * r * Math.tan(Math.PI / sides);
    for (let i = 0; i < sides / 2; i++) boxes.push({ pos: [cx, (y0 + y1) / 2, cz], size: [wide, y1 - y0, 2 * r], color, rot: [0, (i * 2 * Math.PI) / sides, 0], ...extra });
  };

  // ---- The tower, solid up to the common room ----
  drum(R.x, R.z, R.r, 0, F, WALL);
  const wide = 2 * R.r * Math.tan(Math.PI / SIDES) + 0.02;
  for (let i = 0; i < SIDES; i++) {
    const a = (i * 2 * Math.PI) / SIDES;
    const mid = R.r - R.wall / 2;
    const piece = (y0: number, y1: number, extra: Partial<Box> = {}) => around(R.x, R.z, a, mid, y0, y1, wide, R.wall, WALL, extra);
    const door = i === DOOR_SIDE || i === BALCONY_SIDE;
    if (door) {
      const open = 1.7;
      for (const s of [-1, 1]) {
        const off = (open + wide) / 4 + 0.001;
        const [x, z] = [R.x + Math.sin(a) * mid + Math.cos(a) * s * off, R.z + Math.cos(a) * mid - Math.sin(a) * s * off];
        boxes.push({ pos: [x, F + 1.45, z], size: [(wide - open) / 2, 2.9, R.wall], color: WALL, rot: [0, a, 0] });
      }
      piece(F + 2.9, R.gallery + 1);
    } else {
      piece(F, F + 0.9);
      piece(F + 0.9, F + 3.9, { clear: true });
      piece(F + 3.9, R.gallery + 1);
    }
    piece(R.gallery + 1, R.gallery + 4.2, { clear: true });
    piece(R.gallery + 4.2, R.top + 1);
  }
  drum(R.x, R.z, R.r, R.top + 0.6, R.top + 1.2, WALL); // the ceiling, over the dome

  // The gallery round the common room.
  const inside = R.r - R.wall;
  for (let i = 0; i < SIDES; i++) {
    const a = (i * 2 * Math.PI) / SIDES;
    around(R.x, R.z, a, inside - 1.5, R.gallery - 0.4, R.gallery, 2 * inside * Math.tan(Math.PI / SIDES), 3, STONE);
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
  for (let i = -1; i <= 1; i++) around(T.x, R.z, 1.5 * Math.PI + i * 0.48, inT / 2 + 0.05, F - 0.3, F, 2 * inT * Math.tan(0.26), inT - 0.1, STONE_LIGHT);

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

  // ---- Up and down on foot ----
  // A pad on the front lawn saves you the Grand Staircase, but not the riddle:
  // it leads to the bridge. One inside takes you back down.
  const lawn: Vec3 = [29.7, 0.05, -23];
  teleporters.push(
    { pos: lawn, to: [BRIDGE.x, L3 + 1, -88], yaw: 0, color: "#1f4f9e" },
    { pos: [R.x + 4.5, F + 0.05, R.z - 4.5], to: [lawn[0], 1, lawn[2] + 3], yaw: Math.PI, color: "#1f4f9e" },
  );
  props.push({ kind: "model", name: "gateArch", pos: [lawn[0], 0, lawn[2]], yaw: 0, color: "#1f4f9e" });
  for (const s of [-1, 1]) kit.solid([lawn[0] + s * 1.82, 2.2, lawn[2]], [0.84, 4.4, 0.8]);
  labels.push({ pos: [lawn[0], 7.2, lawn[2]], title: "To Ravenhand Tower", subtitle: "The pad takes you to the bridge. The door is up to you.", color: "#1f4f9e" });

  lights.push({ pos: [R.x, F + 4, R.z], color: "#cfe0ff", intensity: 60, distance: 20 }, { pos: [R.x, R.gallery + 3, R.z], color: "#ffd7a0", intensity: 40, distance: 18 });
  for (const y of [L3 + 3, L3 + 8, L3 + 14, F + 3]) lights.push({ pos: [T.x + 1.5, y, R.z + 1], color: "#ffb36a", intensity: 14, distance: 9 });
  const house: HouseId = "ravenhand";
  stations.push({ id: `house:${house}`, kind: "house", pos: [R.x - 4, F, R.z], label: "Ravenhand house roll", house });
  return { stations, labels, lights, teleporters, doors };
}
