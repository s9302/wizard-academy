// The dormitories: every house has two, one for the boys and one for the girls.
//
// Gryffindor's and Ravenclaw's hang on the sides of their towers, high up, on
// great stone brackets: you go in from the gallery round the common room.
// (Models: models/dorms.py.) Hufflepuff's are two floors at the top of its
// tower (academyHouses.ts), and Slytherin's are either end of a passage under
// the lake (academySnakeRooms.ts).

import { Furnisher } from "./furnish.ts";
import type { Box, Label, PointLightDef, Prop } from "./types.ts";

export type Dorm = "boys" | "girls";
export const DORM_NAME: Record<Dorm, string> = { boys: "Boys' Dormitory", girls: "Girls' Dormitory" };

// A hanging room, from outside: half as wide, how far out, its front corners
// cut off by this much, how high its walls are. room: its ceiling.
export const WING = { half: 5, deep: 9.6, cut: 2.4, wall: 0.5, room: 4.6, high: 5.3, door: 1.7, doorHigh: 2.7 };

export type WingPlace = {
  dorm: Dorm;
  model: "lionDorm" | "ravenDorm";
  x: number; // the middle of the wall it hangs on
  y: number; // its floor
  z: number;
  yaw: number; // which way it stands out: a quarter turn, or none
  door: number; // how far from its middle the door is (to the left as you look out)
  back: number; // how far its side walls run on behind that wall (a round tower curves away)
  roof: number; // how high its roof is
};
export type WingLook = { house: string; color: string; pale: string; paint: string; crest: string; emblem: string };

// Places in it are given as u (across, to the left as you look out) and v (out
// from the wall it hangs on).
export function wingSpot(p: Pick<WingPlace, "x" | "z" | "yaw">, u: number, v: number): [number, number] {
  const [s, c] = [Math.round(Math.sin(p.yaw)), Math.round(Math.cos(p.yaw))];
  return [p.x + u * c + v * s, p.z - u * s + v * c];
}
// Its beds: three on either side.
export const WING_BEDS: [number, number][] = [-1, 1].flatMap((s) => [2.25, 4.2, 6.15].map((v): [number, number] => [s * 3.35, v]));

export function dormWing(boxes: Box[], props: Prop[], p: WingPlace, look: WingLook): { labels: Label[]; lights: PointLightDef[] } {
  const kit = new Furnisher(boxes, props);
  const { half: H, deep: D, cut: C, wall: T } = WING;
  const [F, top] = [p.y, p.y + WING.room];
  const at = (u: number, v: number) => wingSpot(p, u, v);
  const { color, pale } = look;
  const STONE = "#857f99";
  const OAK = "#4e3322";
  const out = p.yaw;
  const back = p.yaw + Math.PI;
  const left = p.yaw + Math.PI / 2; // (toward +u)
  const right = p.yaw - Math.PI / 2;
  const box = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, c: string, extra: Partial<Box> = {}) => {
    const [[x0, z0], [x1, z1]] = [at(u0, v0), at(u1, v1)];
    boxes.push({ pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)], color: c, ...extra });
  };
  // A block along one of the cut-off corners (s: which), its outside `off` in
  // from the wall's.
  const slant = Math.SQRT1_2;
  const long = C * Math.SQRT2;
  const corner = (s: number, off: number, deep: number, y0: number, y1: number, along: [number, number], c: string, extra: Partial<Box> = {}) => {
    const [t, w] = [(along[0] + along[1]) / 2, along[1] - along[0]];
    const m = off + deep / 2;
    const [x, z] = at(s * (H - C / 2 - m * slant - t * slant), D - C / 2 - m * slant + t * slant);
    boxes.push({ pos: [x, (y0 + y1) / 2, z], size: [w, y1 - y0, deep], color: c, rot: [0, p.yaw + (s * Math.PI) / 4, 0], ...extra });
  };

  // ---- Floor and ceiling ----
  for (const [y0, y1] of [[F - 0.6, F], [top, F + WING.high]]) {
    box(-H, H, y0, y1, 0, D - C, STONE);
    box(-H + C, H - C, y0, y1, D - C, D, STONE);
    for (const s of [-1, 1]) {
      corner(s, 0, 1.7, y0 + 0.003, y1 - 0.003, [-long / 2, long / 2], STONE);
      // (Behind the wall, over and under the gap where the tower is round.)
      if (p.back) for (const [a, b, v] of [[3.3, H, p.back], [1.8, 3.3, 0.9]]) box(s * a, s * b, y0, y1, -v, 0, STONE);
    }
  }
  {
    // Planks.
    const plank = (u0: number, u1: number, v0: number, v1: number) => box(u0, u1, F, F + 0.008, v0, v1, "#7a5236");
    plank(-H + T, H - T, 0.3, D - C);
    plank(-H + C, H - C, D - C, D - T);
    for (const s of [-1, 1]) corner(s, T, 1.2, F, F + 0.006, [-long / 2 + 0.2, long / 2 - 0.2], "#7a5236");
  }

  // ---- Walls ----
  const pane = { wide: 3.62, sill: 0.9, top: 3.9 };
  const small = 0.76; // the corner windows are this much narrower
  const doorHalf = WING.door / 2;
  for (const s of [-1, 1]) {
    box(s * (H - T), s * H, F, top, -p.back, D - C, STONE);
    const w = (pane.wide * small) / 2;
    corner(s, 0, T, F, F + pane.sill, [-long / 2, long / 2], STONE);
    corner(s, 0, T, F + pane.top, top, [-long / 2, long / 2], STONE);
    for (const e of [-1, 1]) corner(s, 0, T, F + pane.sill, F + pane.top, e < 0 ? [-long / 2, -w] : [w, long / 2], STONE);
    corner(s, 0.15, 0.2, F + pane.sill, F + pane.top, [-w, w], STONE, { clear: true });
    const [x, z] = at(s * (H - C / 2 - 0.25 * slant), D - C / 2 - 0.25 * slant);
    kit.put("ravenWindow", x, F + pane.sill, z, p.yaw + (s * Math.PI) / 4, { color, stretch: [small, 1, 1] });
    box(s * (pane.wide / 2), s * (H - C), F, top, D - T, D, STONE);
  }
  box(-pane.wide / 2, pane.wide / 2, F, F + pane.sill, D - T, D, STONE);
  box(-pane.wide / 2, pane.wide / 2, F + pane.top, top, D - T, D, STONE);
  box(-pane.wide / 2, pane.wide / 2, F + pane.sill, F + pane.top, D - 0.35, D - 0.15, STONE, { clear: true });
  {
    const [x, z] = at(0, D - T / 2);
    kit.put("ravenWindow", x, F + pane.sill, z, p.yaw, { color });
  }
  box(-H + T, p.door - doorHalf, F, top, 0, 0.3, STONE);
  box(p.door + doorHalf, H - T, F, top, 0, 0.3, STONE);
  box(p.door - doorHalf, p.door + doorHalf, F + WING.doorHigh, top, 0, 0.3, STONE);
  // Inside: paneling and plaster, all the way round.
  {
    const h = H - T;
    const cu = h - (C - T * (2 - Math.SQRT2)); // where the slanting walls meet the front one...
    const cv = D - T - (h - cu); // ...and the sides
    const corners: [number, number][] = [[-h, 0.3], [h, 0.3], [h, cv], [cu, D - T], [-cu, D - T], [-h, cv], [-h, 0.3]];
    for (let i = 0; i + 1 < corners.length; i++) {
      const [[u0, v0], [u1, v1]] = [corners[i], corners[i + 1]];
      const [a, b] = [at(u0, v0), at(u1, v1)];
      const len = Math.hypot(u1 - u0, v1 - v0);
      const w = i === 3 ? pane.wide / 2 : (pane.wide * small) / 2;
      const glazed = i === 2 || i === 3 || i === 4;
      kit.wall(a[0], a[1], b[0], b[1], F, top, look.paint, 1, i === 0 ? [[p.door + h - doorHalf - 0.1, p.door + h + doorHalf + 0.1, WING.doorHigh + 0.1]] : glazed ? [[len / 2 - w, len / 2 + w, pane.top]] : []);
      if (!glazed) continue;
      const [c, d] = [-w, w].map((t): [number, number] => [a[0] + ((b[0] - a[0]) * (len / 2 + t)) / len, a[1] + ((b[1] - a[1]) * (len / 2 + t)) / len]);
      kit.row("wainscot", 2, c[0], c[1], d[0], d[1], F, [0.9 / 1.3, 1], { inside: true });
    }
  }
  // The door's stone, on both sides of the wall.
  const [dx, dz] = at(p.door, 0.29);
  kit.put("doorway3", dx, F, dz, out, { stretch: [WING.door / 3, WING.doorHigh / 3.4, 0.6], color, inside: true });

  // ---- Outside ----
  kit.put(p.model, p.x, F, p.z, p.yaw, { color });
  // Its roof, for whoever flies into it.
  for (const [k, y0, y1] of [[0.94, 0, 0.22], [0.72, 0.22, 0.42], [0.5, 0.42, 0.64], [0.28, 0.64, 0.86]]) box(-H * k, H * k, F + WING.high + y0 * p.roof, F + WING.high + y1 * p.roof, 4.6 - 4.6 * k, 4.6 + 4.6 * k, STONE, { invisible: true });

  // ---- The beds ----
  WING_BEDS.forEach(([u, v], i) => {
    const s = Math.sign(u);
    const [x, z] = at(u, v);
    kit.bed(x, F, z, s > 0 ? p.yaw + Math.PI : p.yaw, i % 2 ? pale : color);
    const [tx, tz] = at(s * 1.86, v);
    kit.in("trunk", tx, F, tz, s > 0 ? right : left, { scale: 0.95, color });
    kit.solid([tx, F + 0.24, tz], [0.6, 0.48, 1], p.yaw);
    if (i % 3 === 2) return;
    // A little table between each two, with a candle.
    const [nx, nz] = at(s * 4.2, v + 0.975);
    kit.table(nx, F, nz, 0.46, 0.46, 0.62);
    props.push({ kind: "candle", pos: [nx, F + 0.62, nz], scale: 0.9 });
  });

  // ---- The bay at the front ----
  if (p.dorm === "boys") {
    // A game somebody is losing.
    const [x, z] = at(0, 7.95);
    kit.in("chessTable", x, F, z, p.yaw + 0.2, { scale: 0.86 });
    kit.solid([x, F + 0.4, z], [1.3, 0.8, 1.3], p.yaw + 0.2);
    for (const s of [-1, 1]) {
      const [cx, cz] = at(s * 1.2, 7.95);
      kit.chair(cx, F, cz, s > 0 ? right : left, color);
    }
  } else {
    // A desk with a view, and a telescope that's rarely pointed at the stars.
    const [x, z] = at(0.55, 8.45);
    kit.in("desk", x, F, z, back, { stretch: [0.44, 0.88, 0.5], color });
    kit.solid([x, F + 0.42, z], [1.8, 0.84, 0.84], p.yaw);
    kit.in("deskSet", x, F + 0.88, z, back, { scale: 0.72, color: "#c9ccd8" });
    const [cx, cz] = at(0.55, 7.5);
    kit.chair(cx, F, cz, out, color);
    const [tx, tz] = at(-1.5, 8.2);
    kit.put("telescope", tx, F, tz, out - 0.4, { inside: true });
    kit.solid([tx, F + 0.8, tz], [0.5, 1.6, 0.5]);
  }

  // ---- The rest ----
  {
    const [x, z] = at(3.3, 0.72);
    kit.in("wardrobe", x, F, z, out, { color });
    kit.solid([x, F + 1.3, z], [1.86, 2.6, 0.82], p.yaw);
    if (p.door > -1) {
      const [bx, bz] = at(-3.3, 0.62);
      kit.books(bx, bz, 1.9, out, F, 2.9, 0.5, { inside: true });
    }
    const [rx, rz] = at(0, 4.2);
    const sideways = Math.abs(Math.sin(p.yaw)) > 0.5;
    kit.rug(rx, F + 0.008, rz, sideways ? 5.2 : 2.4, sideways ? 2.4 : 5.2, color);
    for (const v of [1.4, 3.2, 5.0, 6.8]) box(-H + T, H - T, top - 0.28, top, v - 0.12, v + 0.12, OAK);
    const [lx, lz] = at(0, 4.1);
    props.push({ kind: "chandelier", pos: [lx, top - 0.2, lz], size: [1, 1.1], light: false, inside: true });
    for (const s of [-1, 1]) {
      const [bx, bz] = at(s * (H - T - 0.07), 5.18);
      props.push({ kind: "banner", pos: [bx, top - 0.35, bz], yaw: s > 0 ? right : left, size: [0.9, 1.9], color, name: look.emblem });
    }
    const [px, pz] = at(p.door, 0.36);
    props.push({ kind: "painting", pos: [px, F + 3.72, pz], yaw: out, size: [1, 1.15], name: `crest|${look.crest}`, color, inside: true });
  }
  const [sx, sz] = at(p.door, -1.2);
  const [mx, mz] = at(0, 4.4);
  return {
    labels: [{ pos: [sx, F + 3.05, sz], title: DORM_NAME[p.dorm], subtitle: look.house, color, near: 6.5, width: 1.7 }],
    lights: [{ pos: [mx, F + 2.9, mz], color: "#ffc98a", intensity: 24, distance: 12 }],
  };
}

// For whoever sleeps there: the middle of each bed, for the timetables.
export function wingBeds(p: Pick<WingPlace, "x" | "z" | "yaw">): [number, number][] {
  return WING_BEDS.map(([u, v]) => wingSpot(p, u, v));
}
