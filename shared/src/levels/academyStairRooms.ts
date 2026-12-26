// What's in the Grand Staircase and the East Range, and what they look like
// from outside. (Walls, floors and the flights themselves: academyStairs.ts.)
//
// The staircase's walls are covered in portraits, floor to ceiling, and they
// watch you go by. The East Range has the infirmary, the Charms classroom,
// and a room that isn't there.

import { BATHS, BRIDGE, L1, L2, L3, RANGE, SCHOOL, STAIRS } from "./academyPlan.ts";
import { NOWHERE } from "./academySecrets.ts";
import type { Vec3 } from "../protocol.ts";
import { Furnisher } from "./furnish.ts";
import type { Rect } from "./mason.ts";
import type { Box, Label, Prop } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const PLUM = "#4a2a9e";
const RED = "#8c2a3c";
const BEAM = "#4e3322";

// A wall as you look at it from the room: a point u along the world's x or z,
// at a height, a little way out.
type Wall = { at: (u: number, y: number, out?: number) => Vec3; yaw: number };
const facing = (yaw: number, line: number): Wall => ({
  yaw,
  at: (u, y, out = 0) => (yaw === S ? [u, y, line + out] : yaw === N ? [u, y, line - out] : yaw === E ? [line + out, y, u] : [line - out, y, u]),
});

// Hangs portraits all over a piece of wall, the way old houses do: every
// size, close together, never touching, and clear of what else is there
// (keep). It throws frames at the wall at random, big ones first, and keeps
// the ones that land on a free spot.
function hangPortraits(props: Prop[], wall: Wall, [u0, u1, y0, y1]: Rect, keep: Rect[], seed: number, most: number): void {
  let r = seed;
  const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const taken = keep.map((k): Rect => [k[0] - 0.12, k[1] + 0.12, k[2] - 0.12, k[3] + 0.12]);
  let hung = 0;
  for (const [w, tries, share] of [[1.5, 12, 0.12], [1.15, 40, 0.4], [0.9, 90, 0.75], [0.72, 130, 1]] as const) {
    const [a, b] = [w / 2 + 0.17, (w * 1.3) / 2 + 0.17];
    for (let i = 0; i < tries && hung < most * share; i++) {
      const [u, y] = [u0 + a + rand() * (u1 - u0 - 2 * a), y0 + b + rand() * (y1 - y0 - 2 * b)];
      if (taken.some((t) => u + a > t[0] && u - a < t[1] && y + b > t[2] && y - b < t[3])) continue;
      taken.push([u - a, u + a, y - b, y + b]);
      props.push({ kind: "portrait", pos: wall.at(u, y, 0.1), yaw: wall.yaw, size: [w, w * 1.3], inside: true });
      hung++;
    }
  }
}

export function stairRooms(boxes: Box[], props: Prop[]): { labels: Label[] } {
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const T = STAIRS;
  const [x0, x1, z0, z1] = [T.x - T.half, T.x + T.half, T.z - T.half, T.z + T.half];
  const inner = T.half - T.wall;
  const doorN = BRIDGE.x;
  const floorBox = (a: number, b: number, c: number, d: number, y: number, color: string) => boxes.push({ pos: [(a + b) / 2, y + 0.006, (c + d) / 2], size: [b - a, 0.012, d - c], color });

  // ---- The tower's outside ----
  kit.put("stairRoof", T.x, 0, T.z);
  for (const [y, h, w] of [[45, 4, 21.6], [48.5, 3.4, 17.6], [51.8, 3.4, 13.6], [55.6, 4.4, 9.4], [60, 4.4, 6], [66, 8, 3.2], [73, 6, 1.4]]) kit.solid([T.x, y, T.z], [w, h, w]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.solid([T.x + sx * (T.half - 0.1), 44.5, T.z + sz * (T.half - 0.1)], [3, 13, 3]);
  // Windows, on every side that isn't against the rest of the castle: outside
  // a lit one, inside stained glass.
  const south = facing(S, z1);
  const east = facing(E, x1);
  const north = facing(N, z0);
  const west = facing(W, x0);
  const outer = (wall: Wall, name: string, u: number, y: number) => {
    const [x, , z] = wall.at(u, y);
    kit.put(name, x, y, z, wall.yaw);
  };
  // (The Bath Wing hides the rest of the lower two storeys' south side.)
  const SOUTH: [number, number][] = [[36.4, L1], [36.4, L2], [42, L2], [47.6, L2]];
  for (const [x, y] of SOUTH) outer(south, "window3", x, y + 1.5);
  const HIGH: [Wall, Wall, number[]][] = [
    [south, facing(N, z1 - T.wall), [34.6, 49.4]],
    [north, facing(S, z0 + T.wall), [34.6, 42]],
    [east, facing(W, x1 - T.wall), [-33, -45]],
    [west, facing(E, x0 + T.wall), [-33, -45]],
  ];
  for (const [out, in_, spots] of HIGH) {
    for (const u of spots) {
      outer(out, "hallWindow", u, L3 + 2.4);
      const [x, , z] = in_.at(u, 0);
      kit.in("hallWindowIn", x, L3 + 2.4, z, in_.yaw);
    }
  }
  // The great clock, for the whole plaza to see.
  props.push({ kind: "clock", pos: [T.x, 32.4, z1], yaw: S });
  kit.solid([T.x, 32.4, z1 + 0.2], [7.6, 7.6, 0.4]);

  // ---- Its walls inside: doorways, portraits everywhere else ----
  const walls: { wall: Wall; from: number; to: number; doors: Rect[]; glass: [number, number][] }[] = [
    { wall: facing(N, z1 - T.wall), from: x0 + 1, to: x1 - 1, doors: [[32.6, 35.4, 0, 3.8], ...[0, L1].map((y): Rect => [BATHS.door - 1.2, BATHS.door + 1.2, y, y + 3.2])], glass: SOUTH },
    { wall: facing(W, x1 - T.wall), from: z0 + 1, to: z1 - 1, doors: [0, L1, L2].map((y): Rect => [T.z - 1.5, T.z + 1.5, y, y + 3.8]), glass: [] },
    { wall: facing(S, z0 + T.wall), from: x0 + 1, to: x1 - 1, doors: [[doorN - 1.4, doorN + 1.4, 0, 3.6], [T.x - 1.4, T.x + 1.4, L1, L1 + 3.6], [T.x - 1.4, T.x + 1.4, L2, L2 + 3.6], [doorN - 1.4, doorN + 1.4, L3, L3 + 3.8]], glass: [] },
    { wall: facing(E, x0 + T.wall), from: z0 + 1, to: z1 - 1, doors: [[T.z - 2.1, T.z + 2.1, 0, 5.2], [-31.4, -29, L1, L1 + 3.2]], glass: [] },
  ];
  walls.forEach(({ wall, from, to, doors, glass }, k) => {
    for (const [a, b, y, top] of doors) {
      const [x, , z] = wall.at((a + b) / 2, y, -T.wall / 2);
      const wide = b - a > 3.5;
      kit.in(wide ? "doorway4" : "doorway3", x, y, z, wall.yaw, { stretch: [(b - a) / (wide ? 4 : 3), (top - y) / 3.4, wide ? 2.6 : 1.7], color: PLUM });
    }
    for (const [u, y] of glass) {
      const [x, , z] = wall.at(u, y);
      kit.glass(x, y + 1.6, z, wall.yaw, 2.4);
    }
    const keep: Rect[] = [...doors.map(([a, b, y, t]): Rect => [a - 0.45, b + 0.45, y, t + 0.5]), ...doors.map(([a, b, , t]): Rect => [(a + b) / 2 - 1.65, (a + b) / 2 + 1.65, t + 0.5, t + 1.8]), // (their names)
      ...glass.map(([u, y]): Rect => [u - 1.5, u + 1.5, y + 1.2, y + 5.9])];
    for (const u of [T.x, T.z].slice(k % 2, (k % 2) + 1)) keep.push([u - 6.6, u - 5.6, 3, 4.2], [u + 5.6, u + 6.6, 3, 4.2]); // (sconces)
    [0, L1, L2].forEach((y, i) => hangPortraits(props, wall, [from + 0.3, to - 0.3, y + 1.15, y + 6.7], keep, 4000 + k * 97 + i * 13, 22));
    const high: Rect[] = HIGH.find(([, w]) => w.yaw === wall.yaw)![2].map((u) => [u - 2.2, u + 2.2, L3 + 1.9, 40]);
    hangPortraits(props, wall, [from + 0.3, to - 0.3, L3 + 1.15, L3 + 8.4], [...keep, ...high], 4700 + k * 31, 20);
    // Sconces, a pair on every storey.
    for (const y of [0, L1, L2, L3]) {
      for (const d of [-6.1, 6.1]) {
        const u = (k % 2 ? T.z : T.x) + d;
        const spot = wall.at(u, y + 3.5, 0.12);
        if (!keep.some((r) => u > r[0] && u < r[1] && y + 3.5 > r[2] && y + 3.5 < r[3] && r[1] - r[0] > 1.1)) props.push({ kind: "sconce", pos: spot, yaw: wall.yaw, light: false });
      }
    }
  });

  // ---- Its floors ----
  const hole = inner - T.ring;
  kit.in("starCarpet", T.x, 0.04, T.z, 0, { scale: 1.12 });
  for (const y of [L1, L2, L3]) {
    // A runner round the gallery, and beams under it.
    const [a, b] = [hole + 0.95, inner - 0.75];
    const c = y === L2 ? "#1f4f6e" : y === L1 ? RED : PLUM;
    floorBox(T.x - b, T.x + b, T.z + a, T.z + b, y, c);
    floorBox(T.x - b, T.x + b, T.z - b, T.z - a, y, c);
    floorBox(T.x - b, T.x - a, T.z - a, T.z + a, y, c);
    floorBox(T.x + a, T.x + b, T.z - a, T.z + a, y, c);
    for (let i = -3; i <= 3; i++) {
      for (const s of [-1, 1]) {
        const mid = hole + T.ring / 2;
        boxes.push({ pos: [T.x + i * 3.1, y - 0.62, T.z + s * mid], size: [0.26, 0.26, T.ring], color: BEAM }, { pos: [T.x + s * mid, y - 0.62, T.z + i * 2.2], size: [T.ring, 0.26, 0.26], color: BEAM });
      }
    }
  }
  // Something in every corner.
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  [0, L1, L2, L3].forEach((y, i) => {
    corners.forEach(([sx, sz], j) => {
      const [x, z] = [T.x + sx * (inner - 0.85), T.z + sz * (inner - 0.85)];
      const yaw = Math.atan2(-sx, -sz);
      const what = (i + j) % 4;
      if (i === 1 && j === 0) return; // (the way to the Portrait Gallery)
      if (what === 0) {
        props.push({ kind: "armor", pos: [x, y, z], yaw, color: [RED, "#1f4f9e", "#2f7d4f", "#d9a520"][j] });
        kit.solid([x, y + 1, z], [0.7, 2, 0.7]);
      } else if (what === 1) kit.potted(x, y, z, 0.85);
      else if (what === 2) {
        kit.in("statue", x, y, z, yaw, { scale: 0.7 });
        kit.solid([x, y + 1.5, z], [1.2, 3, 1.2]);
      } else {
        kit.in("candelabra", x, y, z);
        kit.solid([x, y + 0.8, z], [0.4, 1.6, 0.4]);
      }
    });
  });
  props.push({ kind: "floatingCandles", pos: [T.x, L3 + 6, T.z], size: [15, 15], scale: 8 });
  labels.push(
    { pos: [x0 + 2.4, 6.4, T.z], title: "The Grand Staircase", subtitle: "The stairs like to change", color: "#ffd25a", near: 22 },
    { pos: [doorN, L3 + 4.9, z0 + 1.7], title: "The High Bridge", subtitle: "To Ravenclaw Tower", color: "#5a8fe0", near: 16 },
    { pos: [BATHS.door, 4.3, z1 - 2.9], title: "Washroom", subtitle: "Now wash your hands", color: "#9adfe0", near: 10, width: 2.8 },
    { pos: [BATHS.door, L1 + 4.3, z1 - 2.9], title: "Prefects' Bathroom", subtitle: "The password is \"Pine fresh\". Everybody knows.", color: "#ffd98a", near: 10, width: 2.8 },
    { pos: [doorN, 4.7, z0 + 1.7], title: "The Infirmary", subtitle: "Quiet, please", color: "#e8e4dc", near: 13 },
    { pos: [T.x, L1 + 4.7, z0 + 1.7], title: "East Range", subtitle: "Charms · Classrooms", color: "#ff8fb8", near: 13 },
    { pos: [T.x, L2 + 4.7, z0 + 1.7], title: "East Range", subtitle: "Nothing to see here", color: "#9a93b0", near: 13 },
  );

  // ---- The East Range, outside ----
  const R = RANGE;
  const back = facing(N, R.z0);
  for (const y of [0, L1, L2]) {
    for (const x of [42.8, ...(y ? [48.2] : [])]) outer(back, "window3", x, y + 1.5); // (Hufflepuff's tower hides the rest)
  }
  kit.row("plinth", 4, R.x1, R.z0, 49.6, R.z0, 0);
  kit.row("plinth", 4, 46.8, R.z0, R.x0, R.z0, 0);
  for (const y of [L1, L2, L3]) {
    kit.row("string", 4, R.x1, R.z0, R.x0, R.z0, y - 0.3);
  }
  kit.put("buttress", 45.5, 0, R.z0, N);
  kit.solid([45.5, 7, R.z0 - 0.8], [1.24, 14, 1.6]);
  kit.put("doorway3", doorN, 0, R.z0 + 0.4, N, { stretch: [2.6 / 3, 1, 1.4], color: PLUM });
  // The roof walk: a coping on its walls, somewhere to sit, plants.
  kit.row("coping", 2.5, R.x0 + 0.25, R.z0, R.x0 + 0.25, R.z1, L3 + 1.1, [0.6, 0.6]);
  for (const [a, b] of [[R.z0, SCHOOL.ways.range - 1.6], [SCHOOL.ways.range + 1.6, R.z1]]) kit.row("coping", 2.5, R.x1 - 0.25, a, R.x1 - 0.25, b, L3 + 1.1, [0.6, 0.6]);
  kit.row("coping", 2.5, R.x0, R.z0 + 0.25, BRIDGE.x - BRIDGE.half, R.z0 + 0.25, L3 + 1.1, [0.6, 0.6]);
  kit.row("coping", 2.5, BRIDGE.x + BRIDGE.half, R.z0 + 0.25, R.x1, R.z0 + 0.25, L3 + 1.1, [0.6, 0.6]);
  for (const x of [34, 41]) {
    kit.put("bench", x, L3, -52.2, S);
    kit.solid([x, L3 + 0.25, -52.2], [2, 0.5, 0.7]);
  }
  kit.put("telescope", 33, L3, -63.4, 2.4);
  kit.solid([33, L3 + 0.8, -63.4], [0.6, 1.6, 0.6]);
  for (const [x, z] of [[31.6, -52.2], [44.6, -52.2], [44.8, -64.4], [52.4, -64.4], [52.4, -56]]) kit.potted(x, L3, z, 0.95);
  for (const x of [doorN - 2.6, doorN + 2.6]) props.push({ kind: "lamp", pos: [x, L3, -64.6] });

  // ---- The bridge ----
  const B = BRIDGE;
  for (const s of [-1, 1]) kit.row("coping", 2.5, B.x + s * B.half, B.z1, B.x + s * B.half, B.z0, L3 + 1.1, [0.52, 0.52]);
  for (const z of [-71, -81, -91]) for (const s of [-1, 1]) props.push({ kind: "lamp", pos: [B.x + s * 1.55, L3, z] });
  // Its two piers, with great arches between them.
  const spans: [number, number][] = [[-66, -74.8], [-77.2, -84.8], [-87.2, -94.3]];
  for (const [a, b] of spans) for (const s of [-1, 1]) kit.put("bayArch", B.x + s * 1.62, L3 - 4.15, (a + b) / 2, E, { stretch: [(a - b) / 5.6, 1.55, 1.4] });
  for (const z of [-76, -86]) {
    for (const y of [0, L1, L2]) {
      // (All the way round: each side runs on past the corner a little.)
      const [a, b] = [1.55, 1.35];
      const up = y ? y - 0.4 : 0.4;
      kit.row("string", 4, B.x - a, z + 1.2, B.x + a, z + 1.2, up, [1, 0.8]);
      kit.row("string", 4, B.x + a, z - 1.2, B.x - a, z - 1.2, up, [1, 0.8]);
      kit.row("string", 4, B.x + 1.4, z + b, B.x + 1.4, z - b, up, [1, 0.8]);
      kit.row("string", 4, B.x - 1.4, z - b, B.x - 1.4, z + b, up, [1, 0.8]);
    }
  }

  rooms(kit, boxes, props, labels);
  return { labels };
}

// ---- The East Range's rooms ----
function rooms(kit: Furnisher, boxes: Box[], props: Prop[], labels: Label[]): void {
  const R = RANGE;
  const [x0, x1, z0, z1] = [R.x0 + 0.6, R.x1 - 0.8, R.z0 + 0.8, R.z1];
  const doorN = BRIDGE.x;
  const SLAB = 0.5;

  // The infirmary: two rows of beds, screens between them.
  {
    const top = L1 - SLAB;
    const paint = "#b9c4b8";
    kit.wall(x0, z0, x1, z0, 0.04, top, paint, 1.2, [[doorN - 1.35 - x0, doorN + 1.35 - x0, 3.5]]);
    kit.wall(x1, z0, x1, z1, 0.04, top, paint);
    kit.wall(x1, z1, x0, z1, 0.04, top, paint, 1.2, [[x1 - doorN - 1.45, x1 - doorN + 1.45, 3.7]]);
    kit.wall(x0, z1, x0, z0, 0.04, top, paint);
    for (const [i, x] of [32.4, 35.4, 38.4, 41.4, 44.4].entries()) {
      // (A cot's head is toward -x as it's made: turn it to the wall.)
      kit.in("cot", x, 0.04, z0 + 1.15, W, { color: "#8fb0c0" });
      kit.in("cot", x, 0.04, z1 - 1.15, E, { color: "#8fb0c0" });
      for (const z of [z0 + 1.15, z1 - 1.15]) kit.solid([x, 0.3, z], [0.95, 0.6, 2]);
      if (i < 4) {
        kit.in("screen", x + 1.5, 0.04, z0 + 1.2, E);
        kit.solid([x + 1.5, 0.95, z0 + 1.2], [0.12, 1.9, 2]);
        if (i % 2) {
          kit.in("screen", x + 1.5, 0.04, z1 - 1.2, E);
          kit.solid([x + 1.5, 0.95, z1 - 1.2], [0.12, 1.9, 2]);
        }
      }
      for (const z of [z0 + 0.35, z1 - 0.35]) {
        kit.table(x + 0.8, 0.04, z, 0.5, 0.45, 0.7);
        if ((i + (z < -58 ? 0 : 1)) % 2) props.push({ kind: "candle", pos: [x + 0.8, 0.74, z], scale: 1 });
      }
    }
    for (const x of [38, 42.8]) kit.glass(x, 1.6, z0, S, 2);
    for (const z of [-58.5, -63]) kit.glass(x1, 1.6, z, W, 2);
    // The matron's corner: her desk, and shelves of things that taste awful.
    kit.in("desk", 51.2, 0.04, -57.2, W, { stretch: [0.62, 1, 0.7], color: "#3a5a4a" });
    kit.solid([51.2, 0.5, -57.2], [1.15, 1, 2.4]);
    kit.chair(52.4, 0.04, -57.2, W, "#5a8a7a");
    props.push({ kind: "candle", pos: [51.3, 1.06, -58.1], scale: 1.2 });
    kit.in("potionShelf", x1, 0.04, -60.7, W);
    kit.in("potionShelf", x1, 0.04, -54.2, W);
    for (const z of [-60.7, -54.2]) kit.solid([x1 - 0.25, 1.8, z], [0.5, 3.6, 2.6]);
    kit.rug(39, 0.04, -58.4, 11, 2.6, "#5f8f9a");
    kit.potted(x0 + 0.7, 0.04, -58.2, 0.8);
    for (const x of [35.5, 42.5]) props.push({ kind: "chandelier", pos: [x, top, -58.2], size: [1.2, 2.3], light: false, inside: true });
  }

  // First floor: the corridor, and the Charms classroom.
  {
    const [y, top] = [L1, L2 - SLAB];
    const paint = "#a88fa8";
    kit.wall(x0, -55.2, x1, -55.2, y, top, paint, 1.2, [[42 - 1.35 - x0, 42 + 1.35 - x0, 3.3]]);
    kit.wall(x1, z1, 33.4, z1, y, top, paint, 1.2, [[x1 - 43.45, x1 - 40.55, 3.7]]);
    kit.rug(42, y, -53.1, 20, 1.8, "#7a3a5a");
    for (const [x, w, name] of [[35.2, 2.4, "seascape|The lake, in one of its moods"], [47.6, 2.4, "dragon|Not to be woken"]] as [number, number, string][]) props.push({ kind: "painting", pos: [x, y + 3, -55.1], yaw: S, size: [w, 1.7], name, inside: true });
    for (const x of [38.6, 45.4]) props.push({ kind: "sconce", pos: [x, y + 2.9, -55.08], yaw: S, light: false });
    kit.in("doorway3", R.x1 - 0.4, y, SCHOOL.ways.range, W, { stretch: [2.4 / 3, 3.2 / 3.4, 1.4], color: "#ff8fb8" });
    kit.put("doorway3", 42, y, -55.4, S, { stretch: [2.6 / 3, 3.2 / 3.4, 0.8], color: "#ff8fb8", inside: true });

    // The classroom: desks in three rows that rise toward the back wall.
    const plum = "#8f86ad";
    kit.wall(x0, z0, x1, z0, y, top, plum, 1.2);
    kit.wall(x1, z0, x1, -55.6, y, top, plum, 1.2);
    kit.wall(x1, -55.6, x0, -55.6, y, top, plum, 1.2, [[x1 - 42 - 1.35, x1 - 42 + 1.35, 3.3]]);
    kit.wall(x0, -55.6, x0, z0, y, top, plum, 1.2);
    // (The teacher's end is to the west.)
    props.push({ kind: "painting", pos: [x0 + 0.09, y + 2.5, -60.4], yaw: E, size: [4.4, 2.4], name: "blackboard:charms", inside: true });
    kit.in("desk", 33.2, y, -60.4, E, { stretch: [0.7, 1, 0.7], color: "#5a3a7a" });
    kit.solid([33.2, y + 0.5, -60.4], [1.15, 1, 2.8]);
    kit.in("bellJar", 33.2, y + 1.02, -61.2, 0, { scale: 1.3 });
    kit.in("openBook", 33.2, y + 1.02, -60, W, { color: "#8a4ab0" });
    for (let i = 0; i < 6; i++) kit.in("rug", 34.6, y + 0.02 + i * 0.075, -57.6, i * 0.5, { stretch: [0.17, 7, 0.2], color: ["#b0486a", "#4a6ab0", "#b08a3a"][i % 3] }); // (a pile of cushions, to stand on)
    for (let r = 0; r < 3; r++) {
      const x = 38.6 + r * 4.2;
      const h = r * 0.3;
      if (r) boxes.push({ pos: [(x - 1.7 + x1) / 2, y + h - 0.15, (z0 - 57.3) / 2], size: [x1 - x + 1.7, 0.3, -57.3 - z0], color: "#7a5236" });
      for (const z of [-59.1, -62.9]) {
        kit.table(x, y + h, z, 0.95, 3, 0.82);
        for (const d of [-0.9, 0.9]) {
          kit.chair(x + 1.05, y + h, z + d, W, "#8a4ab0");
          if ((r + (d > 0 ? 1 : 0) + (z < -60 ? 1 : 0)) % 2) kit.in("bellJar", x, y + h + 0.82, z + d);
          else kit.in("openBook", x, y + h + 0.82, z + d, E, { color: "#4a6ab0" });
        }
        props.push({ kind: "candle", pos: [x + 0.1, y + h + 0.82, z], scale: 1 });
      }
    }
    for (const x of [33.2, 38, 42.8, 48.2]) kit.glass(x, y + 1.9, z0, S, 2.1);
    for (const x of [36.6, 47.4]) kit.books(x, -55.9, 4, N, y, 3.6, 0.55, { inside: true });
    for (const x of [37, 45.6]) props.push({ kind: "chandelier", pos: [x, top, -60.4], size: [1.3, 1.9], light: false, inside: true });
    labels.push({ pos: [42, y + 4.6, -57.4], title: "Charms", subtitle: "Mind the feathers", color: "#ff8fb8", near: 11 });
  }

  // Second floor: a corridor with a long bare wall, and somebody's cat.
  {
    const [y, top] = [L2, L3 - SLAB];
    kit.rug(42, y, -52.4, 20, 1.6, "#3f5a4a");
    kit.wall(x1, z1, x0, z1, y, top, "#8f9a86", 1.2, [[x1 - 43.45, x1 - 40.55, 3.7]]);
    for (const x of [34.6, 49.4]) {
      kit.in("bench", x, y, -51.7, N);
      kit.solid([x, y + 0.25, -51.7], [2, 0.5, 0.7]);
      props.push({ kind: "painting", pos: [x, y + 3, -51.1], yaw: N, size: [2.2, 1.6], name: x < 40 ? "night|A dance lesson for trolls" : "landscape|A view of nothing in particular", inside: true });
    }
    props.push({ kind: "globe", pos: [47, y, -54.6] });
    kit.solid([47, y + 0.8, -54.6], [0.9, 1.6, 0.9]);
    kit.in("doorway3", R.x1 - 0.4, y, SCHOOL.ways.range, W, { stretch: [2.4 / 3, 3.2 / 3.4, 1.4], color: PLUM });
  }

  // The room that isn't there: everything anyone ever hid, in heaps.
  {
    const [a, b, c, d] = NOWHERE;
    const y = L2;
    const heaps: [number, number, number, number, number][] = [
      // which, x, z, yaw, how big
      [1, 34.4, -64, S, 1.05], [2, 38, -64.1, S, 1.2], [3, 45.8, -64.1, S, 1.1], [1, 49.6, -64, S, 1.25], [2, 52.1, -61.4, W, 1.15], [3, 52.2, -57.6, W, 1],
      [3, 37.4, -56.9, N, 1], [1, 33.2, -57, N, 0.9], [2, 47.4, -56.9, N, 1.05], [1, 38.6, -60.6, E, 0.9], [3, 46.4, -60.5, W, 0.95],
    ];
    for (const [k, x, z, yaw, s] of heaps) {
      kit.in(`junk${k}`, x, y, z, yaw, { scale: s, color: ["#7a3b9e", "#2f7d4f", "#8c2a3c"][k - 1] });
      const across = yaw === S || yaw === N;
      kit.solid([x, y + 1, z], across ? [2.9 * s, 2, 1.1 * s] : [1.1 * s, 2, 2.9 * s]);
    }
    for (const x of [36.4, 48]) kit.books(x, c + 0.3, 2, S, y, 4.4, 0.6, { inside: true });
    // (A pier, round the turret of the tower next door.)
    kit.solid([40.45, y + 3.55, c + 0.6], [2, 7.1, 1.2]);
    boxes.push({ pos: [40.45, y + 3.55, c + 0.6], size: [2, 7.1, 1.2], color: "#8d8aa6" }, { pos: [40.45, y + 0.3, c + 0.64], size: [2.16, 0.6, 1.28], color: "#a5a2bb" }, { pos: [40.45, y + 5.4, c + 0.64], size: [2.16, 0.3, 1.28], color: "#a5a2bb" });
    props.push({ kind: "sconce", pos: [40.45, y + 3.2, c + 1.21], yaw: S, light: false });
    props.push({ kind: "orrery", pos: [43.2, y + 0.85, -64.3] }, { kind: "candle", pos: [42.4, y + 0.85, -64.2], scale: 1.4 });
    kit.table(43, y, -64.3, 2.2, 1);
    kit.in("crown", 42, y, -61.4, S, { color: "#3a5a9e" });
    kit.solid([42, y + 0.75, -61.4], [0.85, 1.5, 0.85]);
    kit.rug(42, y, -59.6, 5, 3.4, "#5a2a5a");
    for (const [x, z] of [[a + 0.6, d - 0.5], [b - 0.6, c + 0.6]]) props.push({ kind: "torch", pos: [x, y, z], light: true });
    for (const x of [38.4, 45.6]) props.push({ kind: "chandelier", pos: [x, L3 - SLAB, -60.4], size: [1.5, 2.2], light: true, inside: true });
    props.push({ kind: "banner", pos: [b - 0.1, y + 6.4, -59.6], yaw: W, size: [1.6, 4], color: "#2e2b38" }, { kind: "painting", pos: [b - 0.1, y + 4.6, -63], yaw: W, size: [1.8, 1.4], name: "castle|A castle nobody has found yet", inside: true });
    kit.glass(33.2, y + 2, c, S, 2.1);
    props.push({ kind: "floatingCandles", pos: [42, y + 3.4, -60.2], size: [12, 6], scale: 2 });
    labels.push({ pos: [42, y + 4.2, -58], title: "The Room That Isn't There", subtitle: "Whatever you lost, it's probably here", color: "#c58fff", near: 12 });
  }
}
