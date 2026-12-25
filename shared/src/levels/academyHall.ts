// The Great Hall, and the Hourglass Hall you reach it through.
//
// From the Hall of Trials a doorway in the west wall leads into the Hourglass
// Hall, a tall room in the gap between two house towers: the four houses'
// great hourglasses stand there. A stair climbs to a bridge across it (the
// Portrait Gallery on one side, the Great Hall's gallery on the other), and
// another goes down under that one to the cellars (academyCellars.ts). What's
// in both halls is in academyHallRooms.ts.

import { ANTE, ANTE_BRIDGE, HALL, L1 } from "./academyPlan.ts";
import { hallRooms } from "./academyHallRooms.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop, Station } from "./types.ts";

const WALL = "#857f99";
const STONE = "#8d8aa6";
const STONE_LIGHT = "#a5a2bb";
const CARPET = "#8c2a3c";
const GOLD = "#e8c547";

// The hole in the floor for the stairs down.
export const ANTE_STAIR: Rect = [-33.2, ANTE.x1, -64.6, -55.2];

export function greatHall(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const H = HALL;
  const A = ANTE;
  const [n, s] = [H.z - H.half, H.z + H.half]; // the inside of its long walls
  const west = H.x0 - H.wall;

  // ---- The Hourglass Hall ----
  m.slab(0, 0.04, A.x0 - 0.6, A.x1 + 0.6, A.z0, A.z1, STONE, [ANTE_STAIR]); // (on through the doorways)
  for (const [z0, z1] of [[A.z1 - 0.6, A.z1], [A.z0, A.z0 + 0.6]]) m.box(A.x0 - 0.6, A.x1, 0, H.eaves, z0, z1, WALL); // in front of the towers
  m.box(A.x0, A.x1, 14.6, H.eaves, A.z0, A.z1, WALL); // the ceiling
  // The wall it shares with the Great Hall: the great doors, and over them
  // the way from the bridge onto the gallery.
  m.wallZ(H.x1, A.x0, A.z0, A.z1, 0, H.eaves, WALL, [
    [H.z - 2.5, H.z + 2.5, 0, 6.2],
    [-54.1, -51.5, L1, L1 + 3.2],
  ]);
  // The stairs up, along the main building's wall, onto the bridge...
  const top = ANTE_BRIDGE.z0;
  m.steps(-31.7, -64, 0, 1, top + 64, 3.4, 0.04, L1, 27, STONE, 0.5);
  // ...the wall under them, and the stairs down behind it.
  const rise = (L1 - 0.04) / (top + 64);
  for (let i = 0; i < 9; i++) {
    const z = -64 + (i + 0.5) * 1.05;
    const h = (z - 0.525 + 64) * rise - 0.35;
    if (h > 0.2) m.box(-33.4, -33.2, 0, h, z - 0.525, z + 0.525, WALL);
  }
  m.slab(L1 - 0.4, L1, A.x0, A.x1, ANTE_BRIDGE.z0, ANTE_BRIDGE.z1, STONE);
  kit.rail(A.x0, ANTE_BRIDGE.z1 - 0.13, A.x1, ANTE_BRIDGE.z1 - 0.13, L1);
  kit.rail(A.x0, ANTE_BRIDGE.z0 + 0.13, -33.4, ANTE_BRIDGE.z0 + 0.13, L1);

  // ---- The Great Hall ----
  m.slab(0, 0.04, H.x0, H.x1, n, s, STONE);
  // Its long walls: a door out onto the terrace on the south side.
  m.wallX(s, s + H.wall, west, A.x0, 0, H.eaves, WALL, [[-46.4, -43.8, 0, 3.6]]);
  m.wallX(n - H.wall, n, west, A.x0, 0, H.eaves, WALL);
  // The west end, behind the high table: a little door in it, behind a tapestry.
  m.wallZ(west, H.x0, n, s, 0, H.eaves, WALL, [[H.z - 9.8, H.z - 8.2, H.daisHigh, H.daisHigh + 2.4]]);
  // (It hangs far enough out that it never sways into the wall.)
  props.push({ kind: "banner", name: "tapestry", pos: [H.x0 + 0.17, H.daisHigh + 3.55, H.z - 9], yaw: Math.PI / 2, size: [2.8, 3.5] });
  // The dais: three steps up to where the teachers sit.
  for (let i = 0; i < 3; i++) m.box(H.x0, H.dais + (2 - i) * 0.4, 0, (H.daisHigh * (i + 1)) / 3, n, s, i === 2 ? STONE_LIGHT : STONE);
  // The gallery over the doors.
  m.slab(L1 - 0.4, L1, H.gallery, H.x1, n, s, STONE);
  kit.rail(H.gallery + 0.13, s, H.gallery + 0.13, n, L1);
  for (const z of [-9.2, -3.2, 3.2, 9.2]) kit.pier("pierLow", H.gallery + 0.6, 0, H.z + z, 7.2);
  // The roof, and the gables at its ends.
  const slope = Math.atan2(H.ridge - H.eaves, H.half + H.wall);
  const long = Math.hypot(H.ridge - H.eaves, H.half + H.wall) + 0.5;
  for (const side of [-1, 1]) {
    boxes.push({ pos: [(west + A.x0) / 2, (H.eaves + H.ridge) / 2, H.z + (side * (H.half + H.wall)) / 2], size: [A.x0 - west, 0.4, long], color: "#3b2a6b", rot: [side * slope, 0, 0] });
  }
  for (const x of [west + 0.4, H.x1 + 0.3]) {
    for (let i = 0; i < 9; i++) {
      const y = H.eaves + ((H.ridge - H.eaves) * i) / 9;
      const w = (H.half + H.wall) * (1 - (i + 0.5) / 9);
      m.box(x - 0.3, x + 0.3, y, y + (H.ridge - H.eaves) / 9, H.z - w, H.z + w, WALL);
    }
  }
  m.box(H.dais + 0.8, H.x1, 0.03, 0.07, H.z - 1.3, H.z + 1.3, CARPET);
  for (const z of [-1.2, 1.2]) m.box(H.dais + 0.8, H.x1, 0.05, 0.075, H.z + z - 0.04, H.z + z + 0.04, GOLD);

  // (The light of all the candles.)
  for (const x of [-83, -70, -57]) lights.push({ pos: [x, 9, H.z], color: "#ffcf94", intensity: 46, distance: 30 });
  lights.push({ pos: [-44.8, 5, H.z], color: "#ffcf94", intensity: 14, distance: 14 }, { pos: [-49, 17, H.z], color: "#ffcf94", intensity: 30, distance: 24 }, { pos: [-36, 8, -45], color: "#ffd7a0", intensity: 34, distance: 22 }, { pos: [-37.5, 8, -60], color: "#ffd7a0", intensity: 26, distance: 20 });
  const rooms = hallRooms(boxes, props);
  stations.push(...rooms.stations);
  labels.push(...rooms.labels);
  return { stations, labels, lights };
}
