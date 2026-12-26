// The castle's bathrooms, and what's under one of them.
//
// The Bath Wing stands against the Grand Staircase's south side: a washroom
// on the ground floor, and over it the Prefects' bathroom, with a pool. The
// third bathroom is Moaning Myrtle's, on the second floor of the Schoolroom
// Wing (its fittings: academySchoolRooms.ts). Whisper to the snake on one of
// its taps, and the ring of sinks slides apart. Jump into the pipe, and you
// land in the tunnels under the castle. At their far end is the way into the
// Chamber of Secrets, which is a room of its own (chamber.ts).

import type { Vec3 } from "../protocol.ts";
import { BATHS, L1, L2, PIPES, SINKS, STAIRS } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import { type Box, type Door, type Label, type PointLightDef, type Portal, PORTAL_HEIGHT, PORTAL_STEP, type Prop, type Station, type Teleporter, type Zone } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const WALL = "#857f99";
const STONE = "#8d8aa6";
const SLAB = 0.5;

// ---- Fittings (Moaning Myrtle's has them too) ----

// A tiled floor. hole: the tile this is on is left out.
export function tileFloor(kit: Furnisher, x0: number, x1: number, z0: number, z1: number, y: number, name = "tiles", hole?: [number, number]): void {
  const [nx, nz] = [Math.round((x1 - x0) / 2), Math.round((z1 - z0) / 2)];
  const [w, d] = [(x1 - x0) / nx, (z1 - z0) / nz];
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const [x, z] = [x0 + (i + 0.5) * w, z0 + (k + 0.5) * d];
      if (hole && Math.abs(x - hole[0]) < w / 2 && Math.abs(z - hole[1]) < d / 2) continue;
      kit.in(name, x, y, z, 0, { stretch: [w / 2, 1, d / 2] });
    }
  }
}

// What's solid about a cubicle (1.3 m wide, 1.7 m deep; x, z: the middle of
// its back, at the wall). open: you can get in.
export function stallSolid(kit: Furnisher, x: number, y: number, z: number, yaw: number, open: boolean): void {
  const [s, c] = [Math.round(Math.sin(yaw)), Math.round(Math.cos(yaw))];
  const block = (across: number, out: number, w: number, h: number, d: number) => kit.solid([x + across * c + out * s, y + h / 2, z - across * s + out * c], [c ? w : d, h, c ? d : w]);
  if (!open) return block(0, 0.85, 1.3, 2.2, 1.7);
  block(-0.65, 0.85, 0.08, 2.2, 1.7);
  for (const side of [-1, 1]) block(side * 0.52, 1.67, 0.3, 2.2, 0.1);
  block(0, 0.42, 0.5, 0.75, 0.84); // the seat
}

// ---- The tunnels ----

const F = PIPES.floor;
const L = 0.4;
export const CHAMBER_ZONE: Zone = { min: [PIPES.x0, F - 1, PIPES.z0], max: [PIPES.x1 + 6, PIPES.top, PIPES.z1] }; // (for the map of secrets)
export const FAWKES: Vec3 = [-53, F + 0.05, -94.6]; // the pad beside his perch
const LANDING: Vec3 = [PIPES.x1 + 4.2, F + 1, PIPES.pipe]; // where the pipe drops you
const SINK_YAWS = [0, 1, 2, 3, 4, 5].map((i) => W + (i * Math.PI) / 3); // the snake's is the first: it faces the door

function tunnels(m: Mason, kit: Furnisher, props: Prop[], lights: PointLightDef[], labels: Label[]): { doors: Door[]; teleporters: Teleporter[]; portals: Portal[] } {
  const { x0, x1, z0, z1, top, mid, pipe } = PIPES;
  const ROCK = "#5d6b66";
  const FLOOR = "#4d5b56";
  const OLD = "#7f8f88";
  const light = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => lights.push({ pos: [x, y, z], color, intensity, distance });
  const low = F - 0.3;
  const back = x1 + 5.4; // the end of the pipe

  // ---- A long low hall, with black water down both sides ----
  m.box(x0 - L, x1 + L, low - 0.4, low, z0 - L, z1 + L, FLOOR);
  m.box(x0 - L, x1 + L, top, -8.42, z0 - L, z1 + L, ROCK);
  m.wallX(z0 - L, z0, x0 - L, x1 + L, low, top, ROCK);
  m.wallX(z1, z1 + L, x0 - L, x1 + L, low, top, ROCK);
  m.wallZ(x0 - L, x0, z0, z1, low, top, ROCK);
  m.wallZ(x1, x1 + L, z0, z1, low, top, ROCK, [[pipe - 0.95, pipe + 0.95, F, F + 2.45]]);
  m.box(x0, x0 + 4.6, low, F, z0, z1, OLD); // where it leads,
  m.box(x0 + 4.6, x1 - 8, low, F, mid - 2.6, mid + 2.6, OLD); // the way across,
  m.box(x1 - 8, x1, low, F, z0, z1, OLD); // and where you land
  // The last of the pipe. (Round to look at; what's solid is a square inside it.)
  for (const [a, b] of [[pipe - 1.4, pipe - 0.95], [pipe + 0.95, pipe + 1.4]]) kit.solid([(x1 + back) / 2 + 0.2, F + 1.2, (a + b) / 2], [back - x1, 2.6, b - a]);
  kit.solid([(x1 + back) / 2 + 0.2, F - 0.2, pipe], [back - x1, 0.4, 2.8]);
  kit.solid([(x1 + back) / 2 + 0.2, F + 2.7, pipe], [back - x1, 0.3, 2.8]);
  kit.solid([back + 0.1, F + 1.2, pipe], [0.4, 3, 2.8]);
  m.box(back - 0.05, back, F - 0.45, F + 2.75, pipe - 1.5, pipe + 1.5, "#070b0a");
  for (let i = 0; i < 3; i++) kit.in("pipeRun", x1 + 0.5 + i * 1.8, F + 1.15, pipe, E, { stretch: [1, 1, 0.95] });
  kit.in("pipeEnd", x1, F, pipe, W);
  // (Nothing but rock round it, from outside.)
  m.box(x1 + L, back, F + 2.75, F + 3, pipe - 1.6, pipe + 1.6, ROCK);
  for (const s of [-1, 1]) m.box(x1 + L, back, F - 0.5, F + 2.75, pipe + s * 1.55 - 0.05, pipe + s * 1.55 + 0.05, ROCK);

  // ---- What's in it ----
  for (const z of [(z0 + mid - 2.6) / 2, (z1 + mid + 2.6) / 2]) props.push({ kind: "water", name: "underground", pos: [(x0 + 4.6 + x1 - 8) / 2, F - 0.07, z], size: [x1 - x0 - 12.6, z < mid ? mid - 2.6 - z0 : z1 - mid - 2.6], color: "#0f3b2c" });
  for (const x of [-67.6, -63.6, -59.6]) {
    for (const z of [mid - 3.4, mid + 3.4]) {
      kit.in("snakePier", x, F - 0.3, z, x + z);
      kit.solid([x, F + 1.8, z], [0.95, 4.2, 0.95]);
      kit.in("pierCap", x, F + 3.6, z, 0, { stretch: [1, top - F - 3.6, 1] });
    }
    kit.put("bayArch", x, F + 3.9, mid, E, { stretch: [6.8 / 5.6, 1, 0.8], inside: true, color: "#1f7a3f" });
  }
  for (const x of [-65.6, -54]) for (const [z, yaw] of [[z0 + 0.1, S], [z1 - 0.1, N]]) props.push({ kind: "sconce", pos: [x, F + 2.5, z], yaw, light: false, color: "#58ff9a" });
  // More pipes, too high to climb into. (Something does.)
  kit.in("pipeEnd", x1, F + 0.9, -99.4, W, { scale: 0.8 });
  props.push({ kind: "model", name: "pipeMouth", pos: [x1 - 0.02, F + 1.05, -99.4], yaw: W, stretch: [0.56, 0.56, 0.2], inside: true });
  for (const [x, z, k] of [[-51.6, -104.4, 1], [-55.6, -108.9, 1.1], [-53.4, -106.2, 0.7], [-57, -97.2, 0.9], [-71.8, -108.4, 1.2], [-66.9, -92.9, 1]]) kit.in("bones", x, F, z, x * 3, { scale: k });
  kit.in("shedSkin", -60.6, F, mid - 0.2, 0);
  for (const [x, z] of [[-72.6, -106.2], [-51, -101.6], [-56.8, -93.3]]) kit.in("toadstool", x, F, z, x, { scale: 1.3, color: "#6fe0a8" });
  light(back - 1.6, F + 1.9, pipe, "#8fd8b8", 5, 6);
  light(x1 - 3.5, F + 3.6, -105, "#6fe0a8", 11, 12);
  light(x1 - 4, F + 3.4, mid, "#6fe0a8", 10, 11);
  for (const x of [-68, -62]) light(x, F + 3.4, mid, "#6fe0a8", 9, 11);

  // ---- The way into the Chamber ----
  kit.in("snakeDoor", x0, F, mid, E);
  for (const s of [-1, 1]) kit.solid([x0 + 0.25, F + 2.4, mid + s * 2.5], [0.5, 4.8, 1.4]);
  m.box(x0, x0 + 0.04, F, F + 4.9, mid - 1.85, mid + 1.85, "#0a1412");
  m.box(x0, x0 + 1.5, F, F + PORTAL_STEP / 2, mid - 2.2, mid + 2.2, OLD);
  m.box(x0, x0 + 0.95, F, F + PORTAL_STEP, mid - 1.8, mid + 1.8, OLD);
  light(x0 + 2.4, F + 3, mid, "#7dffb0", 12, 9);
  const portals: Portal[] = [{ room: "chamber", pos: [x0 + 0.42, F, mid], yaw: W, color: "#58e07a", signY: PORTAL_STEP + PORTAL_HEIGHT + 0.6 }];
  // (Sealed, until you've been through the Warden's Vault.)
  m.box(x0 + 0.56, x0 + 0.72, F, F + 4.9, mid - 1.85, mid + 1.85, "#2f7a55", { gate: "area:chamber" });
  labels.push({ pos: [x0 + 1, F + 3.1, mid + 4.4], yaw: E, title: "Sealed", color: "#58e07a", unlock: "area:chamber", onlyLocked: true, near: 24, width: 2.4 });

  // ---- And next to it, the Warden's Vault ----
  const vx = x0 + 2.35;
  m.box(vx - 1.85, vx + 1.85, F, F + 4.9, z1 - 0.04, z1, "#140d0a");
  for (const s of [-1, 1]) m.box(vx + s * 1.95 - 0.15, vx + s * 1.95 + 0.15, F, F + 4.9, z1 - 0.5, z1, "#4c9a86");
  m.box(vx - 2.1, vx + 2.1, F + 4.6, F + 4.95, z1 - 0.5, z1, "#4c9a86", { overhead: true });
  m.box(vx - 1.8, vx + 1.8, F, F + PORTAL_STEP / 2, z1 - 1.5, z1, OLD);
  m.box(vx - 1.8, vx + 1.8, F, F + PORTAL_STEP, z1 - 0.95, z1, OLD);
  light(vx, F + 3, z1 - 2.4, "#ffb070", 12, 9);
  portals.push({ room: "vault", pos: [vx, F, z1 - 0.42], yaw: 0, color: "#ff9a4a", signY: PORTAL_STEP + PORTAL_HEIGHT + 0.6 });

  // ---- Fawkes, and the way back up ----
  const [fx, , fz] = FAWKES;
  props.push({ kind: "phoenix", pos: [fx + 1.7, F, fz + 1], yaw: -2.2 });
  kit.solid([fx + 1.7, F + 0.8, fz + 1], [0.6, 1.6, 0.6]);
  light(fx + 1.2, F + 2.4, fz + 0.4, "#ffb35a", 12, 8);
  labels.push({ pos: [fx + 0.6, F + 3.4, fz + 0.4], title: "Fawkes", subtitle: "He'll carry you back up. Hold on to his tail.", color: "#ffb35a", near: 11, width: 2.4 });
  labels.push({ pos: [x1 - 1.5, F + 4.2, mid], title: "The Pipes", subtitle: "Something has shed its skin down here", color: "#6fe0a8", near: 12, width: 2.6 });

  // ---- The sinks ----
  const { x, z } = SINKS;
  const doors: Door[] = [{
    id: "sinks",
    pos: [x, L2, z],
    yaw: W,
    size: [2.6, 3.7, 2.6],
    look: {
      parts: [
        ...SINK_YAWS.map((yaw, i) => ({ model: i ? "ringSink" : "ringSinkSnake", at: [0, 0, 0] as Vec3, yaw, move: [Math.sin(yaw) * 0.95, 0, Math.cos(yaw) * 0.95] as Vec3 })),
        { model: "ringCrown", at: [0, 2.86, 0], yaw: 0, move: [0, 1, 0] },
      ],
    },
    move: { slide: [0, 0, 0] },
    how: "use",
    front: [x - 2.1, L2, z],
    back: [x, L2 - 90, z], // (there's no behind it)
    ask: { front: "Whisper to the snake on the tap", back: "" },
    seconds: 16,
    sound: "stone",
  }];
  const teleporters: Teleporter[] = [
    // Over the edge, and down. (Only once you've dropped below the floor.)
    { pos: [x, L2 - 0.66, z], to: LANDING, yaw: Math.PI / 2, hidden: true },
    { pos: FAWKES, to: [x - 3.6, L2 + 1, z + 2.6], yaw: Math.PI / 2 + Math.PI, color: "#ff9a3a" },
  ];
  return { doors, teleporters, portals };
}

// ---- The Bath Wing ----

export function bathWing(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; doors: Door[]; teleporters: Teleporter[]; portals: Portal[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const B = BATHS;
  const { x0, x1, z0, z1, wall: T, door } = B;
  const [a, b, d] = [x0 + T, x1 - T, z1 - T]; // inside (its north side is at z0)
  const mid = (a + b) / 2;

  // ---- Walls, floors, the roof ----
  m.wallX(d, z1, x0, x1, 0, L2, WALL);
  m.wallZ(x0, a, z0, d, 0, L2, WALL);
  m.wallZ(b, x1, z0, d, 0, L2, WALL);
  m.slab(0, 0.04, x0, x1, z0, z1, STONE);
  for (const y of [L1, L2]) m.box(a, b, y - SLAB, y, z0, d, STONE);
  m.box(x0, x1, L2, L2 + 0.9, z1 - 0.5, z1, WALL);
  for (const x of [x0, x1 - 0.5]) m.box(x, x + 0.5, L2, L2 + 0.9, z0, z1 - 0.5, WALL);
  kit.row("coping", 2.5, x0, z1 - 0.25, x1, z1 - 0.25, L2 + 0.9, [0.6, 0.6]);
  for (const x of [x0 + 0.25, x1 - 0.25]) kit.row("coping", 2.5, x, z0, x, z1, L2 + 0.9, [0.6, 0.6]);
  const PANES = [44, 47, 50]; // x
  for (const [y, sill] of [[0, 2.7], [L1, 1.7]]) {
    for (const x of PANES) kit.put("window3", x, y + sill, z1, S);
    kit.put("window3", x0, y + sill, -22.7, W);
    kit.put("window3", x1, y + sill, -22.7, E);
  }
  for (const y of [L1, L2]) {
    kit.row("string", 4, x0, z1, x1, z1, y - 0.3);
    kit.row("string", 4, x1, z1, x1, z0, y - 0.3);
    kit.row("string", 4, x0, z0, x0, z1, y - 0.3);
  }
  kit.row("plinth", 4, x0, z1, x1, z1, 0);
  kit.row("plinth", 4, x1, z1, x1, z0, 0);
  kit.row("plinth", 4, x0, z0, x0, z1, 0);

  const room = (y: number, f: number, paint: string, sill: number) => {
    const top = y + L1 - SLAB;
    kit.wall(a, z0, b, z0, f, top, paint, 1.6, [[door - a - 1.35, door - a + 1.35, 3.3]], "tileWall");
    kit.wall(b, z0, b, d, f, top, paint, 1.6, [], "tileWall");
    kit.wall(b, d, a, d, f, top, paint, 1.6, [], "tileWall");
    kit.wall(a, d, a, z0, f, top, paint, 1.6, [], "tileWall");
    for (const x of PANES) kit.glass(x, y + sill + 0.2, d, N, 2.1);
    kit.glass(a, y + sill + 0.2, -22.7, E, 2.1);
    kit.glass(b, y + sill + 0.2, -22.7, W, 2.1);
    return top;
  };

  // ---- The washroom ----
  {
    const f = 0.04;
    const top = room(0, f, "#a9b7b4", 2.7);
    tileFloor(kit, a, b, z0, d, f);
    for (let i = 0; i < 4; i++) {
      const z = z0 + 0.75 + i * 1.3;
      kit.in("toilet", a + 0.02, f, z, E);
      kit.in(i === 2 ? "stallOpen" : "stall", a, f, z, E);
      stallSolid(kit, a, f, z, E, i === 2);
    }
    m.box(a, a + 1.7, f + 0.18, f + 2.15, z0 + 0.1 + 5.2 - 0.03, z0 + 0.1 + 5.2 + 0.03, "#5b3f33");
    for (let i = 0; i < 5; i++) {
      const x = 44.2 + i * 1.5;
      kit.in("basin", x, f, d, N);
      kit.solid([x, f + 0.5, d - 0.3], [0.86, 1, 0.6]);
    }
    for (const [z, color] of [[-25.4, "#8c2a3c"], [-23.6, "#1f4f9e"], [-20.6, "#2f7d4f"]] as const) kit.in("towels", b, f, z, W, { color });
    kit.in("bench", 49.4, f, z0 + 0.5, S);
    kit.solid([49.4, f + 0.25, z0 + 0.5], [2, 0.5, 0.6]);
    kit.potted(b - 0.6, f, z0 + 0.7, 0.7);
    props.push({ kind: "chandelier", pos: [mid, top, -22.6], size: [1.3, 2], light: false, inside: true });
    lights.push({ pos: [mid + 0.8, 4.2, -22.6], color: "#ffe6c0", intensity: 30, distance: 15 });
  }

  // ---- The Prefects' bathroom ----
  {
    const f = L1 + 0.004;
    const top = room(L1, f, "#b9a98f", 1.7);
    tileFloor(kit, a, b, z0, d, f, "tilesGold");
    // The pool: a rim to climb over, a step round it.
    const [p, q, r, s] = [43.9, 50.1, -24.6, -20.2];
    const RIM = 0.5;
    const pale = "#e8e2d2";
    m.box(p - 0.35, q + 0.35, f, f + 0.24, r - 0.35, s + 0.35, pale);
    for (const [u, v, g, h] of [[p, q, r, r + 0.35], [p, q, s - 0.35, s], [p, p + 0.35, r + 0.35, s - 0.35], [q - 0.35, q, r + 0.35, s - 0.35]] as Rect[]) m.box(u, v, f + 0.24, f + RIM, g, h, pale);
    props.push({ kind: "water", name: "underground", pos: [(p + q) / 2, f + 0.42, (r + s) / 2], size: [q - p - 0.7, s - r - 0.7], color: "#4fb3bf" });
    for (const x of [45.2, 47, 48.8]) kit.in("bathTaps", x, f + RIM, s - 0.15, N, { stretch: [0.9, 1, 1] });
    kit.solid([47, f + RIM + 0.25, s - 0.15], [5.6, 0.5, 0.3]);
    for (const [x, z, k] of [[45.4, -22.9, 1.2], [47.7, -21.9, 1.5], [48.9, -23.2, 0.9], [46.3, -21.5, 0.8]]) kit.in("foam", x, f + 0.43, z, x, { scale: k });
    // The mermaid, combing her hair on her rock. (She does look.)
    props.push({ kind: "painting", pos: [50.6, f + 2.9, z0 + 0.09], yaw: S, size: [2.6, 1.8], name: "seascape|The mermaid. She was here a moment ago.", inside: true });
    for (const z of [-25.2, -20]) kit.in("towels", b, f, z, W, { color: "#d9a520" });
    for (const z of [-25.2, -20]) kit.in("towels", a, f, z, E, { color: "#4a2a9e" });
    kit.in("bench", 43.4, f, z0 + 0.5, S);
    kit.solid([43.4, f + 0.25, z0 + 0.5], [2, 0.5, 0.6]);
    kit.potted(b - 0.6, f, d - 0.7, 0.75);
    kit.potted(a + 0.6, f, d - 0.7, 0.75);
    props.push({ kind: "chandelier", pos: [47, top, (r + s) / 2], size: [1.5, 1.9], light: false, inside: true });
    for (const [x, z] of [[p + 0.18, r + 0.18], [q - 0.18, r + 0.18]]) props.push({ kind: "candle", pos: [x, f + RIM, z], scale: 1.4 });
    lights.push({ pos: [47, L1 + 4, (r + s) / 2], color: "#ffdca0", intensity: 32, distance: 15 });
    lights.push({ pos: [47, L1 + 1.4, (r + s) / 2], color: "#8fe8ff", intensity: 6, distance: 6 });
  }

  if (z0 !== STAIRS.z + STAIRS.half) throw new Error("the Bath Wing has come loose");
  return { stations: [], labels, lights, ...tunnels(m, kit, props, lights, labels) };
}
