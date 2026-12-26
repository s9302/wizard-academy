// The Ditchquid stadium: a long oval lawn with three golden hoops at each end,
// low stands hung with cloth all the way round it, and behind those two dozen
// tall wooden towers in the houses' colors, full of people. You can fly between
// the towers and round the back of them (without the ball: DitchquidRoom), but
// no farther than an invisible wall.
//
// The oval is two half circles of radius R, their middles at x = +-HALF, with
// straight sides between them. Its stands are models (models/quidditch.py has
// the same measurements); what's solid about them is here.

import { DQ_TEAMS, type Hoop } from "../ditchquid.ts";
import { FALL_RESPAWN_Y } from "../constants.ts";
import { HOUSES, type HouseId } from "../houses.ts";
import type { Vec3 } from "../protocol.ts";
import { Furnisher } from "./furnish.ts";
import type { Box, Level, PointLightDef, Prop, Spectator } from "./types.ts";

const HALF = 40;
const R = 45; // m from there to the front of the stands
const LINE = R - 3; // the chalk line round the pitch
const TOP = 58; // the ceiling
const OUT = 21; // m from the front of the stands to the invisible wall
const GRASS = "#5f9e4f";
const STRIPE = "#6aab58";
const CHALK = "#e8e4d8";

const boxes: Box[] = [];
const props: Prop[] = [];
const lights: PointLightDef[] = [];
const crowd: Spectator[] = [];
const kit = new Furnisher(boxes, props);
let seed = 7;
const rand = (a = 0, b = 1): number => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---- The lawn, mown in stripes ----
const [WX, WZ] = [HALF + R + OUT, R + OUT];
boxes.push({ pos: [0, -0.5, 0], size: [WX * 2 + 8, 1, WZ * 2 + 8], color: GRASS });
for (let x = -HALF - LINE + 6; x < HALF + LINE - 4; x += 12) {
  // (Each as long as the oval is wide there, in two halves so the ends look round.)
  for (const [a, b] of [[x, x + 3], [x + 3, x + 6]]) {
    const far = Math.max(0, Math.abs((a + b) / 2) - HALF);
    boxes.push({ pos: [(a + b) / 2, 0.01, 0], size: [b - a, 0.02, 2 * Math.sqrt(LINE * LINE - far * far)], color: STRIPE });
  }
}
// Chalk: the line round it, across the middle, and the circle the ball rises from.
const chalk = (x: number, z: number, w: number, d: number, yaw = 0) => boxes.push({ pos: [x, 0.045, z], size: [w, 0.09, d], color: CHALK, ...(yaw ? { rot: [0, yaw, 0] as Vec3 } : {}) });
for (const s of [-1, 1]) {
  chalk(0, s * LINE, HALF * 2, 0.35);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI;
    chalk(s * (HALF + Math.sin(a) * LINE), Math.cos(a) * LINE, 0.35, 2 * LINE * Math.tan(Math.PI / 48) + 0.02, Math.atan2(s * Math.cos(a), -Math.sin(a)));
  }
}
chalk(0, 0, 0.35, LINE * 2);
for (let i = 0; i < 28; i++) {
  const a = ((i + 0.5) / 28) * Math.PI * 2;
  chalk(Math.sin(a) * 7, Math.cos(a) * 7, 2 * 7 * Math.tan(Math.PI / 28) + 0.02, 0.3, a);
}

// ---- Invisible walls and a ceiling, well behind the towers ----
for (const [x, z, w, d] of [[0, -WZ, WX * 2, 1], [0, WZ, WX * 2, 1], [-WX, 0, 1, WZ * 2], [WX, 0, 1, WZ * 2]] as const) {
  boxes.push({ pos: [x, TOP / 2, z], size: [w, TOP, d], color: GRASS, invisible: true });
}
boxes.push({ pos: [0, TOP + 0.5, 0], size: [WX * 2, 1, WZ * 2], color: GRASS, invisible: true });

// ---- The stands ----
// Round the oval: 16 wedges at each end and 8 straight ones along each side.
// (As in quidditch.py.)
const STAND = { front: 3.2, rows: 5, deep: 0.95, rise: 0.55, first: 1.2 };
const BACK = STAND.first + STAND.rows * STAND.deep;
const TOWER = { half: 2.9, floor: 20, behind: BACK + 4.3 };
const WEDGE = 2 * Math.tan(Math.PI / 32);

// x, z: the middle of its front; yaw: the way it faces, to the pitch.
type Place = { x: number; z: number; yaw: number; curved: boolean };
const places: Place[] = [];
for (const s of [-1, 1]) {
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI; // from north round to south at the east end, and on
    const [x, z] = [s * (HALF + Math.sin(a) * R), -s * Math.cos(a) * R];
    places.push({ x, z, yaw: Math.atan2(s * HALF - x, -z), curved: true });
  }
  for (let i = 0; i < 8; i++) places.push({ x: s * (HALF - 5 - i * 10), z: s * R, yaw: s > 0 ? Math.PI : 0, curved: false });
}

type Colors = HouseId | "staff";
const STAFF = { color: "#4b2f7d", trim: "#d9b04a", emblem: undefined };
const lookOf = (c: Colors) => (c === "staff" ? STAFF : HOUSES[c]);
// Red round the end the red team keeps, blue round the other; green and yellow
// along the sides, and in the middle of the north side the teachers' tower.
function colorsAt(i: number): Colors {
  if (i % 24 < 16) return i < 24 ? "liondor" : "ravenhand";
  const k = i % 24 - 16; // 0..7 along a side
  if (i < 24 && k === 4) return "staff";
  return (k >> 1) % 2 ? "simpletonpuff" : "snakerins";
}

places.forEach((p, i) => {
  const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  // A spot on it: across (to the right as it faces), and how far back.
  const at = (across: number, y: number, back: number): Vec3 => [p.x + across * c - back * s, y, p.z - across * s - back * c];
  const wide = (back: number): number => (p.curved ? (R + back) * WEDGE : 10);
  const mine = colorsAt(i);
  const look = lookOf(mine);
  kit.put(p.curved ? "pitchStandCurve" : "pitchStand", p.x, 0, p.z, p.yaw, { color: look.color });
  // Solid: the front with its rail, then a step for each row, and the back.
  const block = (from: number, to: number, high: number) => kit.solid(at(0, high / 2, (from + to) / 2), [wide(to), high, to - from], p.yaw);
  block(-0.2, 0.15, STAND.front + 0.9);
  block(0.15, STAND.first, STAND.front);
  for (let r = 0; r < STAND.rows; r++) block(STAND.first + r * STAND.deep, STAND.first + (r + 1) * STAND.deep, STAND.front + (r + 1) * STAND.rise);
  block(BACK, BACK + 0.2, STAND.front + STAND.rows * STAND.rise + 1.4);
  // Who's there: most of the places, on their feet.
  const fan = (across: number, y: number, back: number, house: Colors) => crowd.push({ pos: at(across + rand(-0.14, 0.14), y, back), yaw: p.yaw + rand(-0.3, 0.3), color: lookOf(house).color, trim: lookOf(house).trim });
  for (let r = 0; r < STAND.rows; r++) {
    const back = STAND.first + r * STAND.deep + 0.25;
    const n = Math.floor((wide(back) - 0.8) / 0.95);
    for (let k = 0; k < n; k++) if (rand() < 0.62) fan((k - (n - 1) / 2) * 0.95, STAND.front + (r + 1) * STAND.rise, back, mine);
  }

  // A tower behind every other one.
  if (i % 2) return;
  const [tx, , tz] = at(0, 0, TOWER.behind);
  const name = mine === "staff" ? "Staff" : HOUSES[mine].name;
  kit.put(`pitchTower${name}`, tx, 0, tz, p.yaw);
  const { half, floor } = TOWER;
  kit.solid([tx, floor / 2, tz], [half * 2 + 0.3, floor, half * 2 + 0.3], p.yaw);
  for (const [dx, dz, w, d] of [[0, 1, 1, 0], [0, -1, 1, 0], [1, 0, 0, 1], [-1, 0, 0, 1]]) {
    const o = half + 0.6;
    kit.solid(at(dx * o, floor + 0.6, TOWER.behind - dz * o), [w ? o * 2 : 0.2, 1.2, d ? o * 2 : 0.2], p.yaw);
  }
  // Its roof: two blocks, as wide as it is on average there.
  for (const [y, h, w] of [[floor + 5.3, 2.2, 6], [floor + 7.6, 2.4, 2.6]]) kit.solid([tx, y, tz], [w, h, w], p.yaw);
  if (look.emblem) {
    const [bx, , bz] = at(0, 0, TOWER.behind - half - 0.36);
    props.push({ kind: "banner", pos: [bx, floor - 1.6, bz], yaw: p.yaw, size: [2.9, 5.6], color: look.color, name: look.emblem });
  }
  for (const [r, up] of [[0, 0], [1, 0.5], [2, 1]]) for (let k = 0; k < 4; k++) if (rand() < 0.88) fan((k - 1.5) * 1.3, floor + up, TOWER.behind - half + 0.55 + r * 1.6 - (r ? 0.2 : 0), mine);
  // Lanterns under the roof.
  lights.push({ pos: [...at(0, floor + 3.4, TOWER.behind - half - 0.4)] as Vec3, color: "#ffc27a", intensity: 26, distance: 24 });
  for (const across of [-2, 2]) boxes.push({ pos: at(across, floor + 3.6, TOWER.behind - half - 0.5), size: [0.26, 0.38, 0.26], color: "#ffc97a", glow: 1.7 });
});

// ---- The hoops ----
// Three at each end on golden poles, over a patch of sand. Team 0 (Crimson)
// defends the west end, team 1 (Azure) the east; the cloth under each hoop
// says whose it is.
const HOOP_X = HALF + R - 15;
const HOOP_R = 2;
export const HOOPS: Hoop[] = [];
for (const [team, s] of [[0, -1], [1, 1]] as const) {
  const x = s * HOOP_X;
  // (Nothing grows there: a few blocks nobody sees or feels keep the grass out.)
  for (let i = -8; i <= 8; i++) kit.solid([x, 0.045, i * 2], [2 * 9 * Math.sqrt(1 - (i / 8.6) ** 2), 0.08, 2]);
  props.push({ kind: "model", name: "pitchSand", pos: [x, 0, 0], stretch: [9, 1, 17] });
  for (const [z, y] of [[-8, 11.5], [0, 18], [8, 14.5]]) {
    const pos: Vec3 = [x, y, z];
    const high = y - HOOP_R - 0.15;
    HOOPS.push({ pos, r: HOOP_R, team });
    props.push({ kind: "hoop", pos, size: [HOOP_R, 0.13], color: "#ffc94a" });
    kit.put("hoopPole", x, 0, z, 0, { stretch: [1, high / 10, 1] });
    kit.put("hoopFoot", x, 0, z);
    kit.put("hoopCollar", x, high, z);
    kit.solid([x, high / 2, z], [0.34, high, 0.34]);
    kit.solid([x, 0.35, z], [1.6, 0.7, 1.6]);
    props.push({ kind: "banner", pos: [x - s * 0.24, high - 0.9, z], yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2, size: [1.1, 3.6], color: DQ_TEAMS[team].color });
  }
}

// Spawns: each team on the ground, half way to its own hoops.
const spawns = (team: 0 | 1): Vec3[] => [-15, -7.5, 0, 7.5, 15, -11, 4, 11].map((z, i) => [(team ? 1 : -1) * (i > 4 ? 42 : 36), 1.2, z] as Vec3);

export const ditchfield: Level = {
  id: "ditchfield",
  name: "The Academy Pitch",
  spawn: [0, 1.2, 0],
  spawnSpread: 2,
  spawnYaw: 0,
  spawnPoints: [...spawns(0), ...spawns(1)],
  killY: FALL_RESPAWN_Y,
  sky: "#9cc4f0",
  skyStyle: "golden",
  shadowReach: 95,
  clearAir: 2.2,
  boxes,
  props,
  lights,
  crowd,
  ditchquid: { hoops: HOOPS, spawns: [spawns(0), spawns(1)], ball: [0, 12, 0], bounds: { half: HALF, r: R - 1, top: TOP - 2 } },
};
