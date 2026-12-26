// The Grand Staircase, and what it leads to: the East Range behind it, the
// roof walk on top of that, and the bridge over to Ravenclaw Tower.
//
// The staircase is a square tower with a hollow middle. On each storey a
// gallery runs round it, and between one storey and the next there's a single
// flight that won't stay put: every so often it swings round to another side
// (client/src/levels/movingStairs.ts). It's always up against one side or
// the other, so you can always go on; you just may come out somewhere else.
// What's in the rooms and on the walls is in academyStairRooms.ts.

import { BATHS, BRIDGE, L1, L2, L3, RANGE, SCHOOL, STAIRS } from "./academyPlan.ts";
import { stairRooms } from "./academyStairRooms.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Door, Label, MovingStair, PointLightDef, Prop, Station } from "./types.ts";

const WALL = "#857f99";
const STONE = "#8d8aa6";
const STONE_LIGHT = "#a5a2bb";

const FLOOR = 0.5; // how thick the floors are
const PIVOT = 1.7; // from the edge of the gallery to a flight's pivot

export function grandStairs(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; movingStairs: MovingStair[]; doors: Door[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const S = STAIRS;
  const [x0, x1, z0, z1] = [S.x - S.half, S.x + S.half, S.z - S.half, S.z + S.half];
  const W = S.wall;
  const inner = S.half - W;
  const hole = inner - S.ring; // half the hollow middle
  const VOID: Rect = [S.x - hole, S.x + hole, S.z - hole, S.z + hole];

  // ---- The tower ----
  const doorN = BRIDGE.x;
  m.wallX(z1 - W, z1, x0, x1, 0, S.top, WALL, [[32.6, 35.4, 0, 3.8], ...[0, L1].map((y): Rect => [BATHS.door - 1.2, BATHS.door + 1.2, y, y + 3.2])]); // (and to the Bath Wing)
  m.wallX(z0, z0 + W, x0, x1, 0, S.top, WALL, [
    [doorN - 1.4, doorN + 1.4, 0, 3.6],
    [S.x - 1.4, S.x + 1.4, L1, L1 + 3.6],
    [S.x - 1.4, S.x + 1.4, L2, L2 + 3.6],
    [doorN - 1.4, doorN + 1.4, L3, L3 + 3.8],
  ]);
  m.wallZ(x0, x0 + W, z0 + W, z1 - W, 0, S.top, WALL, [
    [S.z - 2.1, S.z + 2.1, 0, 5.2],
    [-31.4, -29, L1, L1 + 3.2],
  ]);
  m.wallZ(x1 - W, x1, z0 + W, z1 - W, 0, S.top, WALL, [0, L1, L2].map((y): Rect => [S.z - 1.5, S.z + 1.5, y, y + 3.8])); // (to the Schoolroom Wing)
  m.slab(0, 0.04, x0 - 0.6, x1, z0, z1, STONE); // (on through the doorways)
  m.box(x0, x1, S.top - 0.8, S.top, z0, z1, WALL);

  // ---- The galleries round the middle, and the flights between them ----
  // A flight's foot stands on a round landing in a corner of the hollow; its
  // far end swings a quarter turn between two sides.
  const movingStairs: MovingStair[] = [];
  // (Each one's foot is across from the last one's, clear of where that docks.)
  const corners: [number, number][] = [[1, 1], [-1, -1], [1, 1]];
  const pivot = hole - PIVOT;
  const reach = hole + pivot; // from the pivot to the far edge
  [L1, L2, L3].forEach((y, i) => {
    m.slab(y - FLOOR, y, x0 + W, x1 - W, z0 + W, z1 - W, STONE, [VOID]);
    const [sx, sz] = corners[i];
    movingStairs.push({
      id: `flight${i + 1}`,
      pos: [S.x + sx * pivot, y - L1, S.z + sz * pivot],
      rise: L1,
      reach,
      // The way it climbs: along x, toward the far side, or along z.
      yaws: [Math.atan2(-sx, 0), Math.atan2(0, -sz)],
      period: 22,
      shift: i * 7.5,
    });
    // Railings, open where flights arrive from below and where the next one leaves.
    const gaps: Rect[] = [];
    const dockA: [number, number] = [S.x - sx * hole, S.z + sz * pivot];
    const dockB: [number, number] = [S.x + sx * pivot, S.z - sz * hole];
    gaps.push([dockA[0] - 0.4, dockA[0] + 0.4, dockA[1] - 1.3, dockA[1] + 1.3], [dockB[0] - 1.3, dockB[0] + 1.3, dockB[1] - 0.4, dockB[1] + 0.4]);
    const up = corners[i + 1];
    if (up) {
      // The round landing the next flight turns on.
      const [px, pz] = [S.x + up[0] * pivot, S.z + up[1] * pivot];
      for (const a of [0, 1, 2, 3]) boxes.push({ pos: [px, y - FLOOR / 2, pz], size: [4, FLOOR, 1.66], color: STONE_LIGHT, rot: [0, (a * Math.PI) / 4, 0] });
      const [ex, ez] = [S.x + up[0] * hole, S.z + up[1] * hole];
      m.box(Math.min(px, ex), Math.max(px, ex), y - FLOOR, y, Math.min(pz, ez), Math.max(pz, ez), STONE_LIGHT);
      gaps.push([Math.min(px - up[0] * 1.2, ex + up[0]), Math.max(px - up[0] * 1.2, ex + up[0]), Math.min(pz - up[1] * 1.2, ez + up[1]), Math.max(pz - up[1] * 1.2, ez + up[1])]);
    }
    const o = hole + 0.13;
    for (const s of [-1, 1]) {
      let from = -o;
      const along = (axis: 0 | 1) => {
        // The gaps on this side, as stretches of it.
        const at = (axis ? S.z : S.x) + s * o;
        const cuts = gaps
          .filter((g) => (axis ? g[2] <= at && g[3] >= at : g[0] <= at && g[1] >= at))
          .map((g): [number, number] => (axis ? [g[0] - S.x, g[1] - S.x] : [g[2] - S.z, g[3] - S.z]))
          .sort((a, b) => a[0] - b[0]);
        from = -o;
        for (const [a, b] of [...cuts, [o, o] as [number, number]]) {
          if (a - from > 0.3) {
            if (axis) kit.rail(S.x + from, at, S.x + a, at, y);
            else kit.rail(at, S.z + from, at, S.z + a, y);
          }
          from = Math.max(from, b);
        }
      };
      along(0);
      along(1);
    }
  });
  // Four great piers carry the galleries' corners.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(S.x + sx * hole - 0.45 + sx * 0.6, S.x + sx * hole + 0.45 + sx * 0.6, 0, L3 - FLOOR, S.z + sz * hole - 0.45 + sz * 0.6, S.z + sz * hole + 0.45 + sz * 0.6, STONE_LIGHT);

  // ---- The East Range ----
  const R = RANGE;
  m.wallZ(R.x1 - 0.8, R.x1, R.z0, R.z1, 0, L3, WALL, [L1, L2].map((y): Rect => [SCHOOL.ways.range - 1.2, SCHOOL.ways.range + 1.2, y, y + 3.2]));
  m.wallX(R.z0, R.z0 + 0.8, R.x0, R.x1, 0, L3, WALL, [[doorN - 1.3, doorN + 1.3, 0, 3.4]]);
  m.wallZ(R.x0, R.x0 + 0.6, R.z0 + 0.8, R.z1, 0, L3, WALL, [[-54.3, -51.3, L1, L1 + 3.4]]);
  m.slab(0, 0.04, R.x0, R.x1, R.z0, R.z1, STONE);
  for (const y of [L1, L2, L3]) m.box(R.x0, R.x1, y - FLOOR, y, R.z0, R.z1, STONE);
  // Upstairs a corridor runs along the south side; the rooms are behind it.
  m.wallX(-55.6, -55.2, R.x0 + 0.6, R.x1 - 0.8, L1, L2 - FLOOR, WALL, [[S.x - 1.3, S.x + 1.3, L1, L1 + 3.2]]);
  m.wallX(-55.6, -55.2, R.x0 + 0.6, R.x1 - 0.8, L2, L3 - FLOOR, WALL, [[S.x - 1.3, S.x + 1.3, L2, L2 + 3.2]]);
  // On the second floor there's nothing in that wall at all. Unless you walk
  // past it three times, needing something badly.
  const doors: Door[] = [{
    id: "nowhere",
    pos: [S.x, L2, -55.4],
    yaw: 0,
    size: [2.6, 3.2, 0.36],
    look: { wall: WALL },
    move: { slide: [0, -3.25, 0] },
    how: "pace",
    front: [S.x, L2, -54.2],
    back: [S.x, L2, -56.8],
    ask: { back: "Ask the wall to let you out" },
    seconds: 20,
    sound: "stone",
  }];
  // The roof walk on top.
  m.box(R.x0, R.x0 + 0.5, L3, L3 + 1.1, R.z0, R.z1, WALL);
  m.wallZ(R.x1 - 0.5, R.x1, R.z0, R.z1, L3, L3 + 1.1, WALL, [[SCHOOL.ways.range - 1.6, SCHOOL.ways.range + 1.6, L3, L3 + 2]]); // (on to the astronomers' roof)
  m.wallX(R.z0, R.z0 + 0.5, R.x0, R.x1, L3, L3 + 1.1, WALL, [[BRIDGE.x - BRIDGE.half, BRIDGE.x + BRIDGE.half, L3, L3 + 2]]);

  // ---- The bridge ----
  const B = BRIDGE;
  m.box(B.x - B.half, B.x + B.half, L3 - 0.8, L3, B.z0, B.z1, STONE);
  for (const s of [-1, 1]) m.box(B.x + s * B.half - 0.2, B.x + s * B.half + 0.2, L3, L3 + 1.1, B.z0, B.z1, WALL);
  for (const z of [-76, -86]) m.box(B.x - 1.4, B.x + 1.4, 0, L3 - 0.8, z - 1.2, z + 1.2, WALL);

  for (const [y, k] of [[0, 1], [L1, 1], [L2, 1], [L3, 1.4]] as const) lights.push({ pos: [S.x, y + 5, S.z], color: "#ffd7a0", intensity: 60 * k, distance: 26 });
  for (const y of [0, L1, L2]) lights.push({ pos: [S.x, y + 4, -60], color: "#ffd7a0", intensity: 40, distance: 20 });
  for (const y of [L1, L2]) lights.push({ pos: [S.x, y + 4, -53.2], color: "#ffd7a0", intensity: 24, distance: 18 });
  labels.push(...stairRooms(boxes, props).labels);
  return { stations, labels, lights, movingStairs, doors };
}
