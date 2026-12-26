// What's in the Cloister's rooms (the building: academyCloister.ts). Mr.
// Filch's office and the Trophy Room, the Duelling Club, the offices of two
// teachers who didn't last, Professor Slughorn's rooms, and the one at the end
// of the Forbidden Corridor that has a dog in it.

import { DOORS, HALF, LOWER_SPLIT, UPPER_SPLIT } from "./academyCloister.ts";
import { CLOISTER, L1, TRAP } from "./academyPlan.ts";
import { FLUFFY } from "./ordeal.ts";
import { Furnisher, type Gap } from "./furnish.ts";
import { Mason, type Rect } from "./mason.ts";
import type { Box, Door, Label, PointLightDef, Prop, Station } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const TIMBER = "#5b3b24";
const C = CLOISTER;
type Side = "n" | "e" | "s" | "w";

export function cloisterRooms(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[]; doors: Door[] } {
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const stations: Station[] = [];
  const light = (x: number, y: number, z: number, intensity: number, distance: number, color = "#ffcf98") => lights.push({ pos: [x, y, z], color, intensity, distance });
  const candle = (x: number, y: number, z: number, scale = 1) => props.push({ kind: "candle", pos: [x, y, z], scale });
  const picture = (x: number, y: number, z: number, yaw: number, w: number, h: number, name: string) => props.push({ kind: "painting", pos: [x, y, z], yaw, size: [w, h], name, inside: true });
  const portrait = (x: number, y: number, z: number, yaw: number, w: number, name?: string) => props.push({ kind: "portrait", pos: [x, y, z], yaw, size: [w, w * 1.3], inside: true, name });
  const chandelier = (x: number, y: number, z: number, r: number, chain: number) => props.push({ kind: "chandelier", pos: [x, y, z], size: [r, chain], light: false, inside: true });
  const armor = (x: number, y: number, z: number, yaw: number, color: string) => {
    props.push({ kind: "armor", pos: [x, y, z], yaw, color });
    kit.solid([x, y + 1, z], [0.7, 2, 0.7]);
  };
  // A desk (the front, where the teacher doesn't sit, faces yaw).
  const desk = (x: number, y: number, z: number, yaw: number, color?: string, k = 0.75) => {
    kit.in("desk", x, y, z, yaw, { stretch: [k, 0.88, 0.7], color });
    kit.solid([x, y + 0.42, z], [4.1 * k, 0.84, 1.2], yaw);
  };
  // A room's four walls: paneling and plaster, but for its door.
  const line = ([x0, x1, z0, z1]: Rect, y: number, top: number, paint: string, side: Side, at: number, half = HALF, high = 3.1) => {
    const gap = (from: number, sign: 1 | -1): Gap[] => [[sign * (at - from) - half - 0.2, sign * (at - from) + half + 0.2, high + 0.15]];
    kit.wall(x0, z0, x1, z0, y, top, paint, 1.2, side === "n" ? gap(x0, 1) : []);
    kit.wall(x1, z0, x1, z1, y, top, paint, 1.2, side === "e" ? gap(z0, 1) : []);
    kit.wall(x1, z1, x0, z1, y, top, paint, 1.2, side === "s" ? gap(x1, -1) : []);
    kit.wall(x0, z1, x0, z0, y, top, paint, 1.2, side === "w" ? gap(z1, -1) : []);
  };
  // Its name, over its door in the walk.
  const west = (z: number, y: number, title: string, subtitle: string, color: string) => labels.push({ pos: [C.west + C.wall + 0.6, y + 3.75, z], title, subtitle, color, near: 9, width: 2.3 });
  const south = (x: number, y: number, title: string, subtitle: string, color: string, width = 2.3) => labels.push({ pos: [x, y + 3.75, C.south - 0.6], title, subtitle, color, near: 9, width });
  const low = L1 - 0.5; // the ceilings downstairs
  const beams = ([x0, x1, z0, z1]: Rect, top: number, every: number) => {
    const n = Math.round((z1 - z0) / every);
    for (let i = 1; i < n; i++) m.box(x0, x1, top - 0.34, top, z0 + (i * (z1 - z0)) / n - 0.14, z0 + (i * (z1 - z0)) / n + 0.14, TIMBER);
  };

  // ---- Mr. Filch's office ----
  {
    const r: Rect = [C.x0, C.west, C.north, LOWER_SPLIT - 0.2];
    line(r, 0, low, "#6f6a58", "e", DOORS.filch);
    kit.planks(r[0], r[1], r[2], r[3], 0.04, "#5a4230");
    beams(r, low, 1.7);
    for (let i = 0; i < 5; i++) {
      const x = r[0] + 1 + i * 1.04;
      kit.in("filingCabinet", x, 0.04, r[2] + 0.08, S);
    }
    kit.solid([r[0] + 3.08, 1.1, r[2] + 0.48], [5.2, 2.2, 0.8]);
    desk(43.6, 0.04, 9.2, E, "#4a3a2a", 0.62);
    kit.in("deskSet", 43.6, 0.85, 9, E, { scale: 0.7 });
    candle(43.8, 0.85, 10.1);
    kit.chair(42.35, 0.04, 9.2, E, "#6a5a3a");
    kit.chair(45.3, 0.04, 9.7, W + 0.3);
    // The chains he keeps oiled, in case.
    for (const x of [44, 45.3, 46.6]) kit.in("shackles", x, 3.3, r[3] - 0.02, N, { scale: 1.3 });
    kit.in("bench", 47.4, 0.04, r[3] - 0.4, N);
    kit.solid([47.4, 0.29, r[3] - 0.4], [2, 0.5, 0.56]);
    kit.in("junk3", 48.1, 0.04, 6.7, -0.4, { scale: 0.6 });
    kit.solid([48.2, 0.6, 6.8], [1.6, 1.2, 1.2]);
    kit.rug(46.6, 0.05, 8.6, 2.6, 1.9, "#5a3f38");
    picture(r[0] + 0.09, 3, 10.2, E, 1.5, 1.1, "notices");
    portrait(r[0] + 0.09, 3.3, 8.7, E, 0.7, "8");
    light(45, 3.6, 8.8, 13, 8, "#ffb878");
    west(DOORS.filch, 0, "Mr. Filch", "Wipe your feet. Then leave.", "#c8b088");
    stations.push({ id: "filch", kind: "tablet", pos: [46.4, 0.04, 7.4], label: "Read the open drawer", tablet: "filch" });
  }

  // ---- The Trophy Room ----
  {
    const r: Rect = [C.x0, C.west, LOWER_SPLIT + 0.2, C.south];
    line(r, 0, low, "#6a5a86", "e", DOORS.trophies);
    kit.planks(r[0], r[1], r[2], r[3], 0.04, "#6e4a30");
    beams(r, low, 2.9);
    kit.rug(45.4, 0.05, 17.3, 4, 7.6, "#7a1f2a");
    const show = (x: number, z: number, yaw: number, i: number) => {
      kit.in(`trophyCase${1 + (i % 2)}`, x, 0.04, z, yaw);
      kit.solid([x + Math.sin(yaw) * 0.38, 1.5, z + Math.cos(yaw) * 0.38], [2.7, 3, 0.78], yaw);
    };
    for (const [i, z] of [13.2, 16, 18.8, 21.5].entries()) show(r[0] + 0.05, z, E, i);
    for (const [i, x] of [44.8, 47.7].entries()) {
      show(x, r[2] + 0.05, S, i);
      show(x, r[3] - 0.05, N, i + 1);
    }
    for (const [z, name] of [[14.4, "crown"], [17.3, "trophy"], [20.2, "crown"]] as const) {
      kit.in("podium", 45.4, 0.04, z, 0, { color: "#3a2f5e" });
      kit.in(name, 45.4, 1.04, z, 0, { scale: name === "trophy" ? 0.9 : 0.7, color: name === "trophy" ? "#e0b040" : undefined });
      kit.solid([45.4, 0.8, z], [1.3, 1.6, 1.3]);
      light(45.4, 3.2, z, 9, 6, "#ffd98a");
    }
    for (const z of [14.6, 20.1]) kit.glass(r[0], 3.4, z, E, 1.6);
    for (const z of [13.6, 20.9]) picture(r[1] - 0.09, 3.3, z, W, 1.9, 1.4, z > 17 ? "crest|Services to the School" : "crest|House Cup, every year since they began counting");
    west(DOORS.trophies, 0, "The Trophy Room", "Polished without magic. Ask anyone who's had detention.", "#ffd25a");
    stations.push({ id: "trophies", kind: "tablet", pos: [43.3, 0.04, 17.4], label: "Read the shields", tablet: "trophies" });
  }

  // ---- The Duelling Club ----
  {
    const r: Rect = [C.x0, C.x1, C.south + C.wall, C.z1];
    line(r, 0, low, "#3f4a78", "n", DOORS.duel, 1.25, 3.6);
    kit.planks(r[0], r[1], r[2], r[3], 0.04, "#6e4a30");
    for (let i = 1; i < 7; i++) {
      const x = r[0] + (i * (r[1] - r[0])) / 7;
      m.box(x - 0.18, x + 0.18, low - 0.45, low, r[2], r[3], TIMBER);
      for (const [z, s] of [[r[2], 1], [r[3], -1]]) m.box(x - 0.14, x + 0.14, low - 1.5, low - 0.45, z, z + s * 0.5, TIMBER);
    }
    // The stage: long, narrow, and high enough to fall off.
    const [a, b, mid] = [46.4, 63.2, 29.6];
    m.box(a, b, 0.04, 1, mid - 1.25, mid + 1.25, "#4a3040");
    m.box(a - 0.06, b + 0.06, 0.9, 1.02, mid - 1.31, mid + 1.31, "#c9a04a");
    for (let i = 0; i < 7; i++) kit.in("duelRunner", a + (i + 0.5) * 2.4, 1.025, mid);
    for (const [x, d] of [[a - 1.4, 1], [b + 1.4, -1]]) m.steps(x, mid, d, 0, 1.4, 1.8, 0.04, 1.02, 4, "#6a5068");
    // Benches for whoever's next, and for whoever was last.
    for (const x of [49, 53.4, 57.8, 62.2]) {
      kit.in("bench", x, 0.04, 33.6, N);
      kit.solid([x, 0.29, 33.6], [2, 0.5, 0.56]);
    }
    for (const x of [47, 51.4]) {
      kit.in("bench", x, 0.04, 25.4, S);
      kit.solid([x, 0.29, 25.4], [2, 0.5, 0.56]);
    }
    for (const x of [43, 66.6]) for (const z of [24.6, 34]) armor(x, 0.04, z, z > 30 ? N : S, x < 50 ? "#9c2a2a" : "#2a7a4a");
    for (const [x, color] of [[45.6, "#ae2334"], [51, "#1f7a3f"], [58.7, "#2a4a9e"], [64, "#e0b02a"]] as const) props.push({ kind: "banner", pos: [x, 6, r[3] - 0.18], yaw: N, size: [1.3, 3], color });
    for (const [x, name] of [[46, "dragon|The First Duel (the dragon won)"], [50.4, "lion|Never Turn Your Back"], [64.6, "snake|A Serpensortia, Badly Aimed"]] as const) picture(x, 3.4, r[2] + 0.09, S, 2.1, 1.6, name);
    for (const x of [48.3, 54.85, 61.35]) kit.glass(x, 2, r[3], N, 2.3);
    for (const z of [27.2, 32]) kit.glass(r[1], 2, z, W, 2);
    kit.glass(r[0], 2, 29.6, E, 2.3);
    for (const x of [48, 54.8, 61.6]) {
      chandelier(x, low, mid, 1, 1.1);
      light(x, 4.7, mid, 24, 13, "#ffd09a");
    }
    // The mattresses are for the first-years.
    for (const [x, z] of [[43.6, 28.4], [43.6, 30.8]]) kit.in("pouf", x, 0.04, z, x + z, { color: "#5a3a8a", scale: 1.6 });
    south(DOORS.duel, 0, "The Duelling Club", "Bow first. Shout afterwards.", "#8fa8ff", 2.9);
    labels[labels.length - 1].pos[1] = 4.3;
    stations.push({ id: "duel", kind: "tablet", pos: [61.6, 0.04, 25], label: "Read the rules of the club", tablet: "duelling" });
    kit.in("lectern", 62.4, 0.04, 24.6, W);
    kit.solid([62.4, 0.6, 24.6], [0.7, 1.2, 0.8]);
  }

  // ---- Umbridge's office ----
  {
    const r: Rect = [C.x0, C.west, C.north, UPPER_SPLIT.west - 0.2];
    line(r, L1, C.up, "#f0a8c4", "e", DOORS.umbridge);
    kit.planks(r[0], r[1], r[2], r[3], L1, "#a8707c");
    kit.rug(45.4, L1 + 0.01, 10, 4.4, 4.2, "#f07fae");
    desk(44, L1, 10, E, "#f6b8d0", 0.7);
    kit.chair(42.6, L1, 10, E, "#ff6fa8", true);
    kit.chair(46.4, L1, 9.6, W, "#f6b8d0");
    kit.in("deskSet", 44, L1 + 0.88, 9.8, E, { scale: 0.7, color: "#ff8fc0" });
    kit.in("teaSet", 44, L1 + 0.88, 11, E, { color: "#ff8fc0" });
    // Kittens. All of them move, and all of them meow.
    let k = 0;
    const plates = (x: number, z: number, yaw: number, n: number, dx: number, dz: number) => {
      for (let i = 0; i < n; i++) for (const [row, y] of [2, 2.75, 3.5].entries()) {
        if ((i + row) % 5 === 4) continue;
        kit.in(`kittenPlate${1 + (k++ % 3)}`, x + i * dx, L1 + y, z + i * dz, yaw, { scale: 0.92 });
      }
    };
    plates(42.4, r[2] + 0.06, S, 9, 0.8, 0);
    plates(48.8, r[3] - 0.06, N, 4, -0.8, 0);
    plates(r[0] + 0.06, 13, E, 3, 0, -0.75);
    kit.fireplace(43.9, L1, r[3], N, 0.68, "#ff7fc0");
    kit.armchair(47.9, L1, 12.4, N + 0.5, "#ff8fc0");
    kit.in("wardrobe", 48.4, L1, 7, W, { color: "#f6b8d0" });
    kit.solid([48.5, L1 + 1.4, 7], [0.85, 2.8, 1.86]);
    for (const [x, z] of [[42.3, 6.8], [46.4, 6.8]]) kit.potted(x, L1, z, 0.55);
    picture(r[0] + 0.09, L1 + 2.7, 8, E, 1.6, 1.2, "staffnotices");
    light(45.4, L1 + 3.7, 9.6, 21, 9, "#ffb8d8");
    west(DOORS.umbridge, L1, "Professor Umbridge", "Educational Decree No. 1: knock.", "#ff9ac8");
    stations.push({ id: "decrees", kind: "tablet", pos: [46.9, L1, 11], label: "Read the Educational Decrees", tablet: "decrees" });
  }

  // ---- Lockhart's office ----
  {
    const r: Rect = [C.x0, C.west, UPPER_SPLIT.west + 0.2, C.south];
    line(r, L1, C.up, "#6fb8c8", "e", DOORS.lockhart);
    kit.planks(r[0], r[1], r[2], r[3], L1, "#8a6040");
    kit.rug(45.4, L1 + 0.01, 18.6, 4.6, 5, "#3f6fae");
    desk(44.2, L1, 18.6, E, "#5fc8d8", 0.8);
    kit.chair(42.8, L1, 18.6, E, "#e8c547", true);
    kit.in("deskSet", 44.2, L1 + 0.88, 18.3, E, { scale: 0.75, color: "#c58fff" });
    for (const z of [17.3, 20]) kit.in("bookPile", 44.2, L1 + 0.88, z, z, { color: "#e87aa8" });
    kit.books(43.6, r[2] + 0.3, 3.6, S, L1, 3, 0.5, { inside: true });
    kit.books(43.6, r[3] - 0.3, 3.6, N, L1, 3, 0.5, { inside: true });
    // Himself, eleven times. They wink.
    for (const [x, z, yaw, w, y] of [[46.4, r[2] + 0.09, S, 1.1, 2.9], [47.9, r[2] + 0.09, S, 0.8, 2.6], [46.4, r[3] - 0.09, N, 0.8, 2.6], [47.9, r[3] - 0.09, N, 1.1, 2.9], [r[0] + 0.09, 15.6, E, 0.7, 2.6], [r[0] + 0.09, 17.1, E, 0.9, 3], [r[0] + 0.09, 18.6, E, 1.2, 3.2], [r[0] + 0.09, 20.1, E, 0.9, 3], [r[0] + 0.09, 21.6, E, 0.7, 2.6], [r[1] - 0.09, 15.8, W, 0.9, 2.7], [r[1] - 0.09, 21.6, W, 0.9, 2.7]] as const) portrait(x, L1 + y, z, yaw, w, "24");
    kit.in("birdCage", 47.4, L1 + 0.62, 22.2, 0.4, { scale: 1.4 });
    kit.table(47.4, L1, 22.2, 0.9, 0.9, 0.62);
    kit.in("crown", 47.9, L1, 15, W, { scale: 0.7 });
    kit.solid([47.9, L1 + 0.6, 15], [0.6, 1.2, 0.6]);
    kit.in("coatStand", 42.2, L1, 21.9, E, { color: "#c58fff" });
    kit.solid([42.2, L1 + 1, 21.9], [0.5, 2, 0.5]);
    light(45.4, L1 + 3.7, 18.6, 21, 9.5, "#ffdca8");
    west(DOORS.lockhart, L1, "Professor Lockhart", "Autographs Tuesdays. And the other days.", "#7fe0f0");
    stations.push({ id: "lockhart", kind: "tablet", pos: [46, L1, 18.6], label: "Read the question paper", tablet: "lockhart" });
  }

  // ---- Slughorn's rooms ----
  {
    const r: Rect = [C.x0, UPPER_SPLIT.south - 0.2, C.south + C.wall, C.z1];
    line(r, L1, C.up, "#4a6a4a", "n", DOORS.slughorn);
    kit.planks(r[0], r[1], r[2], r[3], L1, "#7a5236");
    // The dinner table, laid for the Slug Club.
    const [tx, tz] = [47.6, 29.6];
    kit.rug(tx, L1 + 0.01, tz, 7.6, 4.8, "#1f6a4a");
    for (let i = 0; i < 2; i++) {
      kit.in("hallTable", tx + (i - 0.5) * 2.9, L1, tz, 0, { stretch: [0.8, 1, 1.1] });
      kit.in(`feast${1 + i}`, tx + (i - 0.5) * 2.9, L1 + 0.82, tz, 0, { stretch: [0.8, 1, 1] });
    }
    kit.solid([tx, L1 + 0.41, tz], [5.9, 0.82, 1.3]);
    for (const x of [-2.1, -0.7, 0.7, 2.1]) for (const s of [-1, 1]) kit.chair(tx + x, L1, tz + s * 1.35, s < 0 ? S : N, "#1f7a4f");
    kit.chair(tx - 3.6, L1, tz, E, "#8a2a5a", true);
    kit.fireplace(r[0], L1, tz, E, 0.72);
    // His shelf: photographs of everybody who turned out useful.
    for (const [i, x] of [43, 44.5, 46, 47.5, 49].entries()) portrait(x, L1 + 2.8 + (i % 2) * 0.25, r[2] + 0.09, S, 0.75);
    kit.in("dresser", 46, L1, r[2] + 0.05, S, { scale: 0.62 });
    kit.solid([46, L1 + 0.9, r[2] + 0.3], [1.7, 1.8, 0.5]);
    for (const [x, z, yaw] of [[52.2, 32.6, N + 0.5], [50, 33.6, N - 0.4]] as const) kit.armchair(x, L1, z, yaw, "#6a2a4a");
    kit.table(51, L1, 33.8, 0.7, 0.7, 0.6);
    kit.in("hourglass", 51, L1 + 0.6, 33.6, N, { scale: 0.11 });
    kit.in("potionShelf", r[1] - 0.3, L1, 28.4, W);
    kit.solid([r[1] - 0.25, L1 + 1.8, 28.4], [0.5, 3.6, 2.8]);
    for (const [z, color] of [[26.4, "#ffd25a"], [31, "#ff9ac8"]] as const) {
      props.push({ kind: "cauldron", pos: [r[1] - 0.9, L1, z], color });
      kit.solid([r[1] - 0.9, L1 + 0.4, z], [1, 0.8, 1]);
    }
    for (const x of [44.4, 47.6, 53]) kit.glass(x, L1 + 1.5, r[3], N, 1.8);
    for (const z of [26, 33]) kit.glass(r[0], L1 + 1.5, z, E, 1.8);
    kit.in("gramophone", 42.4, L1 + 0.7, 33.9, 2.4);
    kit.table(42.4, L1, 33.9, 0.9, 0.9, 0.7);
    kit.potted(42.4, L1, 24.6, 0.6);
    chandelier(tx, C.up, tz, 0.95, 1);
    light(tx, L1 + 3.6, tz, 26, 11, "#ffcf98");
    light(r[1] - 1.6, L1 + 2.4, 27.6, 9, 6, "#ffd98a");
    south(DOORS.slughorn, L1, "Professor Slughorn", "By invitation. Crystallized pineapple welcome.", "#8fe0a8", 2.5);
    stations.push({ id: "slug", kind: "tablet", pos: [51.6, L1, 30], label: "Look into the golden cauldron", tablet: "felix" });
  }

  // ---- The room at the end of the Forbidden Corridor ----
  const doors: Door[] = [];
  {
    const r: Rect = [UPPER_SPLIT.south + 0.2, C.x1, C.south + C.wall, C.z1];
    // Bare stone, and boards somebody has chewed.
    for (let i = 0; i < 13; i++) {
      const x = r[0] + 0.6 + ((i * 7.31) % (r[1] - r[0] - 1.2));
      const z = r[2] + 0.6 + ((i * 4.77) % (r[3] - r[2] - 1.2));
      if (Math.hypot(x - TRAP.x, z - TRAP.z) > 1.9) kit.in("straw", x, L1 + 0.01, z, i * 2.4, { scale: 0.55 + (i % 3) * 0.2 });
    }
    kit.in("fluffyBody", FLUFFY.pos[0], FLUFFY.pos[1], FLUFFY.pos[2], FLUFFY.yaw);
    {
      const [s, c] = [Math.sin(FLUFFY.yaw), Math.cos(FLUFFY.yaw)];
      for (const [out, w, h, d] of [[1.6, 2.6, 2.2, 3], [-1.4, 3, 2, 3.4]]) kit.solid([FLUFFY.pos[0] + s * out, L1 + h / 2, FLUFFY.pos[2] + c * out], [w, h, d], FLUFFY.yaw);
    }
    for (const [x, z, k] of [[56.4, 25.2, 1.2], [67, 28.4, 1], [56, 33.8, 1.1], [61.4, 34.2, 0.9]]) kit.in("bones", x, L1, z, x * 2, { scale: k });
    for (const x of [58, 61.4]) kit.in("clawMarks", x, L1 + 1.7, r[2] + 0.02, S, { scale: 2.4 });
    // The harp somebody left by the door. It isn't hers any more.
    kit.in("harp", 66.6, L1, 24.6, W + 0.5, { scale: 1.1 });
    kit.solid([66.7, L1 + 0.9, 24.6], [0.7, 1.8, 0.7]);
    // Round the trapdoor: its frame.
    for (const [x, z, w, d] of [[-1, 0, 0.24, 2.24], [1, 0, 0.24, 2.24], [0, -1, 1.76, 0.24], [0, 1, 1.76, 0.24]]) m.box(TRAP.x + x - w / 2, TRAP.x + x + w / 2, L1, L1 + 0.035, TRAP.z + z - d / 2, TRAP.z + z + d / 2, "#4a3524");
    light(63, L1 + 3.6, 28, 13, 10, "#9fb0d8");
    light(66, L1 + 2.4, 25, 8, 6, "#ffb878");
    light(57.4, L1 + 3.2, 31.5, 8, 8, "#9fb0d8");
    south(DOORS.forbidden, L1, "Out of Bounds", "To everyone who does not wish to die a most painful death", "#ff8a7a", 2.9);
    doors.push(
      {
        id: "forbidden",
        pos: [DOORS.forbidden, L1, C.south + 0.16],
        yaw: N,
        size: [2 * HALF, 3.1, 0.16],
        look: { model: "oldDoor", stretch: [(2 * HALF) / 1.6, 3.1 / 2.9, 1] },
        move: { hinge: "left", turn: -1.6 },
        how: "use",
        front: [DOORS.forbidden, L1, C.south - 1],
        back: [DOORS.forbidden, L1, C.south + 1.5],
        ask: { front: "Whisper \u201cAlohomora\u201d", back: "Get out, quickly" },
        seconds: 7,
        sound: "wood",
      },
      {
        // The trapdoor: it opens for as long as the dog's asleep.
        id: FLUFFY.door,
        pos: [TRAP.x, L1 - 0.17, TRAP.z],
        yaw: S,
        size: [1.7, 0.2, 1.7],
        look: { parts: [{ model: "trapLid", at: [0, 0.1, 0], yaw: 0, move: [1.95, 0.14, 0] }] },
        move: { slide: [0, 0, 0] },
        how: "use",
        front: [66.7, L1, 26.2],
        back: [TRAP.x, L1 - 90, TRAP.z],
        ask: { front: "Play the harp", back: "" },
        seconds: 40,
        sound: "wood",
      },
    );
  }

  // ---- The Forbidden Corridor itself ----
  for (const x of [56.2, 60.2]) armor(x, L1, C.south - 0.45, N, "#3a3a4a");
  for (const [z, s] of [[7, 1], [12, 0.8], [21.4, 1]]) portrait(C.west + C.wall + 0.09, L1 + 2.5, z, E, s);
  // Windows onto the garden, and a carpet as far as anybody's meant to go.
  const [, , g0, g1] = C.garth;
  for (let i = 1; i < 6; i++) kit.glass(C.garth[0] - 0.2, L1 + 1.5, g0 + ((i + 0.5) * (g1 - g0)) / 6, W, 1.4);
  for (let i = 0; i < 4; i++) kit.glass(C.garth[0] + ((i + 0.5) * (C.garth[1] - C.garth[0])) / 4, L1 + 1.5, g1 + 0.2, S, 1.4);
  for (let i = 0; i < 5; i++) kit.rug(51.5, L1 + 0.01, 1.4 + (i + 0.5) * 4.2, 1.7, 4, "#3a4a7e");
  kit.rug(54.6, L1 + 0.01, 21.4, 4, 1.7, "#3a4a7e");
  for (const z of [4, 12.6, 21.9]) props.push({ kind: "sconce", pos: [C.west + C.wall + 0.1, L1 + 3, z], yaw: E, light: false });
  for (const [x, w] of [[54.4, 0.8], [58.4, 1]]) portrait(x, L1 + 2.5, C.south - 0.09, N, w);
  kit.in("bench", 52.6, L1, 9.4, W);
  kit.solid([52.6, L1 + 0.25, 9.4], [0.56, 0.5, 2]);
  labels.push({ pos: [55.2, L1 + 4.4, 20.4], yaw: S, title: "The Forbidden Corridor", subtitle: "You didn't see this sign", color: "#ff8a7a", near: 10, width: 2.6 });
  return { stations, labels, lights, doors };
}
