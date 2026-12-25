// Everything under the castle: the larder corridor and the kitchens, the
// cider cellar, hidden stairs, and the tunnel out to the Thumping Willow.
//
// Rooms down here are holes in the earth (academyGrounds.ts cuts them) with
// stone walls inside.

import { CELLAR } from "./academyPlan.ts";
import { ANTE_STAIR } from "./academyHall.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop, Station } from "./types.ts";

const WALL = "#6c6889";
const FLOOR = "#57536f";
const STONE = "#8d8aa6";

const LINING = 0.4; // how thick the walls down here are

// A room down here: its inside, its ceiling, and the doorways in its walls.
type Side = "n" | "s" | "e" | "w";
type Room = { at: Rect; top: number; floor?: number; doors?: [side: Side, from: number, to: number, high: number][] };

export const CORRIDOR: Rect = [-45, -41.8, -67.6, -42];
export const LANDING: Rect = [-41.8, -30, -67.6, -64.6];
export const KITCHEN: Rect = [-80, -45.8, -61, -42];
export const CIDER: Rect = [-41, -34, -61.5, -42];
// The library's hidden stair comes down in the foot of Snakerins Tower.
export const LIBRARY_SHAFT: Rect = [-37.4, -32.6, -73.9, -69.1];
export const LIBRARY_WAY: Rect = [-36, -34.4, -69.1, -67.6];
// The stair behind the tapestry in the Great Hall, and its way to the kitchens.
export const TAPESTRY_SHAFT: Rect = [-97, -92.2, -62.9, -58.1];
export const TAPESTRY_WAY: Rect = [-92.2, -80, -61.3, -59.7];
// The tunnel: from the cider cellar, under Liondor Tower, out to the willow.
export const TUNNEL: Rect[] = [
  [-38.9, -36.3, -42, -17.7],
  [-71.3, -36.3, -20.3, -17.7],
  [-71.3, -68.7, -20.3, 4],
];
export const WILLOW = { x: -70, z: 6.4 }; // the shaft up into the hollow tree
export const WILLOW_SHAFT: Rect = [-70.9, -69.1, 4, 5.8];
const TUNNEL_TOP = 2.7; // its height

const grow = ([a, b, c, d]: Rect, by = LINING): Rect => [a - by, b + by, c - by, d + by];

// For academyGrounds.ts: where the earth is open to the sky, and where it's dug out below.
export const OPEN: Rect[] = [ANTE_STAIR, WILLOW_SHAFT, LIBRARY_SHAFT, TAPESTRY_SHAFT];
export const UNDER: Rect[] = [CORRIDOR, LANDING, KITCHEN, CIDER, LIBRARY_WAY, TAPESTRY_WAY, ...TUNNEL, ANTE_STAIR, WILLOW_SHAFT, LIBRARY_SHAFT, TAPESTRY_SHAFT].map((r) => grow(r));

export function cellars(boxes: Box[], _props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[] } {
  const m = new Mason(boxes);
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const F = CELLAR;

  const room = ({ at: [x0, x1, z0, z1], top, floor = F, doors = [] }: Room, wall = WALL, ground = FLOOR) => {
    const L = LINING;
    m.box(x0 - L, x1 + L, floor - 0.4, floor, z0 - L, z1 + L, ground);
    m.box(x0 - L, x1 + L, top, Math.min(-1, top + 0.5), z0 - L, z1 + L, wall);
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
    m.box(x0 - LINING, x0, F, 0, z0, z1, WALL);
    m.box(x1, x1 + LINING, F, 0, z0, z1, WALL);
    m.box(x0 - LINING, x1 + LINING, F, -1, z1, z1 + LINING, WALL);
    m.box(x0, x1, F - 0.4, F, z0, z1, FLOOR);
  }
  room({ at: LANDING, top: -2.2, doors: [["s", -33.2, -30, 4.4], ["w", -67.4, -64.8, 3.2], ["n", -36, -34.4, 2.3]] });
  room({ at: CORRIDOR, top: -2.6, doors: [["e", -67.4, -64.8, 3.2], ["w", -52.5, -50.5, 2.6], ["e", -53.5, -50.5, 2.9]] });
  room({ at: KITCHEN, top: -1.2, doors: [["e", -52.5, -50.5, 2.6], ["w", -61, -59.7, 2.3]] });
  room({ at: CIDER, top: -2.2, doors: [["w", -53.5, -50.5, 2.9], ["s", -38.9, -36.3, 2.5]] });

  // ---- The tunnel ----
  const [t1, t2, t3] = TUNNEL;
  const rock = "#7f4330";
  room({ at: t1, top: F + TUNNEL_TOP, doors: [["n", -38.9, -36.3, 2.5], ["w", -20.3, -17.7, TUNNEL_TOP]] }, rock, rock);
  room({ at: [t2[0], t2[1] - 2.6 - LINING * 2, t2[2], t2[3]], top: F + TUNNEL_TOP, doors: [["e", -20.3, -17.7, TUNNEL_TOP], ["s", -71.3, -68.7, TUNNEL_TOP]] }, rock, rock);
  room({ at: [t3[0], t3[1], t2[3] + LINING * 2, t3[3]], top: F + TUNNEL_TOP, doors: [["n", -71.3, -68.7, TUNNEL_TOP], ["s", -70.9, -69.1, TUNNEL_TOP]] }, rock, rock);

  for (const [x, z] of [[-36, -66], [-43.4, -60], [-43.4, -46], [-37.5, -52], [-55, -51.5], [-70, -51.5], [-37.6, -30], [-55, -19], [-70, -6]]) lights.push({ pos: [x, F + 2.4, z], color: "#ffb36a", intensity: 16, distance: 13 });
  return { stations, labels, lights };
}
