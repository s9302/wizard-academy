// Two towers on the main building's corners. One is a house's, with its common
// room at the top, on three floors: the common room itself (fly in through the
// arch onto the balcony), and up a staircase inside, the boys' dormitory and
// over it the girls'. On foot you
// come in at the tower's door and up a stair (academyBadger.ts). The other is
// the Owlery (academyOwls.ts), where a glowing pad takes you up. Gryffindor and Ravenclaw have towers of their own
// (academyLion.ts, academyRaven.ts), and Slytherins live in the dungeons
// (academySnake.ts).
//
// academy.ts calls houseTowers() with its boxes and props.

import { HOUSES, type HouseId } from "../houses.ts";
import { DORM_NAME } from "./academyDorms.ts";
import { houseTower } from "./academyCastle.ts";
import { badgerStair } from "./academyBadger.ts";
import { LIBRARY_DOOR, LIBRARY_SHAFT } from "./academyCellars.ts";
import { OWLERY, owlery } from "./academyOwls.ts";
import { L1 } from "./academyPlan.ts";
import { Furnisher, type Gap } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, Prop, Station, Teleporter } from "./types.ts";

export const TOWER_FLOOR = 15; // the common room's floor (above the academy's roof)
export const TOWER_UPPER = 20; // the boys' dormitory's floor
export const TOWER_THIRD = 24.6; // the girls'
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
// plaza; -1: north, over the back of the grounds).
export const HOUSE_TOWERS: { house: HouseId | "owls"; x: number; z: number; face: 1 | -1 }[] = [
  { house: "owls", x: -35, z: -72, face: -1 },
  { house: "simpletonpuff", x: 35, z: -72, face: -1 },
];

export function houseTowers(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; teleporters: Teleporter[] } {
  const stations: Station[] = [];
  const labels: Label[] = [];
  const teleporters: Teleporter[] = [];
  const kit = new Furnisher(boxes, props);
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string, extra: Partial<Box> = {}) =>
    boxes.push({ pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)], color, ...extra });

  for (const { house, x: cx, z: cz, face: d } of HOUSE_TOWERS) {
    const H = house === "owls" ? { ...OWLERY, emblem: undefined } : HOUSES[house];
    const sx = Math.sign(cx); // outward, away from the academy
    const F1 = TOWER_FLOOR;
    const F2 = TOWER_UPPER;
    const F3 = TOWER_THIRD;
    const ROOM_TOP = house === "owls" ? 25.5 : 30.1; // the top room's ceiling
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
    // Up to the rooms, the Owlery is solid stone, but for a hidden stair up to the
    // library (academyCellars.ts); the other has its own stair in it.
    if (house === "owls") {
      const way: Rect = [LIBRARY_SHAFT[1] - 0.1, INNER_EDGE * sx, LIBRARY_DOOR.z - 0.9, LIBRARY_DOOR.z + 0.9];
      const at = [Math.min(xi, xo), Math.max(xi, xo), Math.min(zf, zb), Math.max(zf, zb)] as const;
      const mason = new Mason(boxes);
      mason.slab(0, L1 - 0.4, ...at, STONE, [LIBRARY_SHAFT]);
      mason.slab(L1 - 0.4, L1 + 2.6, ...at, STONE, [LIBRARY_SHAFT, way]);
      mason.slab(L1 + 2.6, F1, ...at, STONE);
    } else badgerStair(boxes, props, labels, kit, Math.min(xi, xo) + WALL, Math.min(zf, zb) + WALL, F1);
    box(xi, xo, F1, ROOM_TOP, zb, zb + d * WALL, STONE); // back wall
    box(xi, xi + sx * WALL, F1, ROOM_TOP, zf, zb, STONE); // academy side
    box(xo - sx * WALL, xo, F1, ROOM_TOP, zf, zb, STONE); // outer side
    for (const s of [-1, 1]) box(cx + s * (DOOR_W / 2), s > 0 ? Math.max(xi, xo) : Math.min(xi, xo), F1, ROOM_TOP, zf - d * WALL, zf, STONE);
    box(cx - DOOR_W / 2, cx + DOOR_W / 2, F1 + DOOR_H, ROOM_TOP, zf - d * WALL, zf, STONE);
    if (house === "owls") box(xi, xo, F1 - 0.2, F1, zf, zb, FLOOR); // the common room's floor
    box(xi, xo, ROOM_TOP, ROOM_TOP + 0.5, zf, zb, STONE); // the roof
    // Windows, battlements, the great roof, the arch and the balcony to land
    // on, all one model.
    houseTower(props, cx, cz, d, H.color, house === "owls" ? "houseTower" : "badgerTower");
    box(cx - 2.55, cx + 2.55, F1 - 0.3, F1, zf, zf + d * 2.75, STONE_LIGHT, { invisible: true });
    for (const s of [-1, 1]) box(cx + s * 2.35 - 0.16, cx + s * 2.35 + 0.16, F1, F1 + 1.05, zf, zf + d * 2.75, STONE_LIGHT, { invisible: true });
    for (const s of [-1, 1]) props.push({ kind: "banner", pos: [cx + s * 3.05, F1 - 0.9, zf + d * 0.2], yaw: toFront, size: [1.5, 5], color: H.color, name: H.emblem });
    labels.push({ pos: [cx, ROOM_TOP + 1.6, zf + d * 2.6], title: H.name, subtitle: H.motto, color: H.color });

    if (house === "owls") {
      kit.planks(X(0), X(U), Z(0), Z(W), F1, "#6b4a30");
      owlery(kit, props, labels, { at, U, W, floor: F1, top: ROOM_TOP, toBack, toFront, toOuter, toInner });
      // Up and down on foot: a pad at its foot, and one inside, by the arch.
      // (A teleporter's yaw is the way you face: forward is (-sin yaw, -cos yaw).)
      const up = at(1.2, 1.4);
      teleporters.push(
        { pos: [cx, 0.05, zf + d * 1.6], to: [cx, F1 + 1, Z(2.2)], yaw: d > 0 ? 0 : Math.PI, color: H.color },
        { pos: [up[0], F1 + 0.05, up[1]], to: [cx, 1, zf + d * 4], yaw: Math.PI, color: H.color },
      );
      props.push({ kind: "model", name: "towerDoor", pos: [cx, 0, zf], yaw: toFront, color: H.color });
      labels.push({ pos: [cx, 4.6, zf + d * 1.6], title: H.name, subtitle: "Step on the pad, or fly in on a broom (B)", color: H.color });
      continue;
    }

    // The stair from the boys' floor to the girls', along the back wall: from
    // u0 to u1, behind a wall at w. Over it the floor is open as far as hole.
    const UP = { u0: 7, u1: 1.7, wall: 8.7, thick: 0.2, hole: 5.7 };
    // ---- Paneled walls and wooden floors on every floor ----
    // (Local walls, left to right as you look at them; which end is left
    // depends on which way round the tower is.)
    const paint = PAINT[house];
    const wall = (u0: number, w0: number, u1: number, w1: number, y: number, top: number, gaps: Gap[] = []) => {
      const [a, b] = [at(u0, w0), at(u1, w1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (sx * d < 0) kit.wall(a[0], a[1], b[0], b[1], y, top, paint, 1.15, gaps);
      else kit.wall(b[0], b[1], a[0], a[1], y, top, paint, 1.15, gaps.map(([p, q, high]): Gap => [len - q, len - p, high]).reverse());
    };
    for (const [y, top] of [[F1, F2 - 0.4], [F2, F3 - 0.4], [F3, ROOM_TOP]] as const) {
      const low = y === F1;
      wall(0, W, 0, 0, y, top); // the academy side
      wall(U, W, 0, W, y, top, low ? [[U - 5.6, U - 2.4]] : []); // the back (its fireplace)
      if (!low) wall(U, 0, U, W, y, top); // the outer side (downstairs it's the staircase)
      wall(0, 0, U, 0, y, top, low ? [[3.05, 6.95, 4.05]] : []); // the front (the broom arch)
      if (low) kit.planks(X(0), X(U - 1.8), Z(0), Z(W), F1);
      else if (y === F3) {
        kit.planks(X(0), X(U), Z(0), Z(UP.wall), F3);
        kit.planks(X(UP.hole), X(U), Z(UP.wall), Z(W), F3);
        kit.planks(X(0), X(UP.u1), Z(UP.wall), Z(W), F3);
      } else {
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
      for (const [u, w] of [[0.6, 0.6], [9.5, 10.5]]) {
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
    // (You can walk under it: that's where the stair from below comes up. A thin
    // wall keeps you from falling in from the side.)
    for (let i = 0; i < STEPS; i++) {
      const top = F1 + rise * (i + 1);
      const [w0, w1] = [S0 + i * run, S0 + (i + 1) * run];
      lbox(UST + 0.14, U, Math.max(F1, top - 0.45), top, w0, w1, STONE_LIGHT);
      lbox(UST, UST + 0.14, F1, top, w0, w1, STONE_LIGHT);
    }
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

    // ---- Up again, from the boys' floor to the girls' ----
    // Floors: the boys', leaving the stairwell open (u past UST, w up to S1),
    // and the girls', open over the second stair.
    lbox(0, UST, F2 - 0.4, F2, 0, W, FLOOR);
    lbox(UST, U, F2 - 0.4, F2, S1, W, FLOOR);
    const wb = UP.wall + UP.thick; // (the stair's side of the wall)
    lbox(0, U, F3 - 0.4, F3, 0, wb, FLOOR);
    lbox(UP.hole, U, F3 - 0.4, F3, wb, W, FLOOR);
    lbox(0, UP.u1, F3 - 0.4, F3, wb, W, FLOOR);
    {
      const n = 16;
      const long = (UP.u0 - UP.u1) / n;
      for (let i = 0; i < n; i++) lbox(UP.u1, UP.u0 - i * long, F2 + ((F3 - F2) * i) / n, F2 + ((F3 - F2) * (i + 1)) / n, wb, W, STONE_LIGHT);
    }
    // A wall across a room with a door in it: at w, from u0 to u1.
    const across = (u0: number, u1: number, y: number, top: number, door: [number, number], sides: [number, number] = [u0, u1]) => {
      const high = 2.7;
      lbox(u0, door[0], y, top, UP.wall, wb, STONE);
      lbox(door[1], u1, y, top, UP.wall, wb, STONE);
      lbox(door[0], door[1], y + high, top, UP.wall, wb, STONE);
      const gap: Gap = [u1 - door[1] - 0.06, u1 - door[0] + 0.06, high + 0.06];
      wall(u1, UP.wall, u0, UP.wall, y, top, [gap]);
      wall(sides[0], wb, sides[1], wb, y, top, [[door[0] - sides[0] - 0.06, door[1] - sides[0] + 0.06, high + 0.06]]);
      for (const [w, yaw] of [[UP.wall - 0.01, toFront], [wb + 0.01, toBack]] as const) {
        const [x, z] = at((door[0] + door[1]) / 2, w);
        kit.put("doorway3", x, y, z, yaw, { stretch: [(door[1] - door[0]) / 3, high / 3.4, 0.5], color: H.color, inside: true });
      }
    };
    const sign = (dorm: "boys" | "girls", u: number, y: number) => {
      const [x, z] = at(u, UP.wall + 0.45);
      labels.push({ pos: [x, y + 3.05, z], title: DORM_NAME[dorm], subtitle: H.name, color: H.color, near: 5, width: 1.7 });
    };
    // A bed with its trunk; its head to the academy side (-1) or the outer wall.
    const bed = (u: number, w: number, y: number, side: -1 | 1, color: string) => {
      const [x, z] = at(u, w);
      kit.bed(x, y, z, sx * side < 0 ? 0 : Math.PI, color);
      const [tx, tz] = at(u - side * 1.45, w);
      kit.in("trunk", tx, y, tz, side < 0 ? toOuter : toInner, { scale: 0.95, color: H.color });
      kit.solid([tx, y + 0.24, tz], [0.6, 0.48, 1]);
    };
    const night = (u: number, w: number, y: number) => {
      const [x, z] = at(u, w);
      kit.table(x, y, z, 0.46, 0.46, 0.62);
      props.push({ kind: "candle", pos: [x, y + 0.62, z], scale: 0.9 });
    };
    const desk = (u: number, w: number, y: number, seat: number) => {
      const [x, z] = at(u, w);
      kit.table(x, y, z, 1.4, 0.8, 0.82);
      kit.in("openBook", x - 0.25, y + 0.82, z, seat < w ? toFront : toBack, { color: H.color });
      props.push({ kind: "candle", pos: [x + 0.45, y + 0.82, z], scale: 1 });
      const [cx, cz] = at(u, seat);
      kit.chair(cx, y, cz, seat < w ? toBack : toFront, H.color);
    };
    const wardrobe = (u: number, w: number, y: number, yaw: number) => {
      const [x, z] = at(u, w);
      kit.in("wardrobe", x, y, z, yaw, { color: H.color });
      kit.solid([x, y + 1.3, z], [1.86, 2.6, 0.82]);
    };
    const brown = "#8a6a2a";

    // ---- The boys' dormitory ----
    {
      const top = F3 - 0.4;
      const side = UST - 0.1; // the wall along the stairwell
      lbox(side, UST, F2, top, 0, UP.wall, STONE);
      wall(side, 0, side, UP.wall, F2, top);
      wall(UST, S1, UST, 0, F2, top);
      across(0, UST, F2, top, [6.45, 7.95], [UP.u0, UST]);
      sign("boys", 7.2, F2);
      {
        const [x, z] = at(5.6, (wb + W) / 2);
        labels.push({ pos: [x, F2 + 3.3, z], title: DORM_NAME.girls, subtitle: "Up the stairs", color: H.color, near: 4.5, width: 1.5 });
      }
      for (const [i, w] of [0.9, 3.1, 5.3, 7.5].entries()) bed(1.15, w, F2, -1, i % 2 ? brown : H.color);
      for (const [i, w] of [1.7, 3.9, 6.1].entries()) bed(side - 1.15, w, F2, 1, i % 2 ? H.color : brown);
      for (const w of [2, 4.2, 6.4]) night(0.35, w, F2);
      for (const w of [2.8, 5]) night(side - 0.35, w, F2);
      desk(4.05, 0.55, F2, 1.4);
      wardrobe(4, UP.wall - 0.43, F2, toFront);
      const [rx, rz] = at(4.05, 4.6);
      kit.rug(rx, F2, rz, 2.2, 5, H.color);
      const [wx, wz] = at(2.7, 0);
      kit.glass(wx, F2 + 1.4, wz, toBack, 1.3);
      const [lx, lz] = at(U, 9.8);
      kit.glass(lx, F2 + 1.4, lz, toInner, 1.8);
      for (let w = 1.4; w < UP.wall; w += 2.2) lbox(0, side, top - 0.26, top, w - 0.12, w + 0.12, WOOD_DARK);
      const [cx3, cz3] = at(4.05, 4.7);
      props.push({ kind: "chandelier", pos: [cx3, top, cz3], size: [1, 1.1], light: true, inside: true });
      const [bx, bz] = at(5.5, 0.06);
      props.push({ kind: "banner", pos: [bx, top - 0.3, bz], yaw: toBack, size: [1.1, 2.2], color: H.color, name: H.emblem });
      const [qx, qz] = at(9.94, 5);
      props.push({ kind: "sconce", pos: [qx, F2 + 2.3, qz], yaw: toInner, light: true });
      const [ex, ez] = at(8.4, W - 0.02);
      props.push({ kind: "sconce", pos: [ex, F2 + 2.4, ez], yaw: toFront, light: true });
    }

    // ---- The girls' dormitory ----
    // It goes over both stairs, and has a corner of its own beside the second.
    {
      const top = ROOM_TOP;
      across(0, UP.hole + 0.1, F3, top, [0.12, 1.62], [0, UP.hole]);
      lbox(UP.hole, UP.hole + 0.1, F3, top, wb, W, STONE);
      wall(UP.hole + 0.1, W, UP.hole + 0.1, UP.wall, F3, top);
      wall(UP.hole, wb, UP.hole, W, F3, top);
      sign("girls", 0.87, F3);
      for (const [i, w] of [0.9, 3.0, 5.1].entries()) bed(1.15, w, F3, -1, i % 2 ? brown : H.color);
      for (const [i, w] of [0.9, 3.0, 5.1, 7.2].entries()) bed(U - 1.15, w, F3, 1, i % 2 ? H.color : brown);
      for (const w of [1.95, 4.05]) night(0.35, w, F3);
      for (const w of [1.95, 4.05, 6.15]) night(U - 0.35, w, F3);
      desk(5, 0.55, F3, 1.4);
      wardrobe(3.4, UP.wall - 0.43, F3, toFront);
      {
        // The corner: an armchair, books, something growing.
        const [x, z] = at(7.75, W - 0.3);
        kit.books(x, z, 3, toFront, F3, 3, 0.5, { inside: true });
        const [ax, az] = at(9.1, 9.9);
        kit.armchair(ax, F3, az, toInner, H.color);
        const [px, pz] = at(6.15, 9.5);
        kit.potted(px, F3, pz, 0.7);
      }
      const [rx, rz] = at(5, 4.5);
      kit.rug(rx, F3, rz, 3, 5, H.color);
      for (const u of [2.9, 7.1]) {
        const [wx, wz] = at(u, 0);
        kit.glass(wx, F3 + 1.4, wz, toBack, 1.5);
      }
      for (let w = 1.4; w < W; w += 2.2) lbox(w < UP.wall ? 0 : UP.hole, U, top - 0.3, top, w - 0.12, w + 0.12, WOOD_DARK);
      const [cx3, cz3] = at(5, 4.5);
      props.push({ kind: "chandelier", pos: [cx3, top, cz3], size: [1.1, 1.5], light: true, inside: true });
      const [bx, bz] = at(3.4, UP.wall - 0.06);
      props.push({ kind: "banner", pos: [bx, top - 0.3, bz], yaw: toFront, size: [1.3, 2.2], color: H.color, name: H.emblem });
      const [ex, ez] = at(3.2, W - 0.02);
      props.push({ kind: "sconce", pos: [ex, F3 + 1.6, ez], yaw: toFront, light: true });
    }
  }
  return { stations, labels, teleporters };
}
