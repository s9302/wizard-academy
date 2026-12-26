// What's right under the castle (the dungeons are deeper: academySnake.ts): the larder corridor and the kitchens, the
// cider cellar, hidden stairs, and the tunnel out to the Thumping Willow
// (where another one begins, to the Shrieking Shack: academyShack.ts).
//
// Rooms down here are holes in the earth (academyGrounds.ts cuts them) with
// stone walls inside. What's in them is in academyCellarRooms.ts.

import { cellarRooms } from "./academyCellarRooms.ts";
import { ELVES, ELVES_DOOR, ELVES_TOP, elvesRoom } from "./academyElves.ts";
import { CELLAR, HALL, L1, MAIN } from "./academyPlan.ts";
import { ANTE_STAIR } from "./academyHall.ts";
import { DEEP_STAIR } from "./academySnake.ts";
import { BRANCH } from "./academyShack.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Door, Label, Ladder, PointLightDef, Prop, Station } from "./types.ts";

const WALL = "#6c6889";
const FLOOR = "#57536f";
const STONE = "#8d8aa6";
const TOWER = "#857f99";
const ROCK = "#6b5a4c";

const LINING = 0.4; // how thick the walls down here are

// A room down here: its inside, its ceiling, and the doorways in its walls.
type Side = "n" | "s" | "e" | "w";
type Room = { at: Rect; top: number; floor?: number; doors?: [side: Side, from: number, to: number, high: number][] };

export const CORRIDOR: Rect = [-45, -41.8, -67.6, -42];
export const LANDING: Rect = [-41.8, -30, -67.6, -64.6];
export const KITCHEN: Rect = [-80, -45.8, -61, -42];
export const CIDER: Rect = [-41, -34, -61.5, -42];
// The library's hidden stair comes down in the foot of the Owlery's tower.
export const LIBRARY_SHAFT: Rect = [-37.4, -32.6, -73.9, -69.1];
export const LIBRARY_WAY: Rect = [-36, -34.4, -69.1, -67.6];
export const LIBRARY_DOOR = { z: -71.6, wide: 2 }; // the bookcase, in the library's west wall
// The stair behind the tapestry in the Great Hall, and its way to the kitchens.
export const TAPESTRY_SHAFT: Rect = [-97, -92.2, -62.9, -58.1];
export const TAPESTRY_WAY: Rect = [-92.2, -80, -61.3, -59.7];
// The tunnel: from the cider cellar, under Gryffindor Tower, out to the willow.
export const TUNNEL: Rect[] = [
  [-38.9, -36.3, -42, -17.7],
  [-71.3, -36.3, -20.3, -17.7],
  [-71.3, -68.7, -20.3, 4 - LINING],
];
// The hollow tree: its middle, how wide the hollow is, and the tree.
export const WILLOW = { x: -70, z: 6.05, hollow: 2.05, trunk: 2.8, door: 2.9 };
export const WILLOW_SHAFT: Rect = [-70.9, -69.1, 4, 5.8]; // up into it
const TUNNEL_TOP = 2.7; // its height

const grow = ([a, b, c, d]: Rect, by = LINING): Rect => [a - by, b + by, c - by, d + by];

// For academyGrounds.ts: where the earth is open to the sky, and where it's dug out below.
export const OPEN: Rect[] = [ANTE_STAIR, WILLOW_SHAFT, LIBRARY_SHAFT, TAPESTRY_SHAFT];
export const UNDER: Rect[] = [CORRIDOR, LANDING, KITCHEN, ELVES, CIDER, LIBRARY_WAY, TAPESTRY_WAY, ...TUNNEL, ANTE_STAIR, WILLOW_SHAFT, LIBRARY_SHAFT, TAPESTRY_SHAFT, DEEP_STAIR].map((r) => grow(r));

export function cellars(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; doors: Door[]; ladders: Ladder[] } {
  const m = new Mason(boxes);
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const F = CELLAR;
  const L = LINING;

  const room = ({ at: [x0, x1, z0, z1], top, floor = F, doors = [] }: Room, wall = WALL, ground = FLOOR) => {
    m.box(x0 - L, x1 + L, floor - 0.4, floor, z0 - L, z1 + L, ground);
    m.box(x0 - L, x1 + L, top, Math.min(-1, top + 0.5), z0 - L, z1 + L, wall);
    walls({ at: [x0, x1, z0, z1], top, floor, doors }, wall);
  };
  const walls = ({ at: [x0, x1, z0, z1], top, floor = F, doors = [] }: Room, wall = WALL) => {
    const holes = (side: Side): Rect[] => doors.filter((d) => d[0] === side).map(([, a, b, h]) => [a, b, floor, floor + h]);
    m.wallX(z0 - L, z0, x0 - L, x1 + L, floor, top, wall, holes("n"));
    m.wallX(z1, z1 + L, x0 - L, x1 + L, floor, top, wall, holes("s"));
    m.wallZ(x0 - L, x0, z0, z1, floor, top, wall, holes("w"));
    m.wallZ(x1, x1 + L, z0, z1, floor, top, wall, holes("e"));
  };

  // ---- Down the stairs, and along the larder corridor ----
  {
    const [x0, x1, z0, z1] = ANTE_STAIR;
    m.steps((x0 + x1) / 2, z1, 0, -1, z1 - z0, x1 - x0, 0.04, F, 24, STONE, 0.5);
    m.box(x0 - L, x0, F, 0, z0, z1, WALL);
    m.box(x1, x1 + L, F, 0, z0, z1, WALL);
    m.box(x0 - L, x1 + L, F, -1, z1, z1 + L, WALL);
    m.box(x0, x1, F - 0.4, F, z0, z1, FLOOR);
  }
  // Where a shaft comes up through the lawn, a stone lip hides the turf.
  // (Not in the willow: you'd bump your head on it, climbing out.)
  for (const [x0, x1, z0, z1] of [ANTE_STAIR, LIBRARY_SHAFT, TAPESTRY_SHAFT]) {
    const t = 0.05;
    for (const [a, b, c, d] of [[x0, x0 + t, z0, z1], [x1 - t, x1, z0, z1], [x0 + t, x1 - t, z0, z0 + t], [x0 + t, x1 - t, z1 - t, z1]]) m.box(a, b, -1.75, 0, c, d, WALL);
  }
  room({ at: LANDING, top: -2.2, doors: [["s", -33.2, -30, 4.4], ["w", -67.4, -64.8, 3.2], ["n", -36, -34.4, 2.3]] });
  room({ at: CORRIDOR, top: -2.6, doors: [["n", DEEP_STAIR[0], DEEP_STAIR[1], 3], ["e", -67.4, -64.8, 3.2], ["w", -52.5, -50.5, 2.6], ["e", -53.5, -50.5, 2.9]] });
  room({ at: KITCHEN, top: -1.2, doors: [["e", -52.5, -50.5, 2.6], ["w", -61, -59.7, 2.3], ["s", ...ELVES_DOOR]] });
  room({ at: ELVES, top: ELVES_TOP, doors: [["n", ...ELVES_DOOR]] });
  room({ at: CIDER, top: -2.2, doors: [["w", -53.5, -50.5, 2.9], ["s", -38.9, -36.3, 2.5]] });

  // ---- The library's hidden stair ----
  // Up inside the foot of the Owlery's tower (academyHouses.ts leaves room for
  // it), and out behind a bookcase.
  {
    const [x0, x1, z0, z1] = LIBRARY_SHAFT;
    m.box(x0 - L, x1 + L, F - 0.4, F, z0 - L, z1 + L, FLOOR);
    walls({ at: LIBRARY_SHAFT, top: 0, doors: [["s", LIBRARY_WAY[0], LIBRARY_WAY[1], 2.3]] });
    way(LIBRARY_WAY, "z");
    const [cx, cz, half] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2];
    m.spiral(cx, cz, half, 1.4, F, L1, 0, 10, 6, STONE, TOWER);
    // At the top, along to the bookcase.
    m.box(x1 - 1.4, x1, L1 - 0.4, L1, z0 + 1.4, z1, STONE);
    m.box(x1, -MAIN.half, L1 - 0.4, L1, LIBRARY_DOOR.z - 0.9, LIBRARY_DOOR.z + 0.9, STONE);
    for (const y of [F + 3, F + 7.5, F + 12]) lights.push({ pos: [cx + 1.7, y, cz + 1.7], color: "#ffb36a", intensity: 8, distance: 8 });
    lights.push({ pos: [cx + 1.8, L1 + 2, cz], color: "#ffb36a", intensity: 8, distance: 8 });
  }

  // ---- The stair behind the tapestry ----
  {
    const [x0, x1, z0, z1] = TAPESTRY_SHAFT;
    m.box(x0 - L, x1 + L, F - 0.4, F, z0 - L, z1 + L, FLOOR);
    walls({ at: TAPESTRY_SHAFT, top: 0, doors: [["e", TAPESTRY_WAY[2], TAPESTRY_WAY[3], 2.3]] });
    way(TAPESTRY_WAY, "x");
    const [cx, cz, half] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2];
    const top = HALL.daisHigh;
    m.spiral(cx, cz, half, 1.4, F, top, 3, 7, 6, STONE, TOWER);
    m.box(x1 - 1.4, x1, top - 0.4, top, z0 + 1.4, z1, STONE); // before the tapestry
    // A little room over it, in the foot of the turret at the hall's corner.
    const roof = top + 3.2;
    const hall = HALL.x0 - HALL.wall;
    m.wallX(z0 - 0.3, z0, x0 - 0.3, hall, 0, roof, TOWER);
    m.wallX(z1, z1 + 0.3, x0 - 0.3, hall, 0, roof, TOWER);
    m.wallZ(x0 - 0.3, x0, z0, z1, 0, roof, TOWER);
    m.box(x0 - 0.3, hall, roof, roof + 0.4, z0 - 0.3, z1 + 0.3, TOWER);
    m.box(x1, HALL.x0, 0, top, TAPESTRY_WAY[2] - 0.3, TAPESTRY_WAY[3] + 0.3, STONE); // the sill
    for (const y of [F + 3, -0.6, top + 2.2]) lights.push({ pos: [cx + 1.7, y, cz + 1.4], color: "#ffb36a", intensity: 8, distance: 8 });
  }

  // ---- The tunnel ----
  const [t1, t2, t3] = TUNNEL;
  // (Its near end is the cider cellar's own wall.)
  room({ at: [t1[0], t1[1], t1[2] + L, t1[3]], top: F + TUNNEL_TOP, doors: [["n", t1[0] - L, t1[1] + L, TUNNEL_TOP], ["w", -20.3, -17.7, TUNNEL_TOP]] }, ROCK, ROCK);
  room({ at: [t2[0], t2[1] - 2.6 - L * 2, t2[2], t2[3]], top: F + TUNNEL_TOP, doors: [["e", -20.3, -17.7, TUNNEL_TOP], ["s", -71.3, -68.7, TUNNEL_TOP]] }, ROCK, ROCK);
  room({ at: [t3[0], t3[1], t2[3] + L * 2, t3[3]], top: F + TUNNEL_TOP, doors: [["n", -71.3, -68.7, TUNNEL_TOP], ["w", BRANCH[0], BRANCH[1], TUNNEL_TOP], ["s", WILLOW_SHAFT[0], WILLOW_SHAFT[1], TUNNEL_TOP]] }, ROCK, ROCK);

  // ---- Up into the Thumping Willow ----
  // A ladder up the shaft, and you're standing in a hollow tree.
  const W = WILLOW;
  const ladders: Ladder[] = [{ pos: [W.x, F, WILLOW_SHAFT[3]], height: -F, yaw: Math.PI, width: 1 }];
  {
    const [x0, x1, z0, z1] = WILLOW_SHAFT;
    m.box(x0 - L, x1 + L, F - 0.4, F, z0, z1 + L, ROCK);
    m.wallX(z1, z1 + L, x0 - L, x1 + L, F, 0, ROCK);
    m.wallZ(x0 - L, x0, z0, z1, F, 0, ROCK);
    m.wallZ(x1, x1 + L, z0, z1, F, 0, ROCK);
    m.box(x0 - L, x1 + L, F + TUNNEL_TOP, 0, z0 - L, z0, ROCK); // over the way in from the tunnel
    // The tree: a ring of wood with a gap in it, solid higher up.
    const n = 12;
    for (let i = 1; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      const r = (W.hollow + W.trunk) / 2;
      boxes.push({ pos: [W.x + Math.sin(a) * r, 1.6, W.z + Math.cos(a) * r], size: [2 * W.trunk * Math.tan(Math.PI / n), 3.2, W.trunk - W.hollow], color: "#6b4a30", rot: [0, a, 0], invisible: true });
    }
    for (const a of [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) boxes.push({ pos: [W.x, 5, W.z], size: [2.2, 3.6, 4.6], color: "#6b4a30", rot: [0, a, 0], invisible: true });
    lights.push({ pos: [W.x, 2.2, W.z], color: "#9adf7a", intensity: 6, distance: 6 });
  }

  // ---- Its secret doors ----
  const doors: Door[] = [
    {
      id: "library",
      pos: [-MAIN.half + 0.9, L1, LIBRARY_DOOR.z],
      yaw: Math.PI / 2,
      size: [LIBRARY_DOOR.wide, 5.2, 0.6],
      look: { model: "bookcase2", stretch: [1, 5.2 / 4.4, 0.6 / 0.58] },
      move: { hinge: "right", turn: 1.5 },
      how: "use",
      front: [-MAIN.half + 2, L1, LIBRARY_DOOR.z],
      back: [-MAIN.half - 0.8, L1, LIBRARY_DOOR.z],
      ask: { front: "Pull the crooked book", back: "Push the bookcase" },
      seconds: 8,
      sound: "wood",
    },
    {
      id: "pear",
      pos: [CORRIDOR[0] - 0.08, F, -51.5],
      yaw: Math.PI / 2,
      size: [2, 2.6, 0.12],
      look: { painting: "fruit|" },
      move: { hinge: "left", turn: 1.8 },
      how: "use",
      front: [CORRIDOR[0] + 1.1, F, -51.5],
      back: [KITCHEN[1] - 0.5, F, -51.5],
      ask: { front: "Tickle the pear", back: "Push the painting" },
      seconds: 8,
      sound: "wood",
    },
    {
      id: "barrel",
      pos: [-37.6, F, CIDER[3] - 0.95],
      yaw: Math.PI,
      size: [2.5, 2.55, 0.2],
      look: { model: "barrelLid" },
      move: { hinge: "left", turn: 1.7 },
      how: "use",
      front: [-37.6, F, CIDER[3] - 2.2],
      back: [-37.6, F, CIDER[3] + 0.4],
      ask: { front: "Knock on the empty barrel", back: "Push the lid" },
      seconds: 8,
      sound: "wood",
    },
    {
      id: "willow",
      pos: [W.x, 0, W.z + (W.hollow + W.trunk) / 2],
      yaw: 0,
      size: [1.5, W.door, 0.6],
      look: { model: "willowDoor" },
      move: { hinge: "left", turn: 1.7 },
      how: "use",
      front: [W.x, 0, W.z + W.trunk + 1],
      back: [W.x, 0, W.z + 0.9],
      ask: { front: "Press the knot on the trunk", back: "Push the bark aside" },
      seconds: 8,
      sound: "wood",
    },
  ];

  for (const [x, z] of [[-36, -66], [-43.4, -60], [-43.4, -46], [-37.5, -56.5], [-37.5, -46.5]]) lights.push({ pos: [x, F + 2.6, z], color: "#ffb36a", intensity: 15, distance: 12 });
  for (const [x, z] of [[-37.6, -30.6], [-55, -19.2], [-69.8, -5.4]]) lights.push({ pos: [x, F + 1.9, z], color: "#ffb36a", intensity: 9, distance: 11 });
  const rooms = cellarRooms(boxes, props, { corridor: CORRIDOR, landing: LANDING, kitchen: KITCHEN, cider: CIDER, tunnel: TUNNEL });
  const elves = elvesRoom(boxes, props);
  labels.push(...rooms.labels, ...elves.labels);
  lights.push(...rooms.lights, ...elves.lights);
  return { stations, labels, lights, doors, ladders };

  // A narrow way between two rooms' walls: its floor, sides and ceiling.
  function way([x0, x1, z0, z1]: Rect, along: "x" | "z"): void {
    const top = F + 2.3;
    // (Under its walls too, or there'd be a crack to see through. The rooms'
    // own floors reach in from both ends.)
    if (along === "z") m.box(x0 - L, x1 + L, F - 0.4, F, z0 + L, z1 - L, FLOOR);
    else m.box(x0 + L, x1 - L, F - 0.4, F, z0 - L, z1 + L, FLOOR);
    m.box(along === "z" ? x0 - L : x0, along === "z" ? x1 + L : x1, top, top + 0.5, along === "x" ? z0 - L : z0, along === "x" ? z1 + L : z1, WALL);
    if (along === "z") for (const [a, b] of [[x0 - L, x0], [x1, x1 + L]]) m.box(a, b, F, top, z0, z1, WALL);
    else for (const [a, b] of [[z0 - L, z0], [z1, z1 + L]]) m.box(x0, x1, F, top, a, b, WALL);
  }
}
