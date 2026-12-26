// The dungeons: the Potions Classroom, and Slytherin's common room at the end.
//
// From the larder corridor a long stair goes down into the rock, to a passage
// with old cells. Straight across it is the Potions Classroom
// (academyPotions.ts). It ends at a blank wall with a stone serpent over it (see
// vigil.ts). Behind the wall: a vaulted room under the lake, with windows that
// look out into the water (client/src/levels/Lake.ts), a dormitory with
// portholes, and, for whoever finds it, something much older.
//
// All of it lies deeper than the castle's earth is thick (academyGrounds.ts),
// but for the stair. What's in the rooms: academySnakeRooms.ts.

import type { Vec3 } from "../protocol.ts";
import { CELLAR, DEEP, POTIONS, POTIONS_DOOR } from "./academyPlan.ts";
import { potionsClassroom } from "./academyPotions.ts";
import { snakeRooms } from "./academySnakeRooms.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Door, Label, Lake, PointLightDef, Prop, Station, Teleporter } from "./types.ts";
import type { Vigil } from "./vigil.ts";

export { DEEP };
const L = 0.4; // how thick the walls are
const F = DEEP;

const WALL = "#5d6b66";
const FLOOR = "#4d5b56";
const STONE = "#7f8f88";
const EARTHEN = "#6b5a4c";

// The insides of the rooms: x from, x to, z from, z to.
export const DEEP_STAIR: Rect = [-44.8, -42.2, -83, -68];
export const PASSAGE: Rect = [-66, -42.2, -87.4, -83];
export const CELLS: [number, number][] = [[-63, -59.4], [-57.4, -53.8], [-51.8, -48.2]]; // (x; they open off its south side)
export const CELL_BACK = -79.2;
export const VIGIL_HALL: Rect = [-76.4, -66.8, -90, -80.4];
export const COMMON: Rect = [-96.4, -77.2, -98, -78.4];
export const DORM: Rect = [-96.4, -79, -77.6, -67.4];
export const HOLLOW: Rect = [-73.6, -50, -110, -92];
export const HOLLOW_WAY: Rect = [-76.8, -74, -95.6, -93.8];

export const DOOR_Z = -85; // the wall that opens
export const DORM_DOOR: [number, number] = [-81.6, -79.6]; // x
export const TOPS = { passage: F + 4, potions: F + 6.1, cell: F + 3.4, vigil: F + 6, common: F + 6.1, dorm: F + 4, hollow: F + 6.1 };
export const HOLLOW_ZONE: { min: Vec3; max: Vec3 } = { min: [HOLLOW[0], F - 1, HOLLOW[2]], max: [HOLLOW[1], TOPS.hollow, HOLLOW[3]] }; // (for the map of secrets)
// The common room's windows: how wide, their sills and tops, and where.
export const WINDOW = { wide: 3.8, sill: F + 0.9, top: F + 5.3 };
export const WEST_WINDOWS = [-94.7, -88.2, -81.7]; // z
export const NORTH_WINDOWS = [-93.2, -86.8, -80.4]; // x
export const PORTHOLES = [-75.1, -72.5, -69.9]; // z, in the dormitory
export const PORT = { half: 0.85, y: F + 2.1 };

// The lake outside, as far as anyone can see it.
export const LAKE: Lake = { x0: -105.2, x1: -77.2, z0: -112.4, z1: -66, y0: F - 2.2, y1: -8.45, room: [COMMON[0] - 0.5, COMMON[1], COMMON[2] - 0.5, DORM[3]], floor: [COMMON, F + 0.03] };

export const VIGIL_RING = -73.7; // x: where to stand and wait
export const PAD: Vec3 = [-23.5, 0.05, -23]; // on the front lawn

export const VIGIL: Vigil = {
  door: "serpent",
  hole: [VIGIL_HALL[0], F + 4.45, DOOR_Z],
  yaw: Math.PI / 2,
  // In an arch over the door, from left to right.
  lamps: Array.from({ length: 9 }, (_, i): Vec3 => {
    const a = Math.PI * (1.06 - (1.12 * i) / 8);
    return [VIGIL_HALL[0] + 0.12, F + 2.35 + Math.sin(a) * 1.72, DOOR_Z - Math.cos(a) * 1.72];
  }),
};

export function dungeons(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; teleporters: Teleporter[]; doors: Door[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const clear = { clear: true };

  // A room: floor, ceiling, and walls with openings in them (from, to, how
  // high, and how high up they start).
  type Hole = [from: number, to: number, high: number, up?: number];
  type Holes = { n?: Hole[]; s?: Hole[]; e?: Hole[]; w?: Hole[] };
  const room = ([x0, x1, z0, z1]: Rect, top: number, holes: Holes = {}, wall = WALL, floor = FLOOR, thick = L) => {
    const cut = (list: Hole[] = []): Rect[] => list.map(([a, b, high, up = 0]) => [a, b, F + up, F + up + high]);
    m.box(x0 - L, x1 + L, F - 0.4, F, z0 - L, z1 + L, floor);
    m.box(x0 - L, x1 + L, top, Math.min(top + 0.45, Math.max(-8.42, top + 0.1)), z0 - L, z1 + L, wall);
    m.wallX(z0 - thick, z0, x0 - L, x1 + L, F, top, wall, cut(holes.n));
    m.wallX(z1, z1 + L, x0 - L, x1 + L, F, top, wall, cut(holes.s));
    m.wallZ(x0 - thick, x0, z0, z1, F, top, wall, cut(holes.w));
    m.wallZ(x1, x1 + L, z0, z1, F, top, wall, cut(holes.e));
  };

  // ---- The stair down ----
  {
    const [x0, x1, z0, z1] = DEEP_STAIR;
    const run = z1 - z0 - L;
    const n = 30;
    m.steps((x0 + x1) / 2, z1, 0, -1, run, x1 - x0, CELLAR, F, n, STONE, 0.55);
    m.box(x0 - L, x1 + L, F - 0.4, F, z0 + L, z1, FLOOR);
    for (const [a, b] of [[x0 - L, x0], [x1, x1 + L]]) m.box(a, b, F, -1, z0 + L, z1, WALL);
    // Its ceiling comes down in steps, too.
    const parts = 5;
    const long = run / parts;
    for (let i = 0; i < parts; i++) {
      const y = CELLAR + 3.15 - ((CELLAR - F) * i) / parts;
      m.box(x0, x1, y, y + 2.3, z1 - (i + 1) * long, z1 - i * long, WALL);
    }
    m.box(x0, x1, F + 3.9, F + 5, z0, z0 + L, WALL); // (over the way out)
  }

  // ---- The passage and its cells ----
  {
    const [x0, x1, , z1] = PASSAGE;
    room(PASSAGE, TOPS.passage, {
      s: [[DEEP_STAIR[0], DEEP_STAIR[1], 3.9], ...CELLS.map(([a, b]): Hole => [a, b, 3])],
      w: [[DOOR_Z - 1.7, DOOR_Z + 1.7, 3.4]],
      n: [[POTIONS_DOOR[0], POTIONS_DOOR[1], 3.2]],
    });
    void x0, x1;
    for (const [a, b] of CELLS) {
      m.box(a - L, b + L, F - 0.4, F, z1 + L, CELL_BACK + L, EARTHEN);
      m.box(a - L, b + L, TOPS.cell, TOPS.cell + 0.4, z1 + L, CELL_BACK + L, WALL);
      m.box(a - L, a, F, TOPS.cell, z1 + L, CELL_BACK, WALL);
      m.box(b, b + L, F, TOPS.cell, z1 + L, CELL_BACK, WALL);
      m.box(a - L, b + L, F, TOPS.cell, CELL_BACK, CELL_BACK + L, WALL);
    }
  }

  // ---- The Potions Classroom ----
  room(POTIONS, TOPS.potions, { s: [[POTIONS_DOOR[0], POTIONS_DOOR[1], 3.2]] });

  // ---- The hall before the wall ----
  room(VIGIL_HALL, TOPS.vigil, { e: [[DOOR_Z - 1.7, DOOR_Z + 1.7, 3.4]], w: [[DOOR_Z - 1.2, DOOR_Z + 1.2, 3.2]] });

  // ---- The common room, under the lake ----
  const pane = WINDOW.wide / 2;
  const tall = WINDOW.top - WINDOW.sill;
  room(COMMON, TOPS.common, {
    w: WEST_WINDOWS.map((z): Hole => [z - pane, z + pane, tall, WINDOW.sill - F]),
    n: NORTH_WINDOWS.map((x): Hole => [x - pane, x + pane, tall, WINDOW.sill - F]),
    e: [[DOOR_Z - 1.2, DOOR_Z + 1.2, 3.2], [HOLLOW_WAY[2], HOLLOW_WAY[3], 2.6]],
    s: [[DORM_DOOR[0], DORM_DOOR[1], 2.8]],
  }, WALL, FLOOR, 0.5);
  const [cx0, , cz0] = COMMON;
  for (const z of WEST_WINDOWS) m.box(cx0 - 0.4, cx0 - 0.1, WINDOW.sill, WINDOW.top, z - pane, z + pane, WALL, clear);
  for (const x of NORTH_WINDOWS) m.box(x - pane, x + pane, WINDOW.sill, WINDOW.top, cz0 - 0.4, cz0 - 0.1, WALL, clear);

  // ---- The dormitory ----
  room(DORM, TOPS.dorm, {
    w: PORTHOLES.map((z): Hole => [z - PORT.half, z + PORT.half, 2 * PORT.half, PORT.y - PORT.half - F]),
    n: [[DORM_DOOR[0], DORM_DOOR[1], 2.8]],
  }, WALL, FLOOR, 0.5);
  for (const z of PORTHOLES) m.box(cx0 - 0.4, cx0 - 0.1, PORT.y - PORT.half, PORT.y + PORT.half, z - PORT.half, z + PORT.half, WALL, clear);

  // ---- The Hollow ----
  // Older than the castle. Channels of black water run along both sides.
  {
    const [x0, x1, z0, z1] = HOLLOW;
    const low = F - 0.3;
    m.box(x0 - L, x1 + L, low - 0.4, low, z0 - L, z1 + L, FLOOR);
    m.box(x0 - L, x1 + L, TOPS.hollow, -8.42, z0 - L, z1 + L, WALL);
    m.wallX(z0 - L, z0, x0 - L, x1 + L, low, TOPS.hollow, WALL);
    m.wallX(z1, z1 + L, x0 - L, x1 + L, low, TOPS.hollow, WALL);
    m.wallZ(x0 - L, x0, z0, z1, low, TOPS.hollow, WALL, [[HOLLOW_WAY[2], HOLLOW_WAY[3], F, F + 2.6]]);
    m.wallZ(x1, x1 + L, z0, z1, low, TOPS.hollow, WALL);
    m.box(x0, x0 + 3.6, low, F, z0, z1, STONE); // where you come in,
    m.box(x0 + 3.6, x1 - 8, low, F, -103.6, -98.4, STONE); // the way across,
    m.box(x1 - 8, x1, low, F, z0, z1, STONE); // and where it leads
    // The way there from the common room.
    const [a, b, c, d] = HOLLOW_WAY;
    m.box(a, b, F - 0.4, F, c - L, d + L, FLOOR);
    m.box(a, b, F + 2.6, F + 3.1, c - L, d + L, WALL);
    for (const [p, q] of [[c - L, c], [d, d + L]]) m.box(a, b, F, F + 2.6, p, q, WALL);
  }

  // ---- Its doors ----
  const doors: Door[] = [
    {
      id: VIGIL.door,
      pos: [-76.72, F, DOOR_Z],
      yaw: Math.PI / 2,
      size: [2.4, 3.2, 0.5],
      look: { wall: WALL },
      move: { slide: [0, -3.18, 0] },
      how: "still",
      front: [VIGIL_RING, F, DOOR_Z],
      back: [-78.6, F, DOOR_Z],
      ask: { back: "Lay a hand on the wall" },
      seconds: 11,
      sound: "stone",
    },
    {
      id: "hollow",
      pos: [-77.05, F, (HOLLOW_WAY[2] + HOLLOW_WAY[3]) / 2],
      yaw: -Math.PI / 2,
      size: [1.8, 2.6, 0.3],
      look: { wall: WALL },
      move: { slide: [0, -2.58, 0] },
      how: "use",
      front: [-78.5, F, (HOLLOW_WAY[2] + HOLLOW_WAY[3]) / 2],
      back: [-75.6, F, (HOLLOW_WAY[2] + HOLLOW_WAY[3]) / 2],
      ask: { front: "Scratch the little snake's chin", back: "Push the stone" },
      seconds: 9,
      sound: "stone",
    },
  ];

  // ---- Down and up without the stairs ----
  // A pad on the front lawn, as far as the passage; one inside, back up.
  const color = "#1f7a3f";
  const teleporters: Teleporter[] = [
    { pos: PAD, to: [-61, F + 1, DOOR_Z - 0.2], yaw: Math.PI / 2, color },
    { pos: [COMMON[1] - 1.5, F + 0.05, -90.2], to: [PAD[0], 1, PAD[2] + 3], yaw: Math.PI, color },
  ];
  props.push({ kind: "model", name: "gateArch", pos: [PAD[0], 0, PAD[2]], yaw: 0, color });
  for (const s of [-1, 1]) kit.solid([PAD[0] + s * 1.82, 2.2, PAD[2]], [0.84, 4.4, 0.8]);

  const rooms = snakeRooms(boxes, props);
  const potions = potionsClassroom(boxes, props);
  rooms.labels.push(...potions.labels);
  rooms.lights.push(...potions.lights);
  rooms.labels.push({ pos: [PAD[0], 7.2, PAD[2]], title: "To the Slytherin Dungeons", subtitle: "The pad takes you to the passage. The wall is up to you.", color });
  return { stations: rooms.stations, labels: rooms.labels, lights: rooms.lights, teleporters, doors };
}
