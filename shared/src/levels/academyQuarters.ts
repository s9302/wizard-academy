// The Professors' Quarters: where the teachers sleep. A tall house with a steep
// roof at the north end of the Schoolroom Wing, three floors of it. You come in
// from the Steady Stair (the first corner up), or up the steps on its west side.
//
// On every floor: a landing with the stairs along its south wall, then a
// corridor with three rooms on either side, and somebody's name by each door.
// Who sleeps in which is in ROOMS; the timetables (client/src/npcs/castleLife.ts)
// send them there.

import { QUARTERS, SCHOOL_STAIR } from "./academyPlan.ts";
import { Furnisher, type Gap } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Label, PointLightDef, Prop, Station } from "./types.ts";

const WALL = "#857f99";
const STONE = "#8d8aa6";
const TIMBER = "#5a3626";
const PLUM = "#4a2a9e";
const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];

const Q = QUARTERS;
const [X0, X1] = [Q.x0 + Q.wall, Q.x1 - Q.wall]; // inside
const [ZN, ZS] = [Q.z0 + Q.wall, Q.z1 - Q.wall];
const THIN = 0.3; // the walls between the rooms
const LONG = (Q.landing - THIN - ZN - 2 * THIN) / 3; // the rooms, along the corridor
const DEEP = Q.hall[0] - THIN - X0; // ...and from their door to their window
const DOOR = { v: 1.1, half: 0.65, high: 2.6 };
const FRONT: [number, number] = [-75.8, -74.2]; // z of the front door

export type QuartersRoom = { who: string; name: string; note: string; cover: string; paint: string; color: string };
const room = (who: string, name: string, note: string, cover: string, paint: string, color: string): QuartersRoom => ({ who, name, note, cover, paint, color });
// Three on the west side, south to north, then three on the east; then the next floor.
export const ROOMS: QuartersRoom[] = [
  room("sprout", "Professor Sprout", "Mind the fern", "#3f7a3a", "#a8a878", "#9fdc7c"),
  room("hooch", "Madam Hooch", "Boots off", "#8a8f9c", "#7f94a8", "#d8dde8"),
  room("flitwick", "Professor Flitwick", "Do come in!", "#2f5fa0", "#8f86b0", "#8fb8ff"),
  room("snape", "Professor Snape", "No.", "#23232c", "#4a5a52", "#7fdcae"),
  room("lupin", "Professor Lupin", "Not at the full moon", "#8a5a32", "#a08a6c", "#e8c08a"),
  room("filch", "Mr. Filch", "I can hear you", "#5a5248", "#7a7264", "#c9bfa8"),

  room("vector", "Professor Vector", "Room 7. Naturally.", "#8c2a3c", "#a88f8a", "#ff9a9a"),
  room("babbling", "Professor Babbling", "Read the other way up", "#3a6a9a", "#8a9cac", "#9fd8ff"),
  room("burbage", "Professor Burbage", "Please ring the bell", "#c9a227", "#b8a888", "#ffe08a"),
  room("pomfrey", "Madam Pomfrey", "Only if it's bleeding", "#c8d4dc", "#9ab0b4", "#e8f4ff"),
  room("pince", "Madam Pince", "Shh", "#4a3a6a", "#7a6a5a", "#c9b8ff"),
  room("binns", "Professor Binns", "He hasn't needed it for years", "#9a9484", "#9a9484", "#d8d4c8"),

  room("dumbledore", "Professor Dumbledore", "Knock, and say a sweet", "#5a3a9e", "#6a6aa0", "#d0b8ff"),
  room("mcgonagall", "Professor McGonagall", "After nine: emergencies", "#1f5a3a", "#7a5a5a", "#8fe0a8"),
  room("trelawney", "Professor Trelawney", "She knew you'd come", "#8c2a6c", "#8a5a78", "#ff9ae0"),
  room("sinistra", "Professor Sinistra", "Asleep until three", "#26306b", "#4a5080", "#a8b8ff"),
  room("moody", "Mad-Eye Moody", "He can see you reading this", "#5a4a32", "#7a7060", "#ffb06a"),
  room("guest", "Next year's Defence teacher", "Don't unpack", "#7a3b9e", "#94879c", "#d8a8ff"),
];

// Places in a room: u meters in from its door's wall, v from its south wall.
type Laid = { f: number; side: 1 | -1; at: (u: number, v: number) => [number, number] };
function laid(k: number): Laid {
  const side = k % 6 < 3 ? -1 : 1;
  const south = Q.landing - THIN - (k % 3) * (LONG + THIN);
  return { f: Q.floors[Math.floor(k / 6)], side, at: (u, v) => [side < 0 ? Q.hall[0] - THIN - u : Q.hall[1] + THIN + u, south - v] };
}
const BED: [number, number] = [DEEP - 1.2, LONG - 0.87];
// For the timetables: the middle of everybody's bed.
export const quartersBeds = (): { who: string; at: [number, number, number] }[] =>
  ROOMS.map((r, k) => {
    const { f, at } = laid(k);
    const [x, z] = at(...BED);
    return { who: r.who, at: [x, f, z] };
  });

export function staffQuarters(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const candle = (x: number, y: number, z: number, scale = 1) => props.push({ kind: "candle", pos: [x, y, z], scale });
  const picture = (x: number, y: number, z: number, yaw: number, w: number, h: number, name: string) => props.push({ kind: "painting", pos: [x, y, z], yaw, size: [w, h], name, inside: true });
  const portrait = (x: number, y: number, z: number, yaw: number, w: number) => props.push({ kind: "portrait", pos: [x, y, z], yaw, size: [w, w * 1.3], inside: true });
  const [h0, h1] = Q.hall;
  const mid = (h0 + h1) / 2;
  const ground = Q.floors[0];
  const T = Q.stair;
  // The Steady Stair's first corner is this side of its north wall.
  const toStair: [number, number] = [SCHOOL_STAIR.x - SCHOOL_STAIR.half + SCHOOL_STAIR.wall + 0.05, SCHOOL_STAIR.x - SCHOOL_STAIR.half + SCHOOL_STAIR.wall + SCHOOL_STAIR.wide - 0.05];
  const top = Q.eaves;

  // ---- Walls and floors ----
  m.box(Q.x0, Q.x1, 0, ground - 0.4, Q.z0, Q.z1, WALL);
  m.wallX(Q.z1 - Q.wall, Q.z1, Q.x0, Q.x1, ground - 0.4, top, WALL, [[...toStair, ground, ground + 2.8]]);
  m.wallX(Q.z0, Q.z0 + Q.wall, Q.x0, Q.x1, ground - 0.4, top, WALL);
  m.wallZ(Q.x0, X0, ZN, ZS, ground - 0.4, top, WALL, [[...FRONT, ground, ground + 2.7]]);
  m.wallZ(X1, Q.x1, ZN, ZS, ground - 0.4, top, WALL);
  const well: Rect = [T.open[0], T.x1, ZS - T.wide - 0.05, ZS];
  for (const [n, y] of [...Q.floors, top].entries()) m.slab(y - 0.4, y, X0, X1, ZN, ZS, STONE, n === 1 || n === 2 ? [well] : []);

  Q.floors.forEach((f, floor) => {
    const up = f + Q.high; // the ceiling
    const paint = ["#a8906c", "#8f7f9c", "#6f8a86"][floor];
    const doors = [0, 1, 2].map((i) => Q.landing - THIN - i * (LONG + THIN) - DOOR.v);
    // The corridor's walls, the landing's, and those between the rooms.
    for (const x of [h0 - THIN, h1]) m.wallZ(x, x + THIN, ZN, Q.landing, f, up, WALL, doors.map((z): Rect => [z - DOOR.half, z + DOOR.half, f, f + DOOR.high]));
    for (const [a, b] of [[X0, h0 - THIN], [h1 + THIN, X1]]) {
      for (let i = 0; i < 3; i++) {
        const z = Q.landing - i * (LONG + THIN);
        m.box(a, b, f, up, z - THIN, z, WALL);
      }
    }
    kit.planks(X0, X1, ZN, Q.landing, f, "#6e4a30");
    // Paneling: the landing, then the corridor.
    const [front, stair]: Gap[][] = floor ? [[], []] : [[[ZS - FRONT[1] - 0.15, ZS - FRONT[0] + 0.15, 2.8]], [[X1 - toStair[1] - 0.12, X1 - toStair[0] + 0.12, 2.9]]];
    kit.wall(X1, ZS, X0, ZS, f, up, paint, 1.2, stair);
    kit.wall(X0, ZS, X0, Q.landing, f, up, paint, 1.2, front);
    kit.wall(X0, Q.landing, h0, Q.landing, f, up, paint, 1.2);
    kit.wall(h1, Q.landing, X1, Q.landing, f, up, paint, 1.2);
    kit.wall(X1, Q.landing, X1, ZS, f, up, paint, 1.2);
    const gaps = (from: number, sign: 1 | -1): Gap[] => doors.map((z): Gap => [sign * (z - from) - DOOR.half - 0.12, sign * (z - from) + DOOR.half + 0.12, DOOR.high + 0.1]).sort((a, b) => a[0] - b[0]);
    kit.wall(h0, Q.landing, h0, ZN, f, up, paint, 1.2, gaps(Q.landing, -1));
    kit.wall(h1, ZN, h1, Q.landing, f, up, paint, 1.2, gaps(ZN, 1));
    kit.wall(h0, ZN, h1, ZN, f, up, paint, 1.2);
    kit.glass(mid, f + 1.35, ZN, S, 1.5);
    const cloth = ["#7a3a2a", "#4a3a7a", "#2a5a5a"][floor];
    for (let i = 0; i < 3; i++) kit.rug(mid, f + 0.01, Q.landing - 0.6 - (i + 0.5) * 4.75, 1.5, 4.5, cloth);
    for (const z of [Q.landing - 0.2, ...doors.map((d) => d - 2.6)]) m.box(h0, h1, up - 0.26, up, z - 0.12, z + 0.12, TIMBER);
    for (const [i, z] of doors.entries()) {
      for (const s of [-1, 1]) {
        const x = s < 0 ? h0 : h1;
        props.push({ kind: "sconce", pos: [x - s * 0.1, f + 2.3, z - 1.35], yaw: s < 0 ? E : W, light: false });
        portrait(x - s * 0.1, f + 2.3, z - 2.6, s < 0 ? E : W, 0.75 + ((i + floor) % 2) * 0.15);
        const who = ROOMS[floor * 6 + (s < 0 ? 0 : 3) + i];
        kit.put("doorway3", s < 0 ? h0 - THIN / 2 : h1 + THIN / 2, f, z, s < 0 ? E : W, { stretch: [(2 * DOOR.half) / 3, DOOR.high / 3.4, 0.6], color: who.cover, inside: true });
        labels.push({ pos: [x - s * 0.6, f + 3.35, z], title: who.name, subtitle: who.note, color: who.color, near: 4, width: 1.15 });
      }
    }
    for (const z of [Q.landing - 4, Q.landing - 11.5]) lights.push({ pos: [mid, f + 3.2, z], color: "#ffd09a", intensity: 11, distance: 9 });

    // ---- The landing ----
    props.push({ kind: "chandelier", pos: [59.4, up, -76.4], size: [0.8, 0.9], light: false, inside: true });
    lights.push({ pos: [59.4, f + 3, -76.2], color: "#ffd09a", intensity: 20, distance: 12 });
    if (floor < 2) {
      // Up to the next floor.
      const z = ZS - T.wide / 2;
      const rise = Q.floors[floor + 1] - f;
      m.steps(T.x0, z, 1, 0, T.x1 - T.x0, T.wide, f, f + rise, 17, TIMBER, 0.42);
      const run = T.x1 - T.x0;
      const side = ZS - T.wide + 0.06;
      boxes.push({ pos: [(T.x0 + T.x1) / 2, f + rise / 2 + 1.1, side], size: [Math.hypot(run, rise), 0.1, 0.1], color: TIMBER, rot: [0, 0, Math.atan2(rise, run)] });
      for (let i = 0; i < 11; i++) {
        const [x, foot] = [T.x0 + ((i + 0.5) * run) / 11, f + ((i + 0.5) * rise) / 11];
        m.box(x - 0.04, x + 0.04, foot, foot + 1.12, side - 0.04, side + 0.04, TIMBER);
      }
    }
    if (floor) {
      kit.rail(T.open[0], ZS - T.wide - 0.18, T.x1, ZS - T.wide - 0.18, f);
      kit.rail(T.open[0] - 0.14, ZS, T.open[0] - 0.14, ZS - T.wide - 0.18, f);
    }
    if (floor === 0) {
      kit.fireplace(54.9, f, Q.landing, S, 0.66);
      kit.in("coatStand", 65, f, -73.9, W);
      kit.solid([65, f + 1, -73.9], [0.5, 2, 0.5]);
      picture(63.6, f + 2.1, Q.landing + 0.09, S, 2, 1.5, "staffnotices");
      kit.in("bench", 61.3, f, Q.landing + 0.45, S, { stretch: [0.8, 1, 1] });
      kit.solid([61.3, f + 0.25, Q.landing + 0.45], [1.6, 0.5, 0.6]);
    } else if (floor === 1) {
      kit.books(54.4, Q.landing + 0.3, 4, S, f, 3, 0.5, { inside: true });
      kit.armchair(53, f, -75.6, E, "#5a3a6a");
      kit.armchair(55, f, -75.6, W, "#3f5a4a");
      kit.table(54, f, -75.6, 0.6, 0.7, 0.6);
      kit.in("teaSet", 54, f + 0.6, -75.6, 0.6, { color: "#8c2a3c" });
      kit.potted(65, f, Q.landing + 0.6, 0.7);
    } else {
      props.push({ kind: "globe", pos: [53, f, Q.landing + 0.8] });
      kit.solid([53, f + 0.8, Q.landing + 0.8], [0.9, 1.6, 0.9]);
      kit.rug(54.8, f + 0.01, -75.7, 4, 3, "#26306b");
      for (const x of [56.9, 60.7]) {
        props.push({ kind: "armor", pos: [x, f, Q.landing + 0.5], yaw: S, color: "#5a3a9e" });
        kit.solid([x, f + 1, Q.landing + 0.5], [0.7, 2, 0.7]);
      }
      kit.in("bench", 64, f, Q.landing + 0.45, S);
      kit.solid([64, f + 0.25, Q.landing + 0.45], [2, 0.5, 0.6]);
    }
    if (floor) kit.glass(X0, f + 1.35, -75.4, E, 1.5);
    kit.glass(X1, f + 1.35, -75.8, W, 1.5);
  });

  // ---- The rooms ----
  ROOMS.forEach((r, k) => {
    const { f, side, at } = laid(k);
    const up = f + Q.high;
    const [inward, outward] = side < 0 ? [E, W] : [W, E]; // from the window to the door, and back
    // Paneling: each wall from its left end to its right as you face it.
    const corners = [[0, 0], [DEEP, 0], [DEEP, LONG], [0, LONG], [0, 0]] as [number, number][];
    if (side > 0) corners.reverse();
    for (let i = 0; i < 4; i++) {
      const [a, b] = [corners[i], corners[i + 1]];
      const [p, q] = [at(...a), at(...b)];
      const byDoor = a[0] === 0 && b[0] === 0;
      const from = Math.abs(a[1] - DOOR.v);
      kit.wall(p[0], p[1], q[0], q[1], f, up, r.paint, 1.1, byDoor ? [[from - DOOR.half - 0.1, from + DOOR.half + 0.1, DOOR.high + 0.1]] : []);
    }
    const put = (name: string, u: number, v: number, yaw: number, high: number, look: Partial<Prop> = {}) => {
      const [x, z] = at(u, v);
      kit.in(name, x, f + high, z, yaw, look);
    };
    const solid = (u: number, v: number, along: number, across: number, high: number) => {
      const [x, z] = at(u, v);
      kit.solid([x, f + high / 2, z], [along, high, across]);
    };
    const table = (u: number, v: number, w: number, d: number, h: number) => {
      const [x, z] = at(u, v);
      kit.table(x, f, z, w, d, h);
    };
    const light = (u: number, v: number, high: number) => {
      const [x, z] = at(u, v);
      candle(x, f + high, z, 0.9);
    };

    // The bed, a chest at its foot, a candle beside it.
    const [bx, bz] = at(...BED);
    kit.bed(bx, f, bz, side < 0 ? 0 : Math.PI, r.cover);
    put("trunk", BED[0] - 1.45, BED[1], inward, 0, { scale: 0.95, color: r.cover });
    solid(BED[0] - 1.45, BED[1], 0.6, 1, 0.48);
    table(DEEP - 0.3, BED[1] - 0.98, 0.46, 0.46, 0.62);
    light(DEEP - 0.3, BED[1] - 0.98, 0.62);
    // A desk at the window.
    const [gx, gz] = at(DEEP, 1.45);
    kit.glass(gx, f + 1.35, gz, inward, 1.5);
    put("desk", DEEP - 0.5, 1.45, inward, 0, { stretch: [0.42, 0.88, 0.5], color: r.cover });
    solid(DEEP - 0.5, 1.45, 0.86, 1.7, 0.84);
    put("deskSet", DEEP - 0.5, 1.6, inward, 0.88, { scale: 0.66 });
    const [cx, cz] = at(DEEP - 1.3, 1.45);
    kit.chair(cx, f, cz, outward, r.cover);
    // A wardrobe behind the door, books beside it, a rug.
    put("wardrobe", 1.05, LONG - 0.42, S, 0, { color: r.cover });
    solid(1.05, LONG - 0.42, 1.86, 0.82, 2.6);
    const [sx, sz] = at(0.27, 2.9);
    kit.books(sx, sz, 1.6, outward, f, 2.7, 0.44, { inside: true });
    const [rx, rz] = at(2.3, 2.3);
    kit.rug(rx, f + 0.01, rz, 2.4, 1.8, r.cover);
    for (const v of [0.9, 2.4, 3.9]) {
      const [x, z] = at(DEEP / 2, v);
      m.box(x - DEEP / 2, x + DEEP / 2, up - 0.24, up, z - 0.1, z + 0.1, TIMBER);
    }
    {
      const [x, z] = at(2.5, 2.4);
      lights.push({ pos: [x, f + 2.8, z], color: r.who === "snape" ? "#a8e0b8" : r.who === "trelawney" ? "#ffa8b8" : "#ffcf98", intensity: 15, distance: 7.5 });
    }

    // And what makes it theirs, against the south wall (facing N).
    const [U, V] = [2.5, 0.45];
    const wall = (name: string, w = 1.3, h = 0.95) => {
      const [x, z] = at(U, 0.09);
      picture(x, f + 2.55, z, N, w, h, name);
    };
    const on = (name: string, high: number, look: Partial<Prop> = {}, u = U) => put(name, u, V, N, high, look);
    switch (r.who) {
      case "sprout":
        for (const [u, s] of [[1.75, 0.8], [3.2, 0.65]]) {
          const [x, z] = at(u, V + 0.05);
          kit.potted(x, f, z, s);
        }
        put("fern", U, V, 1, 0, { scale: 1.1 });
        wall("landscape|Greenhouse Three, before it got out");
        break;
      case "hooch":
        on("trophy", 0, { scale: 0.95 }, U + 0.35);
        on("trophy", 0, { scale: 0.75 }, U - 0.5);
        solid(U, V, 1.5, 0.6, 1.3);
        wall("castle|From above, where it looks best", 1.5, 1.05);
        break;
      case "flitwick":
        on("harp", 0, { scale: 0.75 }, U + 0.5);
        solid(U + 0.5, V, 0.8, 0.5, 1.3);
        on("bookPile", 0, {}, U - 0.5); // (to reach the harp)
        solid(U - 0.5, V, 0.35, 0.4, 0.6);
        break;
      case "snape":
        on("potionShelf", 0, {});
        solid(U, 0.3, 1.9, 0.5, 2.3);
        break;
      case "lupin":
        table(U, V, 0.8, 0.7, 0.75);
        on("gramophone", 0.75, {});
        wall("night|No. Not that one. Take it down.", 1.2, 0.85);
        break;
      case "filch":
        on("larderCrate1", 0, {}, U - 0.4);
        on("larderCrate2", 0, {}, U + 0.65);
        solid(U + 0.1, V, 2, 0.8, 0.45);
        on("shackles", 1.9, {});
        break;
      case "vector":
        on("abacus", 0, {});
        solid(U, V, 1.3, 0.5, 1.4);
        break;
      case "babbling":
        on("runeStone2", 0, { scale: 0.75 });
        solid(U, V, 1, 0.5, 1.7);
        break;
      case "burbage":
        on("television", 0, {});
        solid(U, V, 0.9, 0.6, 1.1);
        wall("seascape|\"Wish you were here\", from a place called Slough");
        break;
      case "pomfrey":
        table(U, V, 1.5, 0.55, 0.8);
        on("towels", 0, {}, U + 1.3);
        on("teaSet", 0.8, { color: "#8fb0c0" });
        wall("staffnotices", 1.2, 0.9);
        break;
      case "pince": {
        const [x, z] = at(U, 0.27);
        kit.books(x, z, 2.6, N, f, 3.2, 0.44, { inside: true });
        break;
      }
      case "binns": {
        const [x, z] = at(U, V + 0.1);
        kit.armchair(x, f, z, N, "#8a8474");
        wall("castle|1750-something", 1.2, 0.85);
        break;
      }
      case "dumbledore": {
        const [x, z] = at(U, V);
        kit.table(x, f, z, 1.1, 0.7, 0.75);
        props.push({ kind: "orrery", pos: [x, f + 0.75, z], scale: 0.6 });
        wall("stars|The ones that listen", 1.6, 1.1);
        break;
      }
      case "mcgonagall": {
        table(U, V, 1.4, 0.6, 0.8);
        on("tortoisePot", 0.8, {}, U - 0.4);
        on("birdCage", 0.8, { scale: 0.7 }, U + 0.4);
        wall("landscape|Home, in the rain", 1.4, 1);
        break;
      }
      case "trelawney":
        put("seerTable", U, V + 0.25, 0, 0, { color: "#7a2a4a" });
        solid(U, V + 0.25, 0.9, 0.9, 0.56);
        put("crystalBall", U, V + 0.25, 0, 0.56);
        break;
      case "sinistra":
        put("telescope", U, V + 0.15, side < 0 ? W : E, 0);
        solid(U, V + 0.15, 0.5, 0.5, 1.6);
        wall("stars|Tonight", 1.6, 1.1);
        break;
      case "moody":
        put("desireMirror", U, 0.35, N, 0, { scale: 0.8 }); // (a Foe-Glass. He checks it a lot.)
        solid(U, 0.35, 1.5, 0.45, 2.6);
        break;
      default:
        on("coatStand", 0);
        solid(U, V, 0.5, 0.5, 2);
        wall("dragon|Welcome to the post!", 1.3, 0.95);
    }
  });

  // ---- Outside ----
  // The front door, and its steps down past the foot of the bridge.
  const [dn, ds] = FRONT;
  const out = Q.x0 - 1.4;
  m.box(out, Q.x0, 0, ground, dn, ds, STONE);
  m.steps((out + Q.x0) / 2, ds + 2.6, 0, -1, 2.6, 1.4, 0, ground, 8, STONE);
  kit.rail(out, dn + 0.13, Q.x0, dn + 0.13, ground);
  kit.rail(out + 0.13, ds, out + 0.13, dn, ground);
  kit.put("doorway3", Q.x0 + Q.wall / 2, ground, (dn + ds) / 2, W, { stretch: [1.6 / 3, 2.7 / 3.4, 1.3], color: PLUM });
  kit.put("doorway3", (toStair[0] + toStair[1]) / 2, ground, Q.z1 - 0.05, S, { stretch: [1.3 / 3, 2.8 / 3.4, 1.9], color: PLUM, inside: true });
  Q.floors.forEach((f, floor) => {
    const windows = [0, 1, 2].map((i) => Q.landing - THIN - i * (LONG + THIN) - 1.45);
    const pane = { stretch: [0.8, 0.66, 1] as [number, number, number] };
    for (const z of windows) for (const [x, yaw] of [[Q.x0, W], [Q.x1, E]]) kit.put("window2", x, f + 1.1, z, yaw, pane);
    kit.put("window2", Q.x1, f + 1.1, -75.8, E, pane);
    if (floor) kit.put("window2", Q.x0, f + 1.1, -75.4, W, pane);
    kit.put("window2", mid, f + 1.1, Q.z0, N, pane);
  });
  for (const y of [...Q.floors.map((f) => f - 0.3), top - 0.3]) {
    if (y > ground) kit.row("string", 4, Q.x0, Q.z0, Q.x0, Q.z1, y);
    if (y > ground) kit.row("string", 4, Q.x1, Q.z1, Q.x1, Q.z0, y);
    if (y > ground) kit.row("string", 4, Q.x1, Q.z0, Q.x0, Q.z0, y);
  }
  kit.row("plinth", 4, Q.x0, Q.z0, Q.x0, dn, 0);
  kit.row("plinth", 4, Q.x1, Q.z1, Q.x1, Q.z0, 0);
  kit.row("plinth", 4, Q.x1, Q.z0, Q.x0, Q.z0, 0);
  // The roof: the library's, smaller. (That one's feet are at 17 m and its
  // ridge at 28.6, half its width 11.1.)
  {
    const half = (Q.x1 - Q.x0) / 2;
    const cx = (Q.x0 + Q.x1) / 2;
    const k: [number, number] = [half / 11.1, (Q.ridge - top) / 11.6];
    const y = top - 17 * k[1];
    const long = (Q.z1 - Q.z0) / 2;
    for (const e of [0.5, 1.5]) kit.put("libraryRoof", cx, y, Q.z0 + e * long, 0, { stretch: [k[0], k[1], (long + 0.01) / 12] });
    kit.put("libraryGable", cx, y, Q.z0, N, { stretch: [k[0], k[1], 1] });
    kit.put("libraryGable", cx, y, Q.z1, S, { stretch: [k[0], k[1], 1] });
    const high = Q.ridge - top;
    for (const s of [-1, 1]) boxes.push({ pos: [cx + (s * half) / 2, top + high / 2, (Q.z0 + Q.z1) / 2], size: [Math.hypot(high, half), 0.3, Q.z1 - Q.z0], color: "#000000", invisible: true, rot: [0, 0, -s * Math.atan2(high, half)] });
    for (const z of [Q.z0 + 0.35, Q.z1 - 0.35]) for (let i = 0; i < 5; i++) kit.solid([cx, top + (high * (i + 0.5)) / 5, z], [2 * half * (1 - (i + 0.5) / 5), high / 5, 0.7]);
  }

  labels.push(
    { pos: [out + 0.4, ground + 3.5, (dn + ds) / 2], title: "The Professors' Quarters", subtitle: "Quietly, please", color: "#ffd25a", near: 12, width: 3 },
    { pos: [Q.hall[1] + 1.65, ground + 3.6, Q.landing + 0.6], yaw: S, title: "The Professors' Quarters", subtitle: "Sprout · Hooch · Flitwick · Snape · Lupin · Filch", color: "#ffd25a", near: 7, width: 2.6 },
    { pos: [Q.hall[1] + 1.65, Q.floors[1] + 3.6, Q.landing + 0.6], yaw: S, title: "First floor", subtitle: "Vector · Babbling · Burbage · Pomfrey · Pince · Binns", color: "#ffd25a", near: 7, width: 2.6 },
    { pos: [Q.hall[1] + 1.65, Q.floors[2] + 3.6, Q.landing + 0.6], yaw: S, title: "Second floor", subtitle: "Dumbledore · McGonagall · Trelawney · Sinistra · Moody", color: "#ffd25a", near: 7, width: 2.6 },
  );
  return { stations: [{ id: "quarters", kind: "tablet", pos: [63.6, ground, Q.landing + 1.1], label: "The house rules", tablet: "quarters" }], labels, lights };
}
