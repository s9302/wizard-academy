// The rooms under the trapdoor, deep below the Cloister. From the shaft you
// drop into the first, the parting of ways. The hard way on is a portal to the
// Warden's Vault (a room of its own: vault.ts). The easy way has no fighting:
// over a ledge onto the plant, and from there each room leads into the next
// (what happens in them: ordeal.ts):
//
//    flasks -> mirror
//      ^
//    chess  <-  keys
//                ^
//    parting -> snare
//       |
//       v  the Warden's Vault

import type { Vec3 } from "../protocol.ts";
import { DOORS } from "./academyCloister.ts";
import { L1, PARTING, TRAP, TRIALS_UNDER, UNDER_FLOOR } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import { BOARD, CHESS, FLASKS, KEYS, MIRROR, SQUARE } from "./ordeal.ts";
import { type Box, type Label, type PointLightDef, type Portal, PORTAL_HEIGHT, PORTAL_STEP, type Prop, type Station, type Teleporter } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const F = UNDER_FLOOR;
const WALL = "#5c5a68";
const FLOOR = "#4b4956";
const STONE = "#7d7a8c";
const T = 0.6;
const R = TRIALS_UNDER;
const LEDGE = { z: 28.4, wide: 2.6, high: 3.2 }; // the opening over the plant
const HARD = 49; // x: the Vault's portal

export function underTrapdoor(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; teleporters: Teleporter[]; portals: Portal[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const stations: Station[] = [];
  const light = (x: number, y: number, z: number, intensity: number, distance: number, color = "#ffb878") => lights.push({ pos: [x, F + y, z], color, intensity, distance });
  const torch = (x: number, z: number, yaw: number, color?: string, up = 0) => props.push({ kind: "sconce", pos: [x + Math.sin(yaw) * 0.12, F + up + 2.6, z + Math.cos(yaw) * 0.12], yaw, light: false, color });
  const top = { snare: F + 11, keys: F + 11, chess: F + 8, flasks: F + 5.4, mirror: F + 7 };
  const [s, k, c, f, r] = [R.snare, R.keys, R.chess, R.flasks, R.mirror];

  // ---- Walls, floors, ceilings ----
  const lids = (a: Rect, y: number, floor = FLOOR) => {
    m.box(a[0] - T, a[1] + T, F - 0.4, F, a[2] - T, a[3] + T, floor);
    m.box(a[0] - T, a[1] + T, y, y + 0.4, a[2] - T, a[3] + T, WALL);
  };
  lids([s[0], s[1], s[2], s[3]], top.snare);
  lids([k[0], k[1], k[2], s[2] - T], top.keys - 0.001);
  lids([c[0], k[0] - T, c[2], c[3]], top.chess);
  lids([f[0], f[1] - 0.0, f[2], c[2] - T], top.flasks, "#3f4a52");
  lids([r[0], r[1], r[2], r[3]], top.mirror - 0.002, "#565066");
  // The snare's own three; the one to the keys; and so on, round the way.
  m.wallX(s[3], s[3] + T, s[0] - T, s[1] + T, F, top.snare, WALL);
  // (Its west wall in courses, not columns: the seams don't show.)
  {
    const [low, high] = [PARTING.floor, PARTING.floor + LEDGE.high];
    m.wallZ(s[0] - T, s[0], s[2], s[3], F, low, WALL);
    m.wallZ(s[0] - T, s[0], s[2], LEDGE.z - LEDGE.wide / 2, low, high, WALL);
    m.wallZ(s[0] - T, s[0], LEDGE.z + LEDGE.wide / 2, s[3], low, high, WALL);
    m.wallZ(s[0] - T, s[0], s[2], s[3], high, top.snare, WALL);
  }
  m.wallZ(s[1], s[1] + T, s[2], s[3], F, top.snare, WALL);
  m.wallX(k[3], s[2], k[0] - T, k[1] + T, F, top.keys, WALL, [[60.8, 63.2, F, F + 3.2]]);
  m.wallZ(k[1], k[1] + T, k[2] - T, k[3], F, top.keys, WALL);
  m.wallX(k[2] - T, k[2], k[0] - T, k[1], F, top.keys, WALL);
  m.wallZ(c[1], k[0], k[2], k[3], F, top.keys, WALL, [[KEYS.door[2] - KEYS.wide / 2, KEYS.door[2] + KEYS.wide / 2, F, F + KEYS.high]]);
  m.wallZ(c[1], k[0], c[2] - T, k[2] - T, F, top.chess, WALL);
  m.wallZ(c[0] - T, c[0], c[2] - T, c[3] + T, F, top.chess, WALL);
  m.wallX(c[3], c[3] + T, c[0], c[1], F, top.chess, WALL);
  m.wallX(f[3], c[2], c[0], c[1], F, top.chess, WALL, [[CHESS.door[0] - CHESS.wide / 2, CHESS.door[0] + CHESS.wide / 2, F, F + CHESS.high]]);
  m.wallZ(f[0] - T, f[0], f[2] - T, f[3], F, top.flasks, WALL);
  m.wallX(f[2] - T, f[2], f[0], f[1], F, top.flasks, WALL);
  m.wallZ(f[1], r[0], f[2] - T, f[3], F, top.mirror, WALL, [[FLASKS.ahead.pos[2] - 1, FLASKS.ahead.pos[2] + 1, F, F + 3]]);
  m.wallZ(r[0] - T, r[0], r[2] - T, f[2] - T, F, top.mirror, WALL);
  m.wallX(r[2] - T, r[2], r[0], r[1], F, top.mirror, WALL);
  m.wallX(r[3], r[3] + T, r[0], r[1], F, top.mirror, WALL);
  m.wallZ(r[1], r[1] + T, r[2] - T, r[3] + T, F, top.mirror, WALL);
  // The doorways' frames.
  const frame = (x: number, z: number, yaw: number, wide: number, high: number, color: string) => kit.in("doorway3", x, F, z, yaw, { stretch: [wide / 3, high / 3.4, 1.4], color });
  frame(62, 24.7, S, 2.4, 3.2, "#4a7a4a");
  frame(56.7, KEYS.door[2], E, KEYS.wide, KEYS.high, "#c9a04a");
  frame(CHESS.door[0], CHESS.door[2], S, CHESS.wide, CHESS.high, "#d8d4e4");
  frame(FLASKS.ahead.pos[0], FLASKS.ahead.pos[2], W, 2, 3, "#7a4ac8");

  // ---- Where you land: the parting of ways ----
  const P = PARTING;
  {
    const f = P.floor;
    m.box(P.x0 - T, P.x1, f - 0.4, f, P.z0 - T, P.z1 + T, FLOOR);
    m.box(P.x0 - T, P.x1, top.snare, top.snare + 0.4, P.z0 - T, P.z1 + T, WALL);
    m.wallX(P.z0 - T, P.z0, P.x0 - T, P.x1, f, top.snare, WALL);
    m.wallX(P.z1, P.z1 + T, P.x0 - T, P.x1, f, top.snare, WALL);
    m.wallZ(P.x0 - T, P.x0, P.z0, P.z1, f, top.snare, WALL);
    const up = f - F;
    // The easy way: over the ledge, onto the plant.
    kit.in("doorway3", P.x1 + T / 2, f, LEDGE.z, W, { stretch: [LEDGE.wide / 3, LEDGE.high / 3.4, 1.4], color: "#4a7a4a" });
    for (const s of [-1, 1]) torch(P.x1, LEDGE.z + s * 2.3, W, "#7fd8a0", up);
    light(P.x1 - 1.6, up + 3.4, LEDGE.z, 12, 9, "#8fd8a0");
    labels.push({ pos: [P.x1 - 0.6, f + 4.35, LEDGE.z], yaw: W, title: "The Easy Way", subtitle: "Puzzles, and nobody to fight. Mind the drop.", color: "#8fe0a0", near: 14, width: 2.7 });
    // The hard way: a portal to the Warden's Vault.
    const [x, z] = [HARD, P.z0];
    m.box(x - 1.85, x + 1.85, f, f + 4.9, z, z + 0.04, "#140d0a");
    for (const s of [-1, 1]) m.box(x + s * 1.95 - 0.15, x + s * 1.95 + 0.15, f, f + 4.9, z, z + 0.5, "#a8623a");
    m.box(x - 2.1, x + 2.1, f + 4.6, f + 5.14, z, z + 0.5, "#a8623a", { overhead: true });
    m.box(x - 1.8, x + 1.8, f, f + PORTAL_STEP / 2, z, z + 1.5, STONE);
    m.box(x - 1.8, x + 1.8, f, f + PORTAL_STEP, z, z + 0.95, STONE);
    light(x, up + 3, z + 2.4, 12, 9, "#ffb070");
    labels.push({ pos: [x + 4.3, f + 3.1, z + 0.6], yaw: S, title: "The Hard Way", subtitle: "Everything fights back. Opens the Chamber of Secrets.", color: "#ff9a4a", near: 14, width: 3.4 });
    torch(P.x0, 30, E, undefined, up);
    torch(51.2, P.z1, N, undefined, up);
    light(51.2, up + 3.6, 31.6, 13, 11);
    for (const [bx, bz, a] of [[46.9, 28.4, 0], [55.4, 33.9, 2]]) kit.in("bones", bx, f, bz, a, { scale: 0.9 });
    labels.push({ pos: [47.4, f + 2.6, 34.4], title: "Back up", subtitle: "No shame in it", color: "#9fc8ff", near: 6, width: 1.4 });
  }
  const portals: Portal[] = [{ room: "vault", pos: [HARD, P.floor, P.z0 + 0.42], yaw: N, color: "#ff9a4a", signY: PORTAL_STEP + PORTAL_HEIGHT + 0.66 }];

  // ---- The plant's room ----
  // (The plant itself is the client's: it lets go.)
  for (const [x, z, a] of [[58, 26, 0], [66, 26.4, 1], [65.4, 34, 2], [59.6, 31, 3]]) kit.in("bones", x, F, z, a, { scale: 0.9 });
  for (const [x, z, yaw] of [[s[0], 28, E], [s[1], 28, W], [64.8, s[3], N]]) torch(x, z, yaw, "#7fd8a0");
  light(62, 6.6, 30, 16, 12, "#a8e8b0");
  light(62, 1.9, 29, 11, 9, "#8fd8a0");
  labels.push({ pos: [62, F + 6, 25.6], yaw: S, title: "Devil's Snare", subtitle: "It's deadly fun. It sulks in the sun.", color: "#8fe0a0", near: 11, width: 2.4 });
  labels.push({ pos: [58.4, F + 2.6, 34.4], title: "Back up", subtitle: "No shame in it", color: "#9fc8ff", near: 6, width: 1.4 });

  // ---- The winged keys ----
  for (const z of [9.6, 15.9, 22.2]) for (const [x, side] of [[k[0], 1], [k[1], -1]] as const) {
    if (side > 0 && Math.abs(z - KEYS.door[2]) < 2) continue;
    kit.in("snakePier", x + side * 0.45, F, z, side > 0 ? E : W, { stretch: [1, 11 / 3.9, 1] });
    kit.solid([x + side * 0.45, F + 5.5, z], [0.9, 11, 1.1]);
  }
  for (const [x, z, yaw] of [[k[1], 12.8, W], [k[1], 19, W], [k[0], 19, E], [k[0], 9, E]]) torch(x, z, yaw);
  light(62, 7.6, 12, 22, 14, "#ffe0a8");
  light(62, 7.6, 20, 22, 14, "#ffe0a8");
  light(59.4, 3, 12, 9, 7);
  kit.in("bench", 64.6, F, 24, N);
  kit.solid([64.6, F + 0.25, 24], [2, 0.5, 0.56]);
  labels.push({ pos: [k[0] + 0.6, F + 4, KEYS.door[2]], yaw: E, title: "The Winged Keys", subtitle: "Only one of them fits. It's had a hard life.", color: "#ffd98a", near: 13, width: 2.7 });

  // ---- The chess set ----
  {
    const half = SQUARE * 4;
    m.box(BOARD[0] - half - 0.3, BOARD[0] + half + 0.3, F, F + 0.012, BOARD[1] - half - 0.3, BOARD[1] + half + 0.3, "#2a2632");
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const [x, z] = [BOARD[0] + (i - 3.5) * SQUARE, BOARD[1] + (j - 3.5) * SQUARE];
      m.box(x - SQUARE / 2, x + SQUARE / 2, F, F + 0.024, z - SQUARE / 2, z + SQUARE / 2, (i + j) % 2 ? "#cfcad8" : "#3a3546");
    }
    for (const x of [44.2, 48.6, 53]) torch(x, c[3], N, "#c8d8ff");
    for (const x of [50.4, 54.6]) torch(x, c[2], S, "#c8d8ff");
    for (const z of [7.6, 16.4]) torch(c[0], z, E, "#c8d8ff");
    for (const x of [44.6, 52.6]) for (const z of [8.4, 15.6]) light(x, 6, z, 19, 12, "#d8e0ff");
    // Those who lost.
    for (const [x, z, a] of [[42, 19.4, 0], [55.4, 4.6, 2], [41.8, 4.8, 4]]) {
      kit.in("shackRubble1", x, F, z, a, { scale: 1.5 });
      kit.in("shackRubble2", x + 0.5, F, z - 0.3, a + 1, { scale: 1.2 });
    }
    labels.push({ pos: [CHESS.door[0], F + 4.1, c[2] + 0.6], yaw: S, title: "The Giant Chess Set", subtitle: "You're black. It's your move. Make it the last.", color: "#e8e4f4", near: 16, width: 3 });
  }

  // ---- The flasks ----
  {
    const mid = (FLASKS.at[0][0] + FLASKS.at[6][0]) / 2;
    kit.table(mid, F, -5.7, 5.6, 0.9, 0.92);
    kit.in("rug", mid, F + 0.01, -3.6, 0, { color: "#4a2a6e", stretch: [1.2, 1, 0.6] });
    kit.in("potionShelf", f[0] + 0.3, F, -1.6, E);
    kit.solid([f[0] + 0.25, F + 1.8, -1.6], [0.5, 3.6, 2.8]);
    kit.in("potionShelf", 51, F, f[3] - 0.3, N);
    kit.solid([51, F + 1.8, f[3] - 0.25], [2.8, 3.6, 0.5]);
    for (const x of [45.4, 52]) torch(x, f[2], S, "#b88aff");
    light(48.6, 3.8, -4, 17, 9, "#d8b8ff");
    light(48.6, 3.4, 0.8, 11, 8, "#d8b8ff");
    labels.push({ pos: [mid, F + 3.5, f[2] + 0.6], title: "Seven Flasks", subtitle: "Not one spell in this room. Only logic.", color: "#c8a0ff", near: 11, width: 2.8 });
    kit.in("lectern", 45, F, -3.4, W);
    kit.solid([45, F + 0.6, -3.4], [0.8, 1.2, 0.7]);
    stations.push({ id: "flasks", kind: "tablet", pos: [46, F, -3], label: "Read the parchment", tablet: "flasks" });
  }

  // ---- The mirror ----
  {
    const [x, , z] = MIRROR.pos;
    m.box(x - 3, x + 3, F, F + 0.2, r[2], z + 1.6, STONE);
    kit.in("desireMirror", x, F + 0.2, z, S, { scale: 1.15 });
    kit.solid([x, F + 2, z - 0.1], [2.4, 4, 0.7]);
    // Columns in a ring. (Not in front of the mirror, nor in the doorway's.)
    for (let i = 0; i < 8; i++) {
      if (i === 4) continue;
      const a = (i * Math.PI) / 4;
      const [px, pz] = [x + Math.sin(a) * 5.6, -5.4 + Math.cos(a) * 5.6];
      kit.in("pierLow", px, F, pz, 0, { stretch: [1, 7 / 5, 1] });
      kit.solid([px, F + 3.5, pz], [0.8, 7, 0.8]);
      props.push({ kind: "torch", pos: [x + Math.sin(a) * 4.5, F, -5.4 + Math.cos(a) * 4.5], light: false });
    }
    kit.in("starCarpet", x, F + 0.012, MIRROR.stand[2], 0, { scale: 0.32 });
    light(x, 4.6, -6, 26, 13, "#ffcf90");
    light(x, 3, -10, 12, 7, "#fff0d0");
    light(66, 3.4, 0, 10, 9, "#ffb878");
    labels.push({ pos: [x, F + 5.6, r[2] + 0.6], title: "The Mirror of Erised", subtitle: "Stand still, and want to find it. Only to find it.", color: "#ffd98a", near: 16, width: 3.2 });
    labels.push({ pos: [66.4, F + 2.7, r[2] + 0.6], title: "Out", subtitle: "By way of the infirmary, as usual", color: "#9fc8ff", near: 9, width: 1.8 });
  }

  const pads: Teleporter[] = [
    // Through the trapdoor, and down. (Only once you've dropped below the floor.)
    { pos: [TRAP.x, L1 - 0.66, TRAP.z], to: [51.8, P.floor + 1.5, 32.4], yaw: 0, hidden: true },
    { pos: [47.4, P.floor, 33.6], to: [DOORS.forbidden, L1 + 1, 21.2] as Vec3, yaw: Math.PI / 2, color: "#9fc8ff" },
    { pos: [58.4, F, 33.4], to: [DOORS.forbidden, L1 + 1, 21.2] as Vec3, yaw: Math.PI / 2, color: "#9fc8ff" },
    { pos: [66.4, F, -11], to: [42, 1.1, -60], yaw: Math.PI / 2, color: "#9fc8ff" },
  ];
  return { stations, labels, lights, teleporters: pads, portals };
}
