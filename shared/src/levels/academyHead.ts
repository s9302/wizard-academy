// The Headmaster's tower, at the corner of the Cloister. A stone gargoyle in
// the walk blocks the foot of a winding stair, and moves for a password
// (server/src/rooms/DoorKeeper.ts). At the top, a round office full of silver
// things that whirr, with a glass case on the wall and a bird by the desk.

import type { Vec3 } from "../protocol.ts";
import { HEAD } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Door, Label, PointLightDef, Prop, Station } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const WALL = "#857f99";
const STONE = "#8d8aa6";
const SIDES = 16;
const SIDE = (2 * Math.PI) / SIDES;
const F = HEAD.floor;
const PLUM = "#5a2a6e";

// The office's middle, and for the timetables: the chair behind the desk.
export const OFFICE: [number, number] = [HEAD.x, HEAD.z - HEAD.off];
export const HEAD_CHAIR: Vec3 = [OFFICE[0], F + 0.3, OFFICE[1] - 4.6];

export function headTower(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; doors: Door[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const lights: PointLightDef[] = [];
  const labels: Label[] = [];
  const [cx, cz] = OFFICE;
  // A flat piece of a round wall (or floor), `a` round from the south by way of the east.
  const around = (x: number, z: number, a: number, r: number, y0: number, y1: number, wide: number, deep: number, color: string, extra: Partial<Box> = {}) =>
    boxes.push({ pos: [x + Math.sin(a) * r, (y0 + y1) / 2, z + Math.cos(a) * r], size: [wide, y1 - y0, deep], color, rot: [0, a, 0], ...extra });
  const drum = (x: number, z: number, r: number, y0: number, y1: number, color: string, sides: number, extra: Partial<Box> = {}) => {
    for (let i = 0; i < sides / 2; i++) boxes.push({ pos: [x, (y0 + y1) / 2 - (i % 2) * 0.002, z], size: [2 * r * Math.tan(Math.PI / sides), y1 - y0, 2 * r], color, rot: [0, (i * 2 * Math.PI) / sides, 0], ...extra });
  };
  const hidden = { invisible: true };

  // ---- The shaft ----
  const chord = (r: number) => 2 * r * Math.tan(Math.PI / SIDES);
  const inner = HEAD.r - HEAD.wall;
  kit.put("headTower", HEAD.x, 0, HEAD.z);
  drum(HEAD.x, HEAD.z, HEAD.r - 0.02, 0, 0.04, STONE, SIDES);
  for (let i = 0; i < SIDES; i++) around(HEAD.x, HEAD.z, i * SIDE, HEAD.r - HEAD.wall / 2, i === 4 ? 3.1 : 0, F - 0.4, chord(HEAD.r) + 0.01, HEAD.wall, WALL);
  // (Where it swells out to carry the office: the model shows it.)
  for (const [t, y0, y1] of [[0.3, 17.4, 19], [0.7, 19, 20.6], [1, 20.6, 22]]) {
    const r = HEAD.r + t * HEAD.off;
    for (let i = 0; i < SIDES; i++) around(HEAD.x, HEAD.z - HEAD.off * t, i * SIDE, r - 0.25, y0, y1, chord(r), 0.5, WALL, hidden);
  }
  // Steps fanning out from a post, three times round and a bit.
  {
    const n = 73;
    const from = Math.PI / 2 + 0.35;
    const step = (6 * Math.PI + 1.31 - from) / n;
    for (let i = 0; i < n; i++) {
      const y = 0.04 + ((F - 0.04) * (i + 1)) / n;
      around(HEAD.x, HEAD.z, from + (i + 0.5) * step, inner / 2 + 0.05, y - 0.32, y, 2 * inner * Math.tan(step / 2) + 0.12, inner - 0.1, STONE);
      if (i % 9 === 4 && y < F - 3) {
        const a = Math.round((from + (i + 0.5) * step) / SIDE) * SIDE;
        props.push({ kind: "sconce", pos: [HEAD.x + Math.sin(a) * (inner - 0.1), y + 2.2, HEAD.z + Math.cos(a) * (inner - 0.1)], yaw: a + Math.PI, light: false });
      }
    }
    boxes.push({ pos: [HEAD.x, F / 2 - 0.2, HEAD.z], size: [0.6, F - 0.4, 0.6], color: "#a5a2bb" });
    for (const [y, a] of [[2.6, 1.6], [8, 3.4], [13.4, 5], [18.6, 0.6]]) lights.push({ pos: [HEAD.x + Math.sin(a) * 2.2, y, HEAD.z + Math.cos(a) * 2.2], color: "#ffb878", intensity: 14, distance: 9 });
  }

  // ---- The office ----
  const r = HEAD.office;
  const wall = HEAD.wall;
  const inside = r - wall;
  const well: Rect = [HEAD.x - 2.8, HEAD.x + 4.2, 1.6, 4.8];
  // Its floor, in strips from wall to wall (a round one, near enough), open
  // where the stair comes up.
  const strips = 20;
  for (let i = 0; i < strips; i++) {
    const [z0, z1] = [cz - r + (i * 2 * r) / strips, cz - r + ((i + 1) * 2 * r) / strips].map((z) => Math.round(z * 1000) / 1000);
    const far = Math.max(Math.abs(z0 - cz), Math.abs(z1 - cz));
    const half = Math.sqrt(Math.max(0.6, (r - 0.3) ** 2 - Math.max(0, far - 0.3) ** 2));
    m.slab(F - 0.4, F, cx - half, cx + half, z0, z1, "#7a5236", [well]);
  }
  for (let i = 0; i < SIDES; i++) {
    const a = i * SIDE;
    const mid = r - wall / 2;
    const open = WINDOWS.includes(i);
    const piece = (y0: number, y1: number, extra: Partial<Box> = {}) => around(cx, cz, a, mid, y0, y1, chord(r) + 0.01, wall, WALL, extra);
    if (open) {
      piece(F - 0.4, F + 1);
      piece(F + 1, F + 4, { clear: true });
      piece(F + 4, F + HEAD.high);
    } else piece(F - 0.4, F + HEAD.high);
  }
  drum(cx, cz, r - 0.1, F + HEAD.high + 2.4, F + HEAD.high + 2.8, WALL, SIDES, hidden);
  for (const [rr, y0, y1] of [[7.4, 8.4, 9.6], [6, 9.6, 12], [4.2, 12, 16], [2.4, 16, 21], [0.9, 21, 28]]) {
    if (rr > 6.5) for (let i = 0; i < SIDES; i++) around(cx, cz, i * SIDE, rr, F + y0, F + y1, chord(rr + 0.3), 0.6, WALL, hidden);
    else drum(cx, cz, rr, F + y0 + (rr > 5 ? 1.6 : 0), F + y1, WALL, 8, hidden);
  }
  kit.in("ravenDome", cx, F + 6.2, cz, 0, { stretch: [0.92, 0.85, 0.92] });
  // Railings round the stairs.
  kit.rail(well[0], well[2] - 0.12, HEAD.x + 1.5, well[2] - 0.12, F);
  kit.rail(well[0] - 0.12, 4.2, well[0] - 0.12, well[2], F);
  kit.rail(well[1] + 0.12, well[2], well[1] + 0.12, 3.2, F);
  // The half where the desk is stands a step or two higher.
  const half = (z: number) => Math.sqrt(Math.max(0, (inside + 0.2) ** 2 - (z - cz) ** 2));
  const dais = -4.6; // z of its edge
  for (let i = 0; i < 6; i++) {
    const [z0, z1] = [cz - inside - 0.1 + (i * (dais - cz + inside + 0.1)) / 6, cz - inside - 0.1 + ((i + 1) * (dais - cz + inside + 0.1)) / 6];
    const w = half(z0 + (z1 - z0) * 0.3);
    m.box(cx - w, cx + w, F, F + 0.3, z0, z1, "#6a4630");
  }
  m.box(cx - half(dais + 0.4), cx + half(dais + 0.4), F, F + 0.15, dais, dais + 0.4, "#6a4630");

  // The walls: windows, books, and everybody who had the job before.
  const spot = (a: number, out: number, across = 0): [number, number] => [cx + Math.sin(a) * out + Math.cos(a) * across, cz + Math.cos(a) * out - Math.sin(a) * across];
  const wide = chord(inside);
  const high = (z: number) => (z < dais ? 0.3 : 0);
  let sitter = 0;
  for (let i = 0; i < SIDES; i++) {
    const a = i * SIDE;
    const [p, q] = [spot(a, inside, wide / 2), spot(a, inside, -wide / 2)];
    const [wx, wz] = spot(a, r - wall / 2);
    const [mx, mz] = spot(a, inside);
    const up = high(mz);
    const back = a + Math.PI;
    if (WINDOWS.includes(i)) {
      kit.row("wainscot", 2, p[0], p[1], q[0], q[1], F + up, [(1 - up) / 1.3, 1], { inside: true });
      kit.put("ravenWindow", wx, F + 1, wz, a, { stretch: [0.88, 1, 1], color: "#c9a04a" });
      const [tx, tz] = spot(a, inside - 0.09);
      props.push({ kind: "portrait", pos: [tx, F + 5.05, tz], yaw: back, size: [0.85, 1.1], inside: true, name: String((sitter++ * 5 + 3) % 24) });
      continue;
    }
    kit.wall(p[0], p[1], q[0], q[1], F + up, F + 6.1, "#7a5a86", 1.2);
    const books = [2, 3, 13, 14].includes(i);
    if (books) {
      const [bx, bz] = spot(a, inside - 0.3);
      kit.books(bx, bz, 2.6, back, F + up, 3.2, 0.5, { inside: true });
    }
    for (const [across, y] of books ? [[-0.65, 4.4], [0.65, 4.7]] : [[-0.7, 2.6], [0.68, 2.9], [-0.62, 4.3], [0.7, 4.7]]) {
      if (i === 4 && y < 4) continue; // (the sword)
      const [tx, tz] = spot(a, inside - 0.09, across);
      props.push({ kind: "portrait", pos: [tx, F + y, tz], yaw: back, size: [0.95, 1.2], inside: true, name: String((sitter++ * 5 + 3) % 24) });
    }
  }
  {
    const [sx, sz] = spot(4 * SIDE, inside - 0.05);
    kit.in("swordCase", sx, F + 2.4, sz, W, { scale: 1.15 });
    lights.push({ pos: [sx - 1.4, F + 3, sz], color: "#dfe8ff", intensity: 7, distance: 4.5 });
  }

  // The desk, the chair behind it, two in front.
  const D = F + 0.3;
  kit.in("desk", cx, D, -6.1, S, { stretch: [0.85, 0.9, 0.8], color: "#8a2a3c" });
  kit.solid([cx, D + 0.43, -6.1], [3.5, 0.86, 1.4]);
  kit.in("deskSet", cx - 0.3, D + 0.9, -6.1, S, { scale: 0.9, color: "#c9a04a" });
  kit.in("goldThrone", cx, D, HEAD_CHAIR[2] - 0.1, S, { scale: 0.8 });
  kit.solid([cx, D + 0.25, HEAD_CHAIR[2]], [0.9, 0.5, 0.7]);
  kit.solid([cx, D + 0.9, HEAD_CHAIR[2] - 0.38], [0.9, 1.8, 0.16]);
  for (const s of [-1, 1]) kit.armchair(cx + s * 1.3, F, -3.1, N - s * 0.25, "#6a2a5a");
  kit.in("starCarpet", cx, F + 0.012, -1.6, 0, { scale: 0.52 });
  // Fawkes, by the desk.
  props.push({ kind: "phoenix", pos: [cx + 3, D, -6.6], yaw: -0.5 });
  kit.solid([cx + 3, D + 0.8, -6.6], [0.6, 1.6, 0.6]);
  // The silver instruments. Nobody else knows what they're for.
  for (const [x, z, y, k] of [[cx - 3.1, -6.4, D, 1], [cx - 4.4, -5.4, D, 2], [cx + 4.5, -5.3, D, 3], [cx - 5.4, -1.2, F, 3], [cx + 5.3, -4, F, 1]]) {
    kit.in(`gadget${k}`, x, y, z, x * 2);
    kit.solid([x, y + 0.7, z], [0.7, 1.4, 0.7]);
  }
  // The Pensieve.
  kit.in("basin", cx - 4.6, F, -3.4, E);
  kit.solid([cx - 4.6, F + 0.55, -3.4], [1.3, 1.1, 1.3]);
  lights.push({ pos: [cx - 4.4, F + 1.9, -3.4], color: "#b8e0ff", intensity: 8, distance: 4.5 });
  kit.in("telescope", cx + 4.9, F, -1.4, W, { scale: 0.9 });
  kit.solid([cx + 4.9, F + 0.8, -1.4], [0.8, 1.6, 0.8]);
  props.push({ kind: "chandelier", pos: [cx, F + 9.4, cz], size: [1.1, 3.4], light: false, inside: true });
  lights.push({ pos: [cx, F + 4.6, cz], color: "#ffd8a0", intensity: 34, distance: 14 }, { pos: [cx, F + 3, -7.4], color: "#ffd8a0", intensity: 11, distance: 7 });
  for (const s of [-1, 1]) props.push({ kind: "candle", pos: [cx + s * 1.5, D + 0.9, -6.3], scale: 1.1 });

  const stations: Station[] = [
    { id: "headmaster", kind: "tablet", pos: [cx + 1.6, F, -4.4], label: "Look at what's on the desk", tablet: "headmaster" },
    { id: "pensieve", kind: "tablet", pos: [cx - 3.6, F, -2.6], label: "Look into the Pensieve", tablet: "pensieve" },
  ];
  labels.push({ pos: [51, 4.15, HEAD.z], yaw: E, title: "The Headmaster's Office", subtitle: "The gargoyle would like the password", color: "#ffcf6a", near: 9, width: 2.6 });

  // ---- The gargoyle ----
  const doors: Door[] = [
    {
      id: "gargoyle",
      pos: [50.6, 0.04, HEAD.z],
      yaw: E,
      size: [2.5, 2.9, 1],
      look: { model: "gargoyle", stretch: [0.7, 1.05, 0.8] },
      move: { slide: [0, -3.1, 0] },
      how: "password",
      front: [52.3, 0.04, HEAD.z],
      back: [48.9, 0.04, HEAD.z],
      ask: { front: "Say something to the gargoyle", back: "Ask the gargoyle to move" },
      seconds: 14,
      sound: "stone",
    },
  ];
  kit.put("doorway3", 49.7, 0, HEAD.z, E, { stretch: [1.9 / 3, 3.2 / 3.4, 1.5], color: PLUM });
  return { stations, labels, lights, doors };
}
const WINDOWS = [5, 6, 7, 8, 9, 10, 11];
