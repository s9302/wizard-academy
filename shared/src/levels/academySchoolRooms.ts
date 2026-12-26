// What's in the Schoolroom Wing (academySchool.ts): seven classrooms, the
// teachers' lounge, a bathroom nobody uses any more, Divination up in its tower,
// and the astronomers' instruments on the roof.
//
// Every classroom is laid out from the wall its blackboard is on: `v` meters
// from there into the room. (flip: that's the south wall, not the north one.)

import { L1, L2, L3, SCHOOL, SEER, SINKS } from "./academyPlan.ts";
import { stallSolid, tileFloor } from "./academyBaths.ts";
import { Furnisher, type Gap } from "./furnish.ts";
import type { Box, Label, PointLightDef, Prop, Station } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const SLAB = 0.5;
const X0 = SCHOOL.hall + 0.4; // the rooms, from their door's wall to the windows
const X1 = SCHOOL.x1 - 0.8;
const MID = (X0 + X1) / 2;
const COLUMNS = [61.3, 65.3]; // where the desks stand
const LONG = 12.2; // how deep the rooms are

// The row a desk is in: how far it is from the blackboard.
const ROWS = [4.7, 7, 9.3];
// Where the astronomers' telescopes stand on the roof.
export const TELESCOPES: [number, number][] = [[66.4, -62.4], [66.4, -57.6], [66.4, -52.8], [66.4, -48], [56.6, -61], [56.6, -46.4]];
export const SPHERE: [number, number] = [61.4, -54.6];
// Divination: five little tables, and the cushions round each.
export const SEER_TABLES: [number, number][] = [[60.3, -33.6], [64.6, -34], [62.5, -30.1], [59.3, -29.2], [66.3, -29.5]];

type Room = { y: number; i: number; flip?: boolean };

export function schoolRooms(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[] } {
  const kit = new Furnisher(boxes, props);
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const candle = (x: number, y: number, z: number, scale = 1) => props.push({ kind: "candle", pos: [x, y, z], scale });
  const picture = (x: number, y: number, z: number, yaw: number, w: number, h: number, name: string) => props.push({ kind: "painting", pos: [x, y, z], yaw, size: [w, h], name, inside: true });
  const chandelier = (x: number, y: number, z: number, r = 1.3, chain = 1.9) => props.push({ kind: "chandelier", pos: [x, y, z], size: [r, chain], light: false, inside: true });
  const tablet = (id: string, x: number, y: number, z: number, label: string) => stations.push({ id, kind: "tablet", pos: [x, y, z], label, tablet: id });

  // ---- What the rooms have in common ----

  // Its walls, windows and light, and what's the way to where in it.
  const room = ({ y, i, flip }: Room, paint: string, light = "#ffd7a0", lamps?: [number, number][], tiled = false) => {
    const [z0, z1] = SCHOOL.rooms[i];
    const top = y + L1 - SLAB;
    const f = y || 0.04;
    const door = SCHOOL.doors[i];
    const [panel, low] = tiled ? [1.6, "tileWall"] as const : [1.2, "wainscot"] as const;
    kit.wall(X0, z0, X1, z0, f, top, paint, panel, [], low);
    kit.wall(X1, z0, X1, z1, f, top, paint, panel, [], low);
    kit.wall(X1, z1, X0, z1, f, top, paint, panel, [], low);
    kit.wall(X0, z1, X0, z0, f, top, paint, panel, [[z1 - door - 1.35, z1 - door + 1.35, 3.3]], low);
    for (const dz of [-3.7, 0, 3.7]) kit.glass(X1, y + 1.7, (z0 + z1) / 2 + dz, W, 2.1);
    for (const [x, z] of lamps ?? [[61.4, (z0 + z1) / 2], [65, (z0 + z1) / 2]]) chandelier(x, top, z);
    lights.push({ pos: [MID, y + 4.4, (z0 + z1) / 2], color: light, intensity: 34, distance: 17 });
    return { f, top, z: (v: number) => (flip ? z1 - v : z0 + v), out: flip ? N : S, back: flip ? S : N, side: flip ? -1 : 1 };
  };
  type Laid = ReturnType<typeof room>;

  // The blackboard, and the teacher's desk to one side in front of it.
  const board = (r: Laid, what: string, cloth: string, x = 65.2) => {
    picture(MID, r.f + 2.75, r.z(0.09), r.out, 5, 2.6, `blackboard:${what}`);
    kit.in("desk", x, r.f, r.z(1.75), r.out, { stretch: [0.65, 1, 0.7], color: cloth });
    kit.solid([x, r.f + 0.51, r.z(1.75)], [2.7, 1.02, 1.2]);
    kit.chair(x, r.f, r.z(0.8), r.out, cloth, true);
    kit.in("deskSet", x + 0.55, r.f + 1.03, r.z(1.75), r.out, { scale: 0.75 });
    candle(x - 1.05, r.f + 1.02, r.z(1.6), 1.1);
  };
  // Desks for two, their chairs behind them.
  const desks = (r: Laid, cloth: string, rows = ROWS, columns = COLUMNS) => {
    for (const v of rows) {
      for (const x of columns) {
        kit.in("schoolDesk", x, r.f, r.z(v), r.back);
        kit.solid([x, r.f + 0.39, r.z(v)], [1.9, 0.78, 0.6]);
        for (const d of [-0.46, 0.46]) kit.chair(x + d, r.f, r.z(v + 0.66), r.back, cloth);
      }
    }
  };
  // Something on the desks: what(k) for each seat, counted from the front.
  const onDesks = (r: Laid, put: (x: number, y: number, z: number, k: number) => void, rows = ROWS) => {
    rows.flatMap((v) => COLUMNS.flatMap((x) => [-0.46, 0.46].map((d): [number, number] => [x + d * 0.5, v]))).forEach(([x, v], k) => put(x, r.f + 0.79, r.z(v - 0.2), k));
  };
  // Bookcases along the wall at the back of the room.
  const shelves = (r: Laid, x: number, len: number, h = 3.6) => kit.books(x, r.z(LONG - 0.3), len, r.back, r.f, h, 0.55, { inside: true });
  const sign = (r: Laid, z: number, title: string, subtitle: string, color: string, width?: number) => labels.push({ pos: [SCHOOL.hall - 1, r.f + 4.45, z], yaw: W, title, subtitle, color, near: 11, width }); // (in the corridor)
  const armor = (x: number, y: number, z: number, yaw: number, color: string) => {
    props.push({ kind: "armor", pos: [x, y, z], yaw, color });
    kit.solid([x, y + 1, z], [0.7, 2, 0.7]);
  };

  // ---- The corridors ----
  const { x0, hall, z0: north, z1: south } = SCHOOL;
  const [zn, zs] = [north + 0.8, south - 0.8];
  const DOORS = ["#c8823c", "#7a3b9e", "#3a7a5a", "#5a7ac8", "#c8a23c", "#7a8a9a", "#b0486a", "#c0402a", "#5a5a6a"];
  [0, L1, L2].forEach((y, floor) => {
    const f = y || 0.04;
    const top = y + L1 - SLAB;
    const paint = ["#b39a7c", "#8fa0b0", "#a58fa0"][floor];
    const { stairs, range } = SCHOOL.ways;
    const doorways = (from: number, sign: 1 | -1): Gap[] => SCHOOL.doors.map((z): Gap => [sign * (z - from) - 1.35, sign * (z - from) + 1.35, 3.3]).sort((a, b) => a[0] - b[0]);
    const west: Gap[] = [[zs - stairs - 1.65, zs - stairs + 1.65, 3.9]];
    if (floor) west.push([zs - range - 1.35, zs - range + 1.35, 3.3]);
    kit.wall(x0, zs, x0, zn, f, top, paint, 1.2, west);
    kit.wall(hall, zn, hall, zs, f, top, paint, 1.2, doorways(zn, 1));
    kit.wall(hall, zs, x0, zs, f, top, paint, 1.2, floor > 1 ? [] : [[hall - x0 - 1.6 - 1.25, hall - x0 - 1.6 + 1.25, 3.1]]);
    kit.wall(x0, zn, hall, zn, f, top, paint, 1.2, [[0.65, 2.2, 2.9]]);
    for (let k = 0; k < 7; k++) kit.rug((x0 + hall) / 2, f, zn + 1.6 + (k + 0.5) * 4.9, 1.7, 4.6, ["#7a3a2a", "#2f4f7a", "#5a3a6a"][floor]);
    SCHOOL.doors.forEach((z, i) => kit.put("doorway3", hall + 0.2, y, z, W, { stretch: [2.4 / 3, 3.2 / 3.4, 0.8], color: DOORS[floor * 3 + i], inside: true }));
    if (floor > 1) kit.glass(x0 + 1.6, y + 1.8, zs, N, 1.8);
    // Between the doors: a bench, someone in armor, pictures of nobody you've heard of.
    for (const [k, z] of [-40.2, -52.8].entries()) {
      if ((floor + k) % 2) armor(hall - 0.5, f, z, W, ["#8c2a3c", "#1f4f9e", "#2f7d4f"][floor]);
      else {
        kit.in("bench", hall - 0.45, f, z, W);
        kit.solid([hall - 0.45, f + 0.25, z], [0.7, 0.5, 2]);
      }
      props.push({ kind: "sconce", pos: [hall - 0.1, f + 3.2, z + 1.9], yaw: W, light: false }, { kind: "sconce", pos: [hall - 0.1, f + 3.2, z - 1.9], yaw: W, light: false });
    }
    [[-31, 1], [-33.6, 0.85], [-44, 1.1], [-46.8, 0.9], [-49.4, 1], [-57.4, 0.9], [-60, 1.15], [-62.8, 0.9]].forEach(([z, w], k) => props.push({ kind: "portrait", pos: [x0 + 0.1, f + 2.5 + (k % 3) * 0.25, z], yaw: E, size: [w, w * 1.3], inside: true }));
    kit.potted(x0 + 0.65, f, floor > 1 ? zs - 0.7 : -29.8, 0.75);
    kit.potted(hall - 0.6, f, zn + 0.7, 0.7);
  });
  labels.push(
    { pos: [x0 + 1.6, 4.9, -39], title: "The Schoolroom Wing", subtitle: "Defence · Teachers · Transfiguration", color: "#ffd25a", near: 14 },
    { pos: [x0 + 1.6, L1 + 4.9, -39], title: "First floor", subtitle: "History · Music · Runes", color: "#ffd25a", near: 12 },
    { pos: [x0 + 1.6, L2 + 4.9, -39], title: "Second floor", subtitle: "Arithmancy · Muggle Studies", color: "#ffd25a", near: 12 },
    { pos: [x0 + 1.5, 3.9, zn + 0.6], title: "The Steady Stair", subtitle: "It has never moved. Ask it why.", color: "#c9c3e0", near: 9, width: 3 },
  );

  // ---- Defence Against the Dark Arts ----
  {
    const r = room({ y: 0, i: 0, flip: true }, "#6f6a86", "#e8c8a0", [[MID, -29.7], [MID, -38.7]]); // (clear of the dragon)
    const z = SCHOOL.doors[0];
    board(r, "defence", "#7a3a2a");
    desks(r, "#5a4a7a");
    onDesks(r, (x, y, w, k) => k % 3 === 1 && kit.in("openBook", x, y, w, r.back, { color: "#3a2a4a", scale: 0.8 }));
    kit.in("dragonBones", MID, r.f + 4.7, r.z(6.1), r.out);
    // Something in a tank, something in a cage, and a wardrobe for practice.
    kit.in("vivarium", X0 + 0.55, r.f, r.z(2.4), E);
    kit.solid([X0 + 0.55, r.f + 0.85, r.z(2.4)], [0.85, 1.7, 1.9]);
    lights.push({ pos: [X0 + 1.5, r.f + 1.8, r.z(2.4)], color: "#9adfb0", intensity: 6, distance: 5 });
    kit.table(X0 + 0.6, r.f, r.z(10.4), 0.8, 2, 0.8);
    kit.in("birdCage", X0 + 0.6, r.f + 0.8, r.z(10.9), 0.4, { scale: 1.15 });
    kit.in("birdCage", X0 + 0.55, r.f + 0.8, r.z(9.9), 1.4, { scale: 0.85 });
    armor(X1 - 0.7, r.f, r.z(LONG - 0.8), W + 0.5 * r.side, "#4a4a5a");
    shelves(r, 62, 6);
    picture(X0 + 0.09, r.f + 3.4, r.z(3.2), E, 1.7, 1.5, "dragon|Before");
    sign(r, z, "Defence", "Against the Dark Arts", "#ff9a5a");
  }

  // ---- The teachers' lounge ----
  {
    const [z0, z1] = SCHOOL.rooms[1];
    const r = room({ y: 0, i: 1 }, "#7d4a3c", "#ffc890");
    const f = r.f;
    kit.planks(X0, X1, z0, z1, f);
    const fire = -46.5;
    kit.fireplace(X1, f, fire, W);
    kit.rug(64.4, f + 0.01, fire, 4.6, 5.6, "#6e2a3a");
    // Round the fire: a sofa with its back to the door, armchairs either side.
    kit.armchair(62.2, f, fire, E, "#7a2f3f", 3);
    kit.armchair(64.1, f, fire - 2.3, S, "#3f5a4a");
    kit.armchair(65.5, f, fire - 2.3, S, "#6a5a2f");
    kit.armchair(64.1, f, fire + 2.3, N, "#4a3f6a");
    kit.armchair(65.5, f, fire + 2.3, N, "#6a3f2f");
    kit.in("chessTable", 64.1, f, fire);
    kit.solid([64.1, f + 0.36, fire], [0.8, 0.72, 0.8]);
    // Letters, notices, cloaks.
    kit.in("pigeonholes", 65.6, f, z0, S);
    kit.solid([65.6, f + 1.5, z0 + 0.26], [2.6, 3, 0.52]);
    picture(62.3, f + 2.2, z0 + 0.09, S, 2.4, 1.8, "staffnotices");
    tablet("staffroom", 62.3, f, z0 + 1.1, "The teachers' notices");
    kit.in("coatStand", X0 + 0.7, f, z0 + 0.8, 0.6);
    kit.solid([X0 + 0.7, f + 1, z0 + 0.8], [0.6, 2, 0.6]);
    // The wardrobe. Don't.
    kit.in("wardrobe", 59.9, f, z0 + 0.42, S, { color: "#3a2a4a" });
    kit.solid([59.9, f + 1.3, z0 + 0.42], [1.7, 2.6, 0.7]);
    tablet("boggart", 59.9, f, z0 + 1.5, "The rattling wardrobe");
    // Tea, at the long table; marking, on the end of it.
    const long = z1 - 1.9;
    kit.table(62.6, f, long, 4.6, 1.3, 0.82);
    for (const x of [61, 62.6, 64.2]) {
      kit.chair(x, f, long - 0.98, S, "#7a5a2f");
      kit.chair(x, f, long + 0.98, N, "#7a5a2f");
    }
    kit.in("teaSet", 61.7, f + 0.82, long, 0.5, { color: "#8c2a3c" });
    kit.in("teaSet", 63.5, f + 0.82, long + 0.1, 2.2, { color: "#2f6fa8" });
    kit.in("deskSet", 64.4, f + 0.82, long - 0.1, S, { scale: 0.6 });
    candle(62.6, f + 0.82, long, 1.2);
    kit.table(67.5, f, z1 - 0.75, 0.9, 0.9, 0.8);
    kit.in("gramophone", 67.5, f + 0.8, z1 - 0.75, W - 0.7);
    kit.books(62.6, z1 - 0.3, 4, N, f, 4, 0.55, { inside: true });
    kit.books(X0 + 0.3, z1 - 2.5, 3, E, f, 4, 0.55, { inside: true });
    kit.potted(X1 - 0.7, f, z0 + 0.8, 0.8);
    kit.in("owlStand", 66.9, f, z1 - 2.5, W);
    kit.in("owlAsleep", 66.9, f + 1.42, z1 - 2.5, W);
    kit.solid([66.9, f + 0.7, z1 - 2.5], [0.4, 1.4, 0.4]);
    picture(X1 - 0.09 - 0.86, f + 4.4, fire, W, 2, 1.6, "castle|Home");
    [z0 + 1.9, z0 + 3.7].forEach((z) => props.push({ kind: "portrait", pos: [X0 + 0.1, f + 2.9, z], yaw: E, size: [1.1, 1.43], inside: true }));
    labels.push({ pos: [SCHOOL.hall - 1, f + 4.45, fire], yaw: W, title: "The Teachers' Lounge", subtitle: "Knock. No, louder.", color: "#ffb86a", near: 11 });
    labels.push({ pos: [59.9, f + 3.1, z0 + 0.7], title: "Do not open", color: "#c9a6ff", near: 4, width: 1.6 });
  }

  // ---- Transfiguration ----
  {
    const r = room({ y: 0, i: 2 }, "#6f8a7c");
    board(r, "transfiguration", "#2a5a42");
    desks(r, "#3b7a5a");
    // Homework, at every stage of going wrong.
    onDesks(r, (x, y, z, k) => {
      if (k % 4 === 0) kit.in("birdCage", x, y, z, k, { scale: 0.7 });
      else if (k % 4 === 1) kit.in("tortoisePot", x, y, z, k * 1.3);
      else if (k % 4 === 3) kit.in("openBook", x, y, z, r.back, { color: "#2f6a4a", scale: 0.8 });
    });
    kit.in("tortoisePot", 64.6, r.f + 1.03, r.z(1.7), 0.8, { scale: 1.3 });
    shelves(r, 62.6, 8);
    for (const [v, who] of [[2.6, "owlTawny"], [9.9, "owlBarn"]] as [number, string][]) {
      kit.in("owlStand", X0 + 0.8, r.f, r.z(v), E);
      kit.in(who, X0 + 0.8, r.f + 1.42, r.z(v), E);
      kit.solid([X0 + 0.8, r.f + 0.7, r.z(v)], [0.4, 1.4, 0.4]);
    }
    picture(X0 + 0.09, r.f + 3.2, r.z(3.6), E, 2.2, 1.6, "landscape|This used to be a portrait");
    kit.potted(X1 - 0.7, r.f, r.z(0.8), 0.85);
    kit.potted(X1 - 0.7, r.f, r.z(LONG - 0.8), 0.85);
    sign(r, SCHOOL.doors[2], "Transfiguration", "No unattended teapots", "#7fdcae");
  }

  // ---- History of Magic ----
  {
    const r = room({ y: L1, i: 0 }, "#a8997a", "#ffd9a8");
    board(r, "history", "#5a4a32");
    desks(r, "#6a5a42");
    onDesks(r, (x, y, z, k) => (k % 2 ? kit.in("openBook", x, y, z, r.back, { color: "#6e4a2a", scale: 0.8 }) : k % 4 === 2 && candle(x, y, z, 0.8)));
    shelves(r, 62.6, 9, 4.4);
    kit.books(X0 + 0.3, r.z(2.3), 3, E, r.f, 4.4, 0.55, { inside: true });
    props.push({ kind: "globe", pos: [X1 - 0.8, r.f, r.z(LONG - 1.3)] });
    kit.solid([X1 - 0.8, r.f + 0.8, r.z(LONG - 1.3)], [0.9, 1.6, 0.9]);
    armor(X1 - 0.6, r.f, r.z(0.8), W, "#8a7a3a");
    picture(X0 + 0.09, r.f + 3, r.z(9.9), E, 2.4, 1.7, "castle|The castle, before the stairs moved in");
    sign(r, SCHOOL.doors[0], "History of Magic", "Please wake the person next to you", "#e0c48a");
  }

  // ---- Music ----
  {
    const r = room({ y: L1, i: 1 }, "#8a4a5a", "#ffcf9a");
    const f = r.f;
    kit.in("organ", 63.4, f, r.z(0), r.out);
    kit.solid([63.4, f + 0.8, r.z(0.44)], [4.6, 1.6, 0.88]);
    kit.solid([63.4, f + 3.4, r.z(0.35)], [4.4, 3.6, 0.7]);
    kit.solid([63.4, f + 0.6, r.z(1.05)], [2, 1.2, 0.5]);
    kit.in("bench", 63.4, f, r.z(1.95), r.back, { stretch: [0.7, 1, 0.8] });
    kit.solid([63.4, f + 0.25, r.z(1.95)], [1.4, 0.5, 0.5]);
    // Three broad steps for the choir, and a box for whoever conducts it.
    for (const [k, v] of [7.6, 9.1, 10.6].entries()) {
      const h = 0.3 * (k + 1);
      boxes.push({ pos: [63.6, f + h / 2, r.z((v + LONG) / 2)], size: [7.6, h, LONG - v], color: "#7a5236" });
      boxes.push({ pos: [63.6, f + h - 0.02, r.z(v - 0.02)], size: [7.6, 0.05, 0.06], color: "#c9a045" });
    }
    boxes.push({ pos: [63.6, f + 0.15, r.z(4.6)], size: [1.2, 0.3, 1], color: "#6e2a3a" });
    const stand = (x: number, v: number, up: number, yaw: number) => {
      kit.in("musicStand", x, f + up, r.z(v), yaw);
      kit.solid([x, f + up + 0.6, r.z(v)], [0.35, 1.2, 0.3]);
    };
    stand(63.6, 5.4, 0, r.out + Math.PI);
    // The toads sit at the front. They insisted.
    for (const [k, x] of [60.5, 61.5, 65.7, 66.7].entries()) {
      kit.in("choirToad", x, f + 0.3, r.z(8), r.back + (k - 1.5) * 0.12, { color: ["#8c2a3c", "#2f6fa8", "#3b8c5a", "#c9a227"][k] });
      kit.solid([x, f + 0.5, r.z(8)], [0.5, 0.4, 0.45]);
    }
    kit.in("harp", 59.4, f, r.z(1.6), E + 0.5, { scale: 1.1 });
    kit.solid([59.4, f + 0.9, r.z(1.6)], [0.8, 1.8, 0.8]);
    kit.in("harp", 67.2, f, r.z(2.6), W, { scale: 0.85 });
    kit.solid([67.2, f + 0.8, r.z(2.6)], [0.8, 1.6, 0.5]);
    kit.table(X0 + 0.6, f, r.z(9.8), 0.8, 1.4, 0.8);
    kit.in("gramophone", X0 + 0.6, f + 0.8, r.z(9.8), E);
    kit.rug(63.4, f, r.z(4.6), 5, 3.4, "#4a2a5a");
    for (const x of [59.6, 62.6, 65.6]) props.push({ kind: "banner", pos: [x, f + 6.3, r.z(LONG - 0.12)], yaw: r.back, size: [1.3, 3.4], color: "#6e2a4a" });
    props.push({ kind: "floatingCandles", pos: [63.4, f + 4.6, r.z(8.6)], size: [7, 4], scale: 1.2 });
    sign(r, SCHOOL.doors[1], "Music", "Bring your own toad", "#ff9ab8");
  }

  // ---- Ancient Runes ----
  {
    const r = room({ y: L1, i: 2, flip: true }, "#5a7086", "#cfe0f0");
    board(r, "runes", "#2a4a6e", 65.4);
    desks(r, "#3a5a8a");
    onDesks(r, (x, y, z, k) => k % 2 === 0 && kit.in("openBook", x, y, z, r.back, { color: "#2a4a6e", scale: 0.8 }));
    const stone = (name: string, x: number, v: number, yaw: number, k = 1) => {
      kit.in(name, x, r.f, r.z(v), yaw, { scale: k });
      kit.solid([x, r.f + 1.1 * k, r.z(v)], Math.abs(Math.sin(yaw)) > 0.7 ? [0.62 * k, 2.2 * k, 1.35 * k] : [1.35 * k, 2.2 * k, 0.62 * k]);
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      lights.push({ pos: [x + s * 0.9, r.f + 1.3, r.z(v) + c * 0.9], color: "#7fd8ff", intensity: 5, distance: 4.5 });
    };
    stone("runeStone1", X0 + 0.5, 2, E, 1.1);
    stone("runeStone2", X0 + 0.5, 3.9, E);
    stone("runeStone2", 60.4, LONG - 0.5, r.back);
    stone("runeStone1", 62.9, LONG - 0.5, r.back, 1.25);
    stone("runeStone2", 65.4, LONG - 0.5, r.back);
    kit.books(X0 + 0.3, r.z(9.9), 3, E, r.f, 4, 0.55, { inside: true });
    sign(r, SCHOOL.doors[2], "Ancient Runes", "Do not read aloud", "#8fd8ff");
  }

  // ---- Arithmancy ----
  {
    const r = room({ y: L2, i: 0 }, "#8a7a4a", "#ffe0a8");
    board(r, "arithmancy", "#6a5220");
    desks(r, "#a8842a");
    onDesks(r, (x, y, z, k) => k % 3 === 0 && kit.in("openBook", x, y, z, r.back, { color: "#8a6a1a", scale: 0.8 }));
    kit.in("abacus", X0 + 0.7, r.f, r.z(2.2), E);
    kit.solid([X0 + 0.7, r.f + 1, r.z(2.2)], [0.5, 2, 2]);
    kit.in("numberWheel", MID, r.f + 3.4, r.z(LONG), r.back, { scale: 1.5 });
    kit.in("numberWheel", X0, r.f + 3.2, r.z(9.9), E, { scale: 0.8 });
    kit.books(59, r.z(LONG - 0.3), 2, r.back, r.f, 3.6, 0.55, { inside: true });
    kit.books(66.8, r.z(LONG - 0.3), 2, r.back, r.f, 3.6, 0.55, { inside: true });
    props.push({ kind: "orrery", pos: [64.6, r.f + 1.03, r.z(1.75)], scale: 0.7 });
    sign(r, SCHOOL.doors[0], "Arithmancy", "It all adds up. That's the worrying part.", "#ffd25a");
  }

  // ---- Muggle Studies ----
  {
    const r = room({ y: L2, i: 1, flip: true }, "#7a94a0");
    const f = r.f;
    board(r, "muggles", "#8a3a2a");
    desks(r, "#b0483a");
    onDesks(r, (x, y, z, k) => k % 4 === 2 && kit.in("openBook", x, y, z, r.back, { color: "#c0402a", scale: 0.8 }));
    kit.in("phoneBox", X0 + 0.75, f, r.z(2.2), E);
    kit.solid([X0 + 0.75, f + 1.3, r.z(2.2)], [1.1, 2.6, 1.1]);
    kit.in("television", X0 + 0.6, f, r.z(9.6), E + 0.2);
    kit.solid([X0 + 0.6, f + 0.45, r.z(9.6)], [0.6, 0.9, 0.9]);
    kit.in("bicycle", 60.4, f, r.z(LONG - 0.7), 0);
    kit.solid([60.4, f + 0.5, r.z(LONG - 0.7)], [1.8, 1, 0.5]);
    kit.books(66, r.z(LONG - 0.3), 4, r.back, f, 3.6, 0.55, { inside: true });
    picture(62.6, f + 3.1, r.z(LONG - 0.09), r.back, 2.2, 1.6, "landscape|A Muggle painting. (It doesn't move.)");
    labels.push({ pos: [X0 + 0.9, f + 3.1, r.z(2.2)], title: "\"Fellytone\"", subtitle: "Shout into it", color: "#ff8a7a", near: 4, width: 1.7 });
    labels.push({ pos: [60, f + 2.5, r.z(LONG - 0.9)], title: "Broom, with wheels", subtitle: "Purpose unknown", color: "#9adfc8", near: 4, width: 1.5 });
    sign(r, SCHOOL.doors[1], "Muggle Studies", "Please don't plug anything in", "#ff9a7a");
  }

  // ---- Moaning Myrtle's bathroom ----
  // Out of order for fifty years. One of the taps on the ring of sinks has
  // never worked: whisper to the snake on it (academyBaths.ts).
  {
    const r = room({ y: L2, i: 2 }, "#7f8f8c", "#c4d8dc", [[59.9, -54.8], [66, -54.8]], true);
    const f = r.f;
    tileFloor(kit, X0, X1, r.z(0), r.z(LONG), f, "tiles", [SINKS.x, SINKS.z]);
    // The cubicles, along the north wall. (One door never stays shut.)
    for (let i = 0; i < 5; i++) {
      const x = X0 + 0.75 + i * 1.3;
      kit.in("toilet", x, f, r.z(0.02), S);
      kit.in(i === 3 ? "stallOpen" : "stall", x, f, r.z(0), S);
      stallSolid(kit, x, f, r.z(0), S, i === 3);
    }
    kit.solid([X0 + 0.1 + 6.5, f + 1.1, r.z(0.85)], [0.08, 2.2, 1.7]); // the last one's other side
    boxes.push({ pos: [X0 + 6.6, f + 1.16, r.z(0.85)], size: [0.06, 1.98, 1.7], color: "#5b3f33" });
    // Basins, along the south wall.
    for (const x of [60.2, 61.8, 63.4, 65]) {
      kit.in("basin", x, f, r.z(LONG), N);
      kit.solid([x, f + 0.5, r.z(LONG - 0.3)], [0.86, 1, 0.6]);
    }
    kit.in("towels", 58.5, f, r.z(LONG), N, { color: "#7a5a8a" });
    kit.in("towels", 66.9, f, r.z(LONG), N, { color: "#7a5a8a" });
    // She floods it when she's upset.
    for (const [x, z, w, d] of [[60.4, -61.9, 2.6, 1.5], [65.4, -60.6, 1.9, 2.3], [59.2, -55.3, 1.7, 1.5]]) props.push({ kind: "water", name: "underground", pos: [x, f + 0.022, z], size: [w, d], color: "#5f8088" });
    kit.in("pipeTop", SINKS.x, L2, SINKS.z);
    // Somebody left a mirror in the corner, long ago.
    const mx = X1 - 1.5;
    kit.in("desireMirror", mx, f, r.z(0.75), r.out);
    kit.solid([mx, f + 1.6, r.z(0.75)], [2.1, 3.2, 0.3]);
    tablet("mirror", mx, f, r.z(2.2), "The tall old mirror");
    lights.push({ pos: [mx, f + 2, r.z(2.4)], color: "#dfe6ff", intensity: 8, distance: 6 });
    lights.push({ pos: [SINKS.x, f + 4.4, SINKS.z], color: "#a8f0cc", intensity: 9, distance: 8 });
    sign(r, SCHOOL.doors[2], "Out of Order", "Moaning Myrtle's bathroom. Best not to.", "#a8c8d8", 2.6);
  }

  // ---- Divination, up in its tower ----
  {
    const V = SEER;
    const [a, b, c, d] = [V.x - V.half + V.wall, V.x + V.half - V.wall, V.z - V.half + V.wall, V.z + V.half - V.wall];
    const top = V.over - 0.4;
    const f = L3 + 0.008;
    const paint = "#7a2f4a";
    kit.planks(a, b, c, d, L3, "#5a3626");
    kit.wall(a, c, b, c, f, top, paint, 1.1, [[V.door - a - 1.25, V.door - a + 1.25, 3.1]]);
    kit.wall(b, c, b, d, f, top, paint, 1.1);
    kit.wall(b, d, a, d, f, top, paint, 1.1);
    kit.wall(a, d, a, c, f, top, paint, 1.1);
    kit.rug(V.x + 0.3, f, V.z + 1.5, 9.6, 7.6, "#8c2a4a");
    kit.fireplace(b, f, V.z, W, 0.72);
    SEER_TABLES.forEach(([x, z], k) => {
      kit.in("seerTable", x, f, z, k, { color: ["#5a2a7a", "#2a5a5a", "#7a2a4a", "#2a3a7a", "#7a5a2a"][k] });
      kit.solid([x, f + 0.27, z], [0.95, 0.54, 0.95]);
      if (k % 2) kit.in("teaSet", x, f + 0.56, z, k, { color: "#8a4ab0" });
      else kit.in("crystalBall", x, f + 0.56, z, k);
      for (let i = 0; i < 4; i++) {
        const t = (i * Math.PI) / 2 + Math.PI / 4;
        const [px, pz] = [x + Math.sin(t) * 1.15, z + Math.cos(t) * 1.15];
        kit.in("pouf", px, f, pz, t + Math.PI, { color: ["#8c2a6c", "#b0622a", "#5a3a8a", "#2f6a6a"][(i + k) % 4] });
        kit.solid([px, f + 0.2, pz], [0.62, 0.4, 0.62]);
      }
    });
    // Her chair, by the fire, and a crystal ball that's nobody's homework.
    kit.armchair(66.6, f, c + 1.2, -0.5, "#5a2a6a");
    kit.table(65.2, f, c + 0.9, 0.7, 0.7, 0.72);
    kit.in("crystalBall", 65.2, f + 0.72, c + 0.9, 0, { scale: 1.25 });
    tablet("crystal", 64.6, f, c + 1.9, "The crystal ball");
    lights.push({ pos: [65.2, f + 1.6, c + 1.1], color: "#c9a6ff", intensity: 6, distance: 5 });
    // (Under the stairs, where they're high enough.)
    kit.in("dresser", a + 0.32, f, -29.6, E);
    kit.solid([a + 0.35, f + 1.6, -29.6], [0.7, 3.2, 2.4]);
    for (const x of [V.x - 2, V.x + 2]) props.push({ kind: "banner", pos: [x, f + 4.9, d - 0.12], yaw: N, size: [1.7, 3.6], color: "#8a2f5a" });
    for (const x of [V.x - 4, V.x, V.x + 4]) kit.glass(x, f + 1.5, d, N, 1.8);
    for (const z of [V.z - 4.4, V.z + 4.4]) kit.glass(b, f + 1.5, z, W, 1.8);
    props.push({ kind: "floatingCandles", pos: [V.x + 0.8, f + 3.5, V.z + 1], size: [8, 8], scale: 1 });
    lights.push({ pos: [V.x, f + 3.6, V.z], color: "#ff9a7a", intensity: 26, distance: 14 });
    labels.push({ pos: [V.door, f + 3.7, V.z - V.half - 0.5], title: "Divination", subtitle: "You were always going to come up here", color: "#e08fd0", near: 16 });

    // ---- Over it: the Prophecy Room ----
    // Shelf after shelf of small glass balls, every one of them somebody's
    // future, and Professor Trelawney's own corner.
    const g = V.over + 0.008;
    const ceiling = V.top - 0.4;
    const night = "#2f3566";
    kit.planks(a + 1.6, b, c, d, V.over, "#4a3040");
    kit.wall(a, c, b, c, g, ceiling, night, 1.1);
    kit.wall(b, c, b, d, g, ceiling, night, 1.1);
    kit.wall(b, d, a, d, g, ceiling, night, 1.1);
    kit.wall(a, d, a, c, g, ceiling, night, 1.1);
    for (const x of [V.x - 4, V.x, V.x + 4]) for (const [z, yaw] of [[c, S], [d, N]]) kit.glass(x, g + 1.5, z, yaw, 2.1);
    for (const dz of [-4.4, 0, 4.4]) kit.glass(b, g + 1.5, V.z + dz, W, 2.1);
    const shelves = (x: number, z: number) => {
      const [w, deep] = [0.5, 3.6];
      for (const h of [0.35, 1.05, 1.75, 2.45]) {
        boxes.push({ pos: [x, g + h, z], size: [w, 0.06, deep], color: "#3a2430" });
        for (let i = 0; i < 5; i++) kit.in("crystalBall", x + ((i * 7 + h * 10) % 3 - 1) * 0.05, g + h + 0.03, z - deep / 2 + 0.4 + i * 0.7, i * 2 + h * 5, { scale: 0.95 + ((i * 5 + Math.round(h * 3)) % 4) * 0.07 });
      }
      for (const e of [-1, 1]) boxes.push({ pos: [x, g + 1.4, z + e * (deep / 2)], size: [w + 0.04, 2.8, 0.08], color: "#3a2430" });
      kit.solid([x, g + 1.4, z], [w, 2.8, deep]);
    };
    for (const x of [60.2, 62.9, 65.6]) shelves(x, -36.6);
    for (const x of [60.2, 62.9]) shelves(x, -30.2);
    kit.in("starCarpet", 66.2, g, -30.2, 0, { scale: 0.7 });
    kit.armchair(67.4, g, -28.6, -2.4, "#5a2a6a");
    kit.armchair(65, g, -28.6, 2.4, "#2a5a5a");
    kit.table(66.2, g, -30.4, 0.8, 0.8, 0.6);
    kit.in("teaSet", 66.2, g + 0.6, -30.4, 1, { color: "#8a4ab0" });
    kit.in("lectern", 64.4, g, -33.4, W, { color: "#5a2a6a", scale: 0.9 });
    kit.solid([64.4, g + 0.6, -33.4], [0.7, 1.2, 0.8]);
    tablet("prophecy", 63.2, g, -33.4, "A register of prophecies");
    lights.push({ pos: [62.9, g + 3.6, -36.4], color: "#a9b8ff", intensity: 20, distance: 12 });
    lights.push({ pos: [65, g + 3.2, -29.8], color: "#ffb98a", intensity: 14, distance: 10 });
    labels.push({ pos: [V.stair.x + 1.2, g + 3.6, -28], yaw: E, title: "The Prophecy Room", subtitle: "Look, don't touch. You know who you are.", color: "#a9b8ff", near: 9 });

    // ---- On top: the Observatory, where Headmaster Vale read the stars ----
    const o = V.top;
    kit.put("starCarpet", V.x + 1, o + 0.012, V.z, 0, { scale: 1 });
    kit.put("telescope", V.x + 1, o, V.z, 2.3, { scale: 1.9 });
    kit.solid([V.x + 1, o + 1.4, V.z], [1, 2.8, 1]);
    for (const [x, z] of [[V.x + 5.8, V.z - 0.2], [V.x + 0.4, V.z + 5.9]] as const) {
      kit.put("bench", x, o, z, x > V.x + 3 ? W : N);
      kit.solid([x, o + 0.25, z], x > V.x + 3 ? [0.7, 0.5, 2] : [2, 0.5, 0.7]);
    }
    kit.put("lectern", 61.4, o, -37.6, S, { color: "#26306b", scale: 0.9 }); // his star chart
    kit.solid([61.4, o + 0.6, -37.6], [0.8, 1.2, 0.7]);
    tablet("observatory", 61.4, o, -36.4, "Star chart");
    for (const [x, z] of [[V.x + 5.9, V.z - 5.9], [V.x + 5.9, V.z + 5.9], [V.x - 5.7, V.z - 5.9]]) props.push({ kind: "lamp", pos: [x, o, z] });
    lights.push({ pos: [V.x + 1, o + 3, V.z], color: "#ffe2a0", intensity: 16, distance: 13 });
    labels.push({ pos: [V.stair.x + 1.4, V.over + 3.4, V.stair.z0 - 0.4], yaw: E, title: "The Observatory", color: "#ffe066", unlock: "area:observatory", near: 14 });
  }

  // ---- Astronomy, on the roof ----
  {
    const y = L3;
    const [x, z] = SPHERE;
    kit.put("starCarpet", x, y + 0.012, z, 0, { scale: 0.8 });
    kit.put("armillary", x, y, z);
    kit.solid([x, y + 0.5, z], [1.7, 1, 1.7]);
    kit.solid([x, y + 2, z], [0.9, 2.2, 0.9]);
    lights.push({ pos: [x, y + 2.2, z], color: "#ffd27a", intensity: 14, distance: 11 });
    for (const [tx, tz] of TELESCOPES) {
      kit.put("telescope", tx, y, tz, tx > 60 ? E : W);
      kit.solid([tx, y + 0.8, tz], [0.6, 1.6, 0.6]);
    }
    for (const [bx, bz, yaw] of [[61.4, -64.9, S], [61.6, -41.5, N]] as [number, number, number][]) {
      kit.put("bench", bx + (yaw === N ? 3 : 0), y, bz, yaw);
      kit.solid([bx + (yaw === N ? 3 : 0), y + 0.25, bz], [2, 0.5, 0.7]);
    }
    for (const [lx, lz] of [[67.4, -64.6], [67.8, -41.6], [57.6, -41.4]]) props.push({ kind: "lamp", pos: [lx, y, lz] });
    for (const [px, pz] of [[55.2, -49.6], [67.6, -45], [55, -41.4], [64.4, -64.8]]) kit.potted(px, y, pz, 0.9);
    kit.put("lectern", 59, y, -57.4, Math.atan2(x - 59, z + 57.4) + Math.PI, { color: "#26306b", scale: 0.9 });
    kit.solid([59, y + 0.6, -57.4], [0.8, 1.2, 0.7]);
    labels.push({ pos: [x - 1.4, y, z + 3.1], yaw: S, stands: true, width: 1.5, title: "The Astronomers' Roof", subtitle: "Lessons after dark, weather permitting", color: "#9ab8ff", near: 20 });
  }
  return { stations, labels, lights };
}
