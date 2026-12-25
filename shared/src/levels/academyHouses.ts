// The towers on the main building's corners. Two are houses', with the common
// room at the top, on two floors: the common room itself (fly in through the
// arch onto the balcony), and up a staircase inside, the dormitory. On foot, a
// glowing pad takes you up: at the tower's foot, or under an archway on the
// front lawn (so nobody has to walk round the back of the academy). The third
// is the Owlery (academyOwls.ts). Ravenhand has a tower of its own
// (academyRaven.ts), and Snakerins lives in the dungeons (academySnake.ts).
//
// academy.ts calls houseTowers() with its boxes and props.

import { HOUSES, type HouseId } from "../houses.ts";
import type { Vec3 } from "../protocol.ts";
import { houseTower } from "./academyCastle.ts";
import { LIBRARY_DOOR, LIBRARY_SHAFT } from "./academyCellars.ts";
import { OWLERY, owlery } from "./academyOwls.ts";
import { L1 } from "./academyPlan.ts";
import { Furnisher, type Gap } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, Prop, Station, Teleporter } from "./types.ts";

export const TOWER_FLOOR = 15; // the common room's floor (above the academy's roof)
export const TOWER_UPPER = 20; // the dormitory's floor
const ROOM_TOP = 25.5; // the dormitory's ceiling
const WIDE = 11; // the tower, outside: across (x)...
const DEEP = 12; // ...and front to back (z)
const WALL = 0.5;
const INNER_EDGE = 29.5; // |x| of the tower's side against the academy
const DOOR_W = 3.4; // the broom arch
const DOOR_H = 3.8;

const STONE = "#857f99";
const STONE_LIGHT = "#a5a2bb";
const FLOOR = "#8d8aa6";
const WOOD_DARK = "#4e3322";
// What the rooms' walls are painted in, by house.
const PAINT: Record<HouseId, string> = { liondor: "#b27e6c", snakerins: "#7d9a80", ravenhand: "#7f93b5", simpletonpuff: "#d2b680" };

// Each tower's middle, and which way its arch faces (+1: south, toward the
// plaza; -1: north, over the back of the grounds). `pad`: where its pad on
// the ground is, if not at its own foot.
export const HOUSE_TOWERS: { house: HouseId | "owls"; x: number; z: number; face: 1 | -1; pad?: Vec3 }[] = [
  { house: "liondor", x: -35, z: -31, face: 1 },
  { house: "owls", x: -35, z: -72, face: -1 },
  { house: "simpletonpuff", x: 35, z: -72, face: -1, pad: [23.5, 0.05, -23] },
];

export function houseTowers(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; teleporters: Teleporter[] } {
  const stations: Station[] = [];
  const labels: Label[] = [];
  const teleporters: Teleporter[] = [];
  const kit = new Furnisher(boxes, props);
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string, extra: Partial<Box> = {}) =>
    boxes.push({ pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)], color, ...extra });

  for (const { house, x: cx, z: cz, face: d, pad } of HOUSE_TOWERS) {
    const H = house === "owls" ? { ...OWLERY, emblem: undefined } : HOUSES[house];
    const sx = Math.sign(cx); // outward, away from the academy
    const F1 = TOWER_FLOOR;
    const F2 = TOWER_UPPER;
    const xi = sx * INNER_EDGE; // the tower's side against the academy
    const xo = sx * (INNER_EDGE + WIDE); // its outer side
    const zf = cz + d * (DEEP / 2); // the arch's wall (outside face)
    const zb = cz - d * (DEEP / 2);
    // Inside, in the room's own terms: u across from the academy side (0)
    // to the outer wall (10), w from the arch wall (0) to the back (11).
    const X = (u: number) => sx * (INNER_EDGE + WALL + u);
    const Z = (w: number) => zf - d * (WALL + w);
    const U = WIDE - 2 * WALL;
    const W = DEEP - 2 * WALL;
    const lbox = (u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, color: string, extra: Partial<Box> = {}) =>
      box(X(u0), X(u1), y0, y1, Z(w0), Z(w1), color, extra);
    // Prop yaws (a prop faces (sin yaw, cos yaw)): toward the back, the
    // front, the outer wall, the academy side.
    const toBack = d > 0 ? Math.PI : 0;
    const toFront = d > 0 ? 0 : Math.PI;
    const toOuter = (sx * Math.PI) / 2;
    const toInner = (-sx * Math.PI) / 2;
    // A spot in the room.
    const at = (u: number, w: number): [number, number] => [X(u), Z(w)];
    // Beams across the room, under a ceiling (not over the staircase: you'd
    // bump your head).
    const beams = (top: number, stairwell = false) => {
      for (let w = 1.4; w < W; w += 2.2) lbox(0, stairwell && w < 9 ? U - 1.9 : U, top - 0.3, top, w - 0.12, w + 0.12, WOOD_DARK);
    };

    // ---- The tower ----
    // Solid stone up to the rooms. (The Owlery's has a hidden stair in it, up to
    // the library: academyCellars.ts.)
    if (house === "owls") {
      const way: Rect = [LIBRARY_SHAFT[1] - 0.1, INNER_EDGE * sx, LIBRARY_DOOR.z - 0.9, LIBRARY_DOOR.z + 0.9];
      const at = [Math.min(xi, xo), Math.max(xi, xo), Math.min(zf, zb), Math.max(zf, zb)] as const;
      const mason = new Mason(boxes);
      mason.slab(0, L1 - 0.4, ...at, STONE, [LIBRARY_SHAFT]);
      mason.slab(L1 - 0.4, L1 + 2.6, ...at, STONE, [LIBRARY_SHAFT, way]);
      mason.slab(L1 + 2.6, F1, ...at, STONE);
    } else box(xi, xo, 0, F1, zf, zb, STONE);
    box(xi, xo, F1, ROOM_TOP, zb, zb + d * WALL, STONE); // back wall
    box(xi, xi + sx * WALL, F1, ROOM_TOP, zf, zb, STONE); // academy side
    box(xo - sx * WALL, xo, F1, ROOM_TOP, zf, zb, STONE); // outer side
    for (const s of [-1, 1]) box(cx + s * (DOOR_W / 2), s > 0 ? Math.max(xi, xo) : Math.min(xi, xo), F1, ROOM_TOP, zf - d * WALL, zf, STONE);
    box(cx - DOOR_W / 2, cx + DOOR_W / 2, F1 + DOOR_H, ROOM_TOP, zf - d * WALL, zf, STONE);
    box(xi, xo, F1 - 0.2, F1, zf, zb, FLOOR); // the common room's floor
    box(xi, xo, ROOM_TOP, ROOM_TOP + 0.5, zf, zb, STONE); // the roof
    // Windows, battlements, the great roof, the arch and the balcony to land
    // on, all one model.
    houseTower(props, cx, cz, d, H.color);
    box(cx - 2.55, cx + 2.55, F1 - 0.3, F1, zf, zf + d * 2.75, STONE_LIGHT, { invisible: true });
    for (const s of [-1, 1]) box(cx + s * 2.35 - 0.16, cx + s * 2.35 + 0.16, F1, F1 + 1.05, zf, zf + d * 2.75, STONE_LIGHT, { invisible: true });
    for (const s of [-1, 1]) props.push({ kind: "banner", pos: [cx + s * 3.05, F1 - 0.9, zf + d * 0.2], yaw: toFront, size: [1.5, 5], color: H.color, name: H.emblem });
    labels.push({ pos: [cx, ROOM_TOP + 1.6, zf + d * 2.6], title: H.name, subtitle: H.motto, color: H.color });

    // ---- Up and down on foot ----
    const pads = (): void => {
      const ground: Vec3 = pad ?? [cx, 0.05, zf + d * 1.6];
      const up = at(1.2, 1.4); // inside, by the arch (the academy side)
      // (A teleporter's yaw is the way you face: forward is (-sin yaw, -cos yaw).)
      const faceBack = d > 0 ? 0 : Math.PI;
      teleporters.push({ pos: ground, to: [cx, F1 + 1, Z(2.2)], yaw: faceBack, color: H.color });
      const outside: Vec3 = pad ? [pad[0], 1, pad[2] + 3] : [cx, 1, zf + d * 4];
      teleporters.push({ pos: [up[0], F1 + 0.05, up[1]], to: outside, yaw: Math.PI, color: H.color });
      if (pad) {
        // An archway in house colors around the pad on the front lawn.
        props.push({ kind: "model", name: "gateArch", pos: [pad[0], 0, pad[2]], yaw: 0, color: H.color });
        for (const s of [-1, 1]) box(pad[0] + s * 1.82 - 0.42, pad[0] + s * 1.82 + 0.42, 0, 4.4, pad[2] - 0.4, pad[2] + 0.4, STONE, { invisible: true });
        labels.push({ pos: [pad[0], 7.2, pad[2]], title: `To ${H.name} Tower`, subtitle: "Step on the pad, or fly round the back on a broom (B)", color: H.color });
      } else {
        props.push({ kind: "model", name: "towerDoor", pos: [cx, 0, zf], yaw: toFront, color: H.color });
        labels.push({ pos: [cx, 4.6, zf + d * 1.6], title: house === "owls" ? H.name : `${H.name} Tower`, subtitle: "Step on the pad, or fly in on a broom (B)", color: H.color });
      }
    };
    if (house === "owls") {
      kit.planks(X(0), X(U), Z(0), Z(W), F1, "#6b4a30");
      owlery(kit, props, labels, { at, U, W, floor: F1, top: ROOM_TOP, toBack, toFront, toOuter, toInner });
      pads();
      continue;
    }

    // ---- Paneled walls and wooden floors on both floors ----
    // (Local walls, left to right as you look at them; which end is left
    // depends on which way round the tower is.)
    const paint = PAINT[house];
    const wall = (u0: number, w0: number, u1: number, w1: number, y: number, top: number, gaps: Gap[] = []) => {
      const [a, b] = [at(u0, w0), at(u1, w1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (sx * d < 0) kit.wall(a[0], a[1], b[0], b[1], y, top, paint, 1.15, gaps);
      else kit.wall(b[0], b[1], a[0], a[1], y, top, paint, 1.15, gaps.map(([p, q, high]): Gap => [len - q, len - p, high]).reverse());
    };
    for (const [y, top] of [[F1, F2 - 0.4], [F2, ROOM_TOP]] as const) {
      const low = y === F1;
      wall(0, W, 0, 0, y, top); // the academy side
      wall(U, W, 0, W, y, top, low ? [[U - 5.6, U - 2.4]] : []); // the back (its fireplace)
      if (!low) wall(U, 0, U, W, y, top); // the outer side (downstairs it's the staircase)
      wall(0, 0, U, 0, y, top, low ? [[3.05, 6.95, 4.05]] : []); // the front (the broom arch)
      if (low) kit.planks(X(0), X(U - 1.8), Z(0), Z(W), F1);
      else {
        kit.planks(X(0), X(U - 1.8), Z(0), Z(W), F2);
        kit.planks(X(U - 1.8), X(U), Z(8.6), Z(W), F2);
      }
    }

    // ---- The common room (lower floor) ----
    {
      const [x, z] = at(4.1, 7.9);
      kit.rug(x, F1, z, 5.8, 4, H.color);
    }
    // The fireplace on the back wall, the crest over it.
    const [fx, fz] = at(4, W);
    kit.fireplace(fx, F1, fz, toFront, 0.74);
    {
      const [x, z] = at(4, W - 0.92);
      props.push({ kind: "painting", pos: [x, F1 + 2.55, z], yaw: toFront, size: [1.3, 1.55], name: `crest|${H.name}`, color: H.color });
    }
    // A sofa facing the fire, armchairs either side, a low table.
    {
      const [x, z] = at(4, 6.8);
      kit.armchair(x, F1, z, toBack, H.color, 3);
      for (const [u, yaw] of [[1.7, toOuter], [6.4, toInner]] as const) {
        const [ax, az] = at(u, 8.9);
        kit.armchair(ax, F1, az, yaw, H.color);
      }
      const [tx, tz] = at(4, 8.3);
      kit.table(tx, F1, tz, 1.5, 0.8, 0.45);
      props.push({ kind: "candle", pos: [tx + 0.4, F1 + 0.45, tz], scale: 1 });
      kit.in("openBook", tx - 0.3, F1 + 0.45, tz, toFront + 0.3, { color: H.color });
    }
    // Bookshelves on the academy-side wall.
    {
      const [x, z] = at(0.28, 7.2);
      kit.books(x, z, 3.2, toOuter, F1, 3.6, 0.56, { inside: true });
    }
    // A study table with chairs, a candle and an open book, by the front.
    {
      const [x, z] = at(2.4, 3.5);
      kit.table(x, F1, z, 2.8, 1.4);
      for (const u of [1.7, 3.1]) {
        const [ax, az] = at(u, 2.4);
        kit.chair(ax, F1, az, toBack, H.color);
        const [bx, bz] = at(u, 4.6);
        kit.chair(bx, F1, bz, toFront, H.color);
      }
      props.push({ kind: "candle", pos: [x, F1 + 0.85, z], scale: 1.1 });
      const [bx, bz] = at(1.7, 3.3);
      kit.in("openBook", bx, F1 + 0.85, bz, toBack + 0.2, { color: H.color });
    }
    beams(F2 - 0.4, true);
    // A notice board by the arch, banners, plants, a chandelier.
    {
      const [x, z] = at(1.6, 0.06);
      props.push({ kind: "painting", pos: [x, F1 + 2.1, z], yaw: toBack, size: [2, 1.3], name: `notices|${H.name}`, color: H.color });
      const [bx, bz] = at(0.06, 3.5);
      props.push({ kind: "banner", pos: [bx, F2 - 0.6, bz], yaw: toOuter, size: [1.4, 3.4], color: H.color, name: H.emblem });
      for (const [u, w] of [[0.6, 0.6], [7.5, 10.4]]) {
        const [px, pz] = at(u, w);
        kit.potted(px, F1, pz, 0.6);
      }
      const [cx2, cz2] = at(4.2, 6);
      props.push({ kind: "chandelier", pos: [cx2, F2 - 0.4, cz2], size: [1.1, 1.25], light: false, inside: true });
      for (const w of [5.1, 9.6]) {
        const [sx2, sz2] = at(0.08, w);
        props.push({ kind: "sconce", pos: [sx2, F1 + 2.4, sz2], yaw: toOuter, light: false });
      }
    }
    // The house roll on its lectern: E to join.
    {
      const [lx, lz] = at(6.85, 4.6);
      kit.in("lectern", lx, F1, lz, toOuter, { color: H.color }); // (you read it from the academy's side)
      kit.solid([lx, F1 + 0.6, lz], [0.8, 1.2, 0.8]);
      const [x, z] = at(5.8, 4.6);
      stations.push({ id: `house:${house}`, kind: "house", pos: [x, F1, z], label: `${H.name} house roll`, house });
    }

    // ---- The staircase, along the outer wall, up to the dormitory ----
    const STEPS = 18;
    const S0 = 1; // w where the first step starts
    const S1 = 8.6; // ...and where the top one ends
    const run = (S1 - S0) / STEPS;
    const rise = (F2 - F1) / STEPS;
    const UST = U - 1.8; // the stairs are u from here to the outer wall
    for (let i = 0; i < STEPS; i++) lbox(UST, U, F1, F1 + rise * (i + 1), S0 + i * run, S1, STONE_LIGHT);
    // A stone banister on the open side.
    {
      const len = Math.hypot(S1 - S0, F2 - F1);
      const slope = Math.atan2(F2 - F1, S1 - S0);
      const [x, z] = at(UST - 0.02, (S0 + S1) / 2);
      boxes.push({ pos: [x, (F1 + F2) / 2 + 0.55, z], size: [0.22, 0.9, len], color: STONE_LIGHT, rot: [d * slope, 0, 0], invisible: true });
      // (The model climbs toward its own +x; here that's into the room.)
      const [rx, rz] = at(UST - 0.02, S0);
      kit.put("stairRail", rx, F1, rz, (d * Math.PI) / 2, { stretch: [(S1 - S0 - 0.3) / 10.21, (F2 - F1) / 7.6, 0.8], inside: true });
    }

    // ---- The dormitory (upper floor) ----
    // Its floor, leaving the stairwell open (u past UST, w up to S1).
    lbox(0, UST, F2 - 0.4, F2, 0, W, FLOOR);
    lbox(UST, U, F2 - 0.4, F2, S1, W, FLOOR);
    {
      const [x, z0] = at(UST - 0.14, 0);
      const [, z1] = at(UST - 0.14, S1);
      kit.rail(x, z0, x, z1, F2);
      const [rx, rz] = at(4.5, 5);
      kit.rug(rx, F2, rz, 4.4, 5, H.color);
    }
    // Four-poster beds: four along the academy-side wall, two on the back
    // wall, a trunk at each foot. (A bed's head is toward (-cos yaw, sin yaw).)
    for (const w of [0.9, 3.1, 5.3, 7.5]) {
      const [x, z] = at(1.15, w);
      kit.bed(x, F2, z, sx > 0 ? 0 : Math.PI, H.color);
      const [tx, tz] = at(2.6, w);
      kit.in("trunk", tx, F2, tz, toOuter, { scale: 0.95 });
      kit.solid([tx, F2 + 0.24, tz], [0.6, 0.48, 1]);
    }
    for (const u of [3.9, 6.1]) {
      const [x, z] = at(u, W - 1.15);
      kit.bed(x, F2, z, (-d * Math.PI) / 2, H.color);
    }
    beams(ROOM_TOP);
    // A wardrobe and a desk by the front wall, windows, a banner.
    {
      const [x, z] = at(4.6, 0.32);
      kit.in("wardrobe", x, F2, z, toBack);
      kit.solid([x, F2 + 1.3, z], [1.7, 2.6, 0.6]);
      const [tx, tz] = at(6.7, 0.5);
      kit.table(tx, F2, tz, 1.4, 0.8, 0.82);
      const [ax, az] = at(6.7, 1.4);
      kit.chair(ax, F2, az, toFront, H.color);
    }
    {
      const [x, z] = at(6.6, 0.5);
      props.push({ kind: "candle", pos: [x, F2 + 0.82, z], scale: 1 });
      for (const u of [2.7]) {
        const [wx, wz] = at(u, 0);
        kit.glass(wx, F2 + 1.4, wz, toBack, 1.7);
      }
      const [ox, oz] = at(U, 9.8);
      kit.glass(ox, F2 + 1.4, oz, toInner, 1.8);
      const [bx, bz] = at(4, W - 0.06);
      props.push({ kind: "banner", pos: [bx, ROOM_TOP - 0.4, bz], yaw: toFront, size: [1.4, 2.4], color: H.color, name: H.emblem });
      const [cx3, cz3] = at(4.5, 5);
      props.push({ kind: "chandelier", pos: [cx3, ROOM_TOP, cz3], size: [1.1, 1.5], light: false, inside: true });
      const [lx, lz] = at(4.5, 5);
      labels.push({ pos: [lx, F2 + 4.2, lz], title: `${H.name} Dormitory`, color: H.color, near: 12 });
    }

    pads();
  }
  return { stations, labels, teleporters };
}
