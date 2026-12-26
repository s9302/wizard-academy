// The Schoolroom Wing: three floors of classrooms on the edge of the cliff,
// against the Grand Staircase and the East Range. On each floor a corridor
// with three rooms off it; at its north end a stair that, unlike the ones next
// door, stays where it is; on its roof the astronomers' instruments, and the
// tower where Divination is taught.
//
//             ground floor        first floor         second floor
//   north     Transfiguration     Ancient Runes       Moaning Myrtle's bathroom
//   middle    Teachers' Lounge    Music               Muggle Studies
//   south     Defence             History of Magic    Arithmancy
//
// What's in the rooms is in academySchoolRooms.ts.

import { L1, L2, L3, QUARTERS, RANGE, SCHOOL, SCHOOL_STAIR, SEER, SINKS, STAIRS } from "./academyPlan.ts";
import { schoolRooms } from "./academySchoolRooms.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop, Station } from "./types.ts";

const WALL = "#857f99";
const STONE = "#8d8aa6";
const PLUM = "#4a2a9e";
const TIMBER = "#5a3626";
const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];

const FLOOR = 0.5; // how thick the floors are
const DOOR = { half: 1.2, high: 3.2 };

export function schoolWing(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const { x0, x1, z0, z1, hall } = SCHOOL;
  const T = SCHOOL_STAIR;
  const floors = [0, L1, L2];

  // ---- Walls and floors ----
  // (Its west side is the Grand Staircase's wall, and the East Range's.)
  const gate = x0 + 1.6; // the corridor's own door to the lawn, at its south end
  const toStair: [number, number] = [T.x - T.half + T.wall + 0.05, T.x - T.half + T.wall + T.wide - 0.05];
  m.wallZ(x1 - 0.8, x1, z0, z1, 0, L3, WALL);
  m.wallX(z1 - 0.8, z1, x0, x1 - 0.8, 0, L3, WALL, [[gate - 1.1, gate + 1.1, 0, 3], [gate - 1.1, gate + 1.1, L1, L1 + 3]]); // (upstairs: to the covered bridge)
  m.wallX(z0, z0 + 0.8, x0, x1 - 0.8, 0, L3, WALL, floors.map((y): Rect => [...toStair, y, y + 2.8]));
  m.slab(0, 0.04, x0, x1, z0, z1, STONE);
  for (const y of [L1, L3]) m.box(x0, x1, y - FLOOR, y, z0, z1, STONE);
  // (The second floor has a hole in it. A round one: three rectangles come
  // close enough, under the rim of the pipe.)
  const { x: sx, z: sz } = SINKS;
  m.slab(L2 - 0.09, L2, x0, x1, z0, z1, STONE, [[0.97, 0.55], [0.8, 0.8], [0.55, 0.97]].map(([w, d]): Rect => [sx - w, sx + w, sz - d, sz + d]));
  m.slab(L2 - FLOOR + 0.08, L2 - 0.09, x0, x1, z0, z1, STONE, [[sx - 1.15, sx + 1.15, sz - 1.15, sz + 1.15]]);
  m.box(x0, x1, L2 - FLOOR, L2 - FLOOR + 0.08, z0, z1, STONE);
  for (const y of floors) {
    const [from, to] = [y || 0.04, y + L1 - FLOOR];
    m.wallZ(hall, hall + 0.4, z0 + 0.8, z1 - 0.8, from, to, WALL, SCHOOL.doors.map((z): Rect => [z - DOOR.half, z + DOOR.half, from, y + DOOR.high]));
    for (const i of [0, 1]) m.box(hall + 0.4, x1 - 0.8, from, to, SCHOOL.rooms[i + 1][1], SCHOOL.rooms[i][0], WALL);
  }

  // ---- The stair tower ----
  const [a, b, c, d] = [T.x - T.half, T.x + T.half, T.z - T.half, T.z + T.half];
  const corner = d - T.wall - T.wide / 2; // z of the landings
  m.slab(0, 0.04, a, b, c, d, STONE);
  m.wallX(c, c + T.wall, a, b, 0, T.top, WALL, [[...toStair, QUARTERS.floors[0], QUARTERS.floors[0] + 2.8]]); // (to the Professors' Quarters)
  m.wallX(d - T.wall, d, a, b, 0, T.top, WALL, [0, L1, L2, L3].map((y): Rect => [...toStair, y, y + 2.8]));
  m.wallZ(a, a + T.wall, c + T.wall, d - T.wall, 0, T.top, WALL);
  m.wallZ(b - T.wall, b, c + T.wall, d - T.wall, 0, T.top, WALL, [[corner - 0.7, corner + 0.65, 0, 2.7]]);
  m.box(a, b, T.top - 0.4, T.top, c, d, WALL);
  // (Once round for every floor, from the corner you come in at back to it.)
  m.spiral(T.x, T.z, T.half - T.wall, T.wide, 0.04, L3, 0, 12, 6, STONE, WALL);
  kit.rail(a + T.wall, corner - T.wide / 2 - 0.13, a + T.wall + T.wide, corner - T.wide / 2 - 0.13, L3); // (it goes no further up)

  // ---- The roof ----
  const rail = L3 + 1.1;
  const V = SEER;
  m.box(x1 - 0.5, x1, L3, rail, z0, V.z - V.half, WALL);
  m.box(b, x1 - 0.5, L3, rail, z0, z0 + 0.5, WALL);
  m.box(x0, V.x - V.half, L3, rail, z1 - 0.5, z1, WALL);
  kit.row("coping", 2.5, x1 - 0.25, V.z - V.half, x1 - 0.25, z0, rail, [0.6, 0.6]);
  kit.row("coping", 2.5, x1, z0 + 0.25, b, z0 + 0.25, rail, [0.6, 0.6]);
  kit.row("coping", 2.5, x0, z1 - 0.25, V.x - V.half, z1 - 0.25, rail, [0.6, 0.6]);
  // The Divination tower. (Its rooms are in academySchoolRooms.ts.)
  {
    const [p, q, r, s] = [V.x - V.half, V.x + V.half, V.z - V.half, V.z + V.half];
    m.wallX(r, r + V.wall, p, q, L3, V.top, WALL, [[V.door - 1.1, V.door + 1.1, L3, L3 + 3]]);
    m.wallX(s - V.wall, s, p, q, L3, V.top, WALL);
    m.wallZ(p, p + V.wall, r + V.wall, s - V.wall, L3, V.top, WALL);
    m.wallZ(q - V.wall, q, r + V.wall, s - V.wall, L3, V.top, WALL);
    // It's wider than the wing it stands on: what sticks out rests on brackets.
    m.box(x1, q, L3 - 0.5, L3, r, s, STONE);
    m.box(p, x1, L3 - 0.5, L3, z1, s, STONE);
    for (let i = 0; i < 8; i++) {
      const t = r + 0.6 + (i * (2 * V.half - 1.8)) / 7;
      for (const [k, out] of [[0, q - x1], [1, (q - x1) * 0.55]]) m.box(x1, x1 + out, L3 - 0.9 - k * 0.4, L3 - 0.5 - k * 0.4, t, t + 0.4, STONE);
      const u = p + 0.6 + (i * (2 * V.half - 2.6)) / 7;
      for (const [k, out] of [[0, s - z1], [1, (s - z1) * 0.55]]) m.box(u, u + 0.4, L3 - 0.9 - k * 0.4, L3 - 0.5 - k * 0.4, z1, z1 + out, STONE);
    }
    // The floors, open over the stairs, and the two flights up.
    const T = V.stair;
    const [t0, t1] = [T.x - T.wide / 2, T.x + T.wide / 2];
    for (const y of [V.over, V.top]) {
      m.slab(y - 0.4, y, p + V.wall, q - V.wall, r + V.wall, s - V.wall, STONE, [[t0 - 0.1, t1, ...T.open]]);
      const from = y - (V.top - V.over);
      m.steps(T.x, T.z0, 0, 1, T.z1 - T.z0, T.wide, from, y, 19, TIMBER, 0.42);
      // A banister on the open side, and a railing round the hole in the floor.
      const [run, rise] = [T.z1 - T.z0, y - from];
      const lean = -Math.atan2(rise, run);
      const long = Math.hypot(run, rise);
      boxes.push({ pos: [t1 - 0.06, from + rise / 2 + 1.1, (T.z0 + T.z1) / 2], size: [0.1, 0.1, long], color: TIMBER, rot: [lean, 0, 0] });
      for (let i = 0; i < 10; i++) {
        const z = T.z0 + ((i + 0.5) * run) / 10;
        const foot = from + ((i + 0.5) * rise) / 10;
        m.box(t1 - 0.1, t1 - 0.02, foot, foot + 1.12, z - 0.04, z + 0.04, TIMBER);
      }
      kit.rail(t1 + 0.14, T.open[0], t1 + 0.14, T.open[1], y);
      kit.rail(t0, T.open[0] - 0.14, t1 + 0.14, T.open[0] - 0.14, y);
    }
    // The way up to the Observatory opens with Chapter II.
    boxes.push({ pos: [T.x, V.top - 0.2, (T.open[0] + T.open[1]) / 2], size: [T.wide, 0.3, T.open[1] - T.open[0]], color: "#b48cff", gate: "area:observatory" });
    // Its top: battlements, corner turrets, and the dome.
    kit.put("seerDome", V.x, V.top, V.z);
    for (const e of [-1, 1]) {
      kit.solid([V.x + e * (V.half + 0.1), V.top + 0.75, V.z], [0.44, 1.5, 2 * V.half]);
      kit.solid([V.x, V.top + 0.75, V.z + e * (V.half + 0.1)], [2 * V.half, 1.5, 0.44]);
      for (const f of [-1, 1]) kit.solid([V.x + e * (V.half + 0.32), V.top + 1.5, V.z + f * (V.half + 0.32)], [2, 8, 2]);
    }
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 4;
      kit.solid([V.x + Math.sin(a) * 5.5, V.top + 1.75, V.z + Math.cos(a) * 5.5], [0.62, 3.5, 0.62], a);
    }
    // Windows.
    for (const dx of [-4, 0, 4]) {
      kit.put("window2", V.x + dx, L3 + 0.9, s, S);
      kit.put("window3", V.x + dx, V.over + 0.9, s, S);
      kit.put("window3", V.x + dx, V.over + 0.9, r, N);
    }
    for (const dz of [-4.4, 0, 4.4]) {
      if (dz) kit.put("window2", q, L3 + 0.9, V.z + dz, E); // (the chimney's in the middle)
      kit.put("window3", q, V.over + 0.9, V.z + dz, E);
      kit.put("window2", p, V.over + 0.9, V.z + dz, W);
    }
    for (const dx of [1.6, 4.8]) kit.put("window2", V.x + dx, L3 + 0.9, r, N);
    kit.put("doorway3", V.door, L3, r + V.wall / 2, N, { stretch: [2.2 / 3, 3 / 3.4, 1.3], color: "#8c2a6c" });
    kit.row("string", 4, p, s, q, s, V.over - 0.3);
    kit.row("string", 4, q, s, q, r, V.over - 0.3);
    kit.row("string", 4, q, r, p, r, V.over - 0.3);
    kit.row("string", 4, p, r, p, s, V.over - 0.3);
  }

  // ---- Its outside ----
  kit.put("stairTop", T.x, T.top, T.z);
  for (const [y, h, w] of [[0.8, 1.8, 6.4], [3.2, 3, 4], [6.4, 3.6, 1.8]]) kit.solid([T.x, T.top + y, T.z], [w, h, w]);
  for (const y of [L1 - 2.6, L2 - 2.6, L3 - 2.6]) {
    if (y > QUARTERS.eaves) kit.put("window2", T.x, y, c, N);
    kit.put("window2", b, y, T.z - 0.4, E);
    kit.put("window2", a, y, T.z - 0.4, W);
  }
  kit.put("doorway3", b - T.wall / 2, 0, corner, E, { stretch: [1.35 / 3, 2.7 / 3.4, 1.1], color: PLUM });
  kit.put("doorway3", gate, 0, z1 - 0.4, S, { stretch: [2.2 / 3, 3 / 3.4, 1.7], color: PLUM });
  const windows = SCHOOL.rooms.map(([p, q]) => [-3.7, 0, 3.7].map((dz) => (p + q) / 2 + dz));
  for (const y of floors) {
    for (const z of windows.flat()) kit.put("window3", x1, y + 1.5, z, E);
    for (const x of [59.4, 62.9, 66.4]) kit.put("window3", x, y + 1.5, z1, S);
    if (y > L1) kit.put("window2", gate, y + 1.7, z1, S);
    else if (y) kit.put("doorway3", gate, y, z1 - 0.4, S, { stretch: [2.2 / 3, 3 / 3.4, 1.7], color: PLUM });
    for (const x of [63.2, 66.6]) kit.put("window3", x, y + 1.5, z0, N);
  }
  for (const y of [L1, L2, L3]) {
    kit.row("string", 4, x0, z1, x1, z1, y - 0.3);
    kit.row("string", 4, x1, z1, x1, z0, y - 0.3);
    kit.row("string", 4, x1, z0, b, z0, y - 0.3);
    kit.row("string", 4, b, d, b, c, y - 0.3);
    kit.row("string", 4, b, c, a, c, y - 0.3);
    kit.row("string", 4, a, c, a, d, y - 0.3);
  }
  kit.row("plinth", 4, gate + 1.6, z1, x1, z1, 0);
  kit.row("plinth", 4, x1, z1, x1, z0, 0);
  kit.row("plinth", 4, x1, z0, b, z0, 0);
  kit.row("plinth", 4, b, corner - 0.95, b, c, 0);
  kit.row("plinth", 4, b, c, a, c, 0);
  kit.row("plinth", 4, a, c, a, d, 0);
  for (const z of [SCHOOL.rooms[0][0] - 0.2, SCHOOL.rooms[1][0] - 0.2]) {
    kit.put("buttress", x1, 0, z, E, { stretch: [1, 1, 0.6] }); // (the cliff's edge is right there)
    kit.solid([x1 + 0.48, 7, z], [0.96, 14, 1.24]);
  }

  const rooms = schoolRooms(boxes, props);
  const lights: PointLightDef[] = [...rooms.lights];
  for (const y of floors) for (const z of [-34, -46.5, -59]) lights.push({ pos: [(x0 + hall) / 2, y + 4.4, z], color: "#ffd7a0", intensity: 16, distance: 13 });
  for (const y of [3.4, 9.6, 17.2, L3 + 2.6]) lights.push({ pos: [T.x - 2.2, y, T.z + 2.2], color: "#ffb36a", intensity: 9, distance: 9 });
  if (x0 !== RANGE.x1 || x0 !== STAIRS.x + STAIRS.half) throw new Error("the Schoolroom Wing has come loose");
  return { stations: rooms.stations, labels: rooms.labels, lights };
}
