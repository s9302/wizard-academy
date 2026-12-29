// The castle's day: who's where at what hour, and what they're doing there.
//
// A day is 24 minutes (dayCycle.ts), so an hour here is a minute. Everybody
// has a timetable: "at 9.2, off to this spot, to do that". The hour comes from
// the server's clock and nothing is left to chance, so every player sees the
// same people in the same places, and the server never hears about it.
//
// The ways between the spots (round the tables, up the stairs) are worked out
// beforehand and kept in castleWays.ts. After changing a spot, a timetable or
// the castle:
//   node client/scripts/npc-ways.ts     # find the ways again
//   node client/scripts/npc-check.ts    # walk them all
//
// Angles are an avatar's own rotation: it looks toward (-sin yaw, -cos yaw).

import { DEEP, L1, L2, L3, SCHOOL } from "../../../shared/src/levels/academyPlan.ts";
import { ELF_BED_HIGH, ELF_BEDS, ELF_SEATS } from "../../../shared/src/levels/academyElves.ts";
import { HALL_STUDENTS } from "../../../shared/src/hallStudents.ts";
import { BENCHES, DESK_Z, ELBOW, POTIONS_MID, STOOL } from "../../../shared/src/levels/academyPotions.ts";
import { SEER_TABLES, TELESCOPES } from "../../../shared/src/levels/academySchoolRooms.ts";
import { wingBeds, type Dorm } from "../../../shared/src/levels/academyDorms.ts";
import { TOWER_THIRD, TOWER_UPPER } from "../../../shared/src/levels/academyHouses.ts";
import { LION_DORMS } from "../../../shared/src/levels/academyLion.ts";
import { RAVEN_DORMS } from "../../../shared/src/levels/academyRaven.ts";
import { quartersBeds } from "../../../shared/src/levels/academyQuarters.ts";
import { DORMS, SNAKE_BEDS } from "../../../shared/src/levels/academySnake.ts";
import type { HouseId } from "../../../shared/src/houses.ts";
import type { Level, Prop } from "../../../shared/src/levels/types.ts";
import type { Doing } from "../../../shared/src/npcs.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";

export type Spot = {
  at: Vec3; // on the floor
  yaw: number;
  sit?: number; // on something this high (m)
  lie?: number; // on something this high
  fly?: boolean; // where they take off from, over the broom pitch
  home?: HouseId; // in this house's rooms: you get there by its door
};
export type Stop = { hour: number; spot: string; doing: Doing };

const HALF = Math.PI / 2;

// Into a house and out again: where they stand before its door, and behind it.
// Nobody waits for a riddle or a serpent twice a day: a door lets its own
// people straight through. (The lion takes its friends up from the niche in
// its foot. Hufflepuff's door is simply open.)
export const HOUSE_DOORS: Record<HouseId, { out: Vec3; in: Vec3 }> = {
  liondor: { out: [-35, 0, -20.6], in: [-31.1, 40, -26.6] },
  simpletonpuff: { out: [35, 1.92, -76.6], in: [35, 1.92, -76.6] },
  ravenhand: { out: [46.6, 44, -98], in: [41.4, 44, -98] },
  snakerins: { out: [-73.7, -15, -85], in: [-78.6, -15, -85] },
};

export function castleSpots(level: Level): Record<string, Spot> {
  const spots: Record<string, Spot> = {};
  const stand = (id: string, x: number, y: number, z: number, yaw: number, more: Partial<Spot> = {}) => {
    if (spots[id]) throw new Error(`two spots called ${id}`);
    spots[id] = { at: [x, y, z], yaw, ...more };
  };
  // Furniture, by about where it stands: it may be moved a little without anyone minding.
  const furniture = (names: string[], x: number, y: number, z: number): Prop => {
    let best: Prop | null = null;
    let near = 1;
    for (const p of level.props ?? []) {
      if (p.kind !== "model" || !names.includes(p.name!)) continue;
      const d = Math.hypot(p.pos[0] - x, p.pos[1] - y, p.pos[2] - z);
      if (d < near) [best, near] = [p, d];
    }
    if (!best) throw new Error(`no ${names[0]} at ${x}, ${y}, ${z}`);
    return best;
  };
  const SEATS = ["chair", "throne", "goldThrone", "armchair", "sofa", "bench", "pouf"];
  const HIGH: Record<string, number> = { chair: 0.47, throne: 0.52, goldThrone: 0.56, armchair: 0.45, sofa: 0.45, bench: 0.47, pouf: 0.4 };
  // aside: how far along a sofa or a bench.
  const seat = (id: string, x: number, y: number, z: number, home?: HouseId, aside = 0) => {
    const p = furniture(SEATS, x, y, z);
    const yaw = p.yaw ?? 0;
    const out = p.name === "sofa" || p.name === "armchair" ? 0.1 : 0.02;
    stand(id, p.pos[0] + Math.cos(yaw) * aside + Math.sin(yaw) * out, p.pos[1], p.pos[2] - Math.sin(yaw) * aside + Math.cos(yaw) * out, yaw + Math.PI, { sit: HIGH[p.name!], home });
  };
  const sofa = (id: string, x: number, y: number, z: number, home?: HouseId) => [-0.85, 0, 0.85].forEach((a, i) => seat(`${id}.${i}`, x, y, z, home, a));
  const bench = (id: string, x: number, y: number, z: number) => [-0.48, 0.48].forEach((a, i) => seat(`${id}.${i}`, x, y, z, undefined, a));
  const beds = (house: HouseId, dorm: Dorm, y: number, at: [number, number][]) =>
    at.forEach(([x, z], i) => {
      const p = furniture(["bed"], x, y, z);
      stand(`${house}.${dorm}.${i}`, p.pos[0], p.pos[1], p.pos[2], (p.yaw ?? 0) - HALF, { lie: 0.72, home: house });
    });

  // ---- The Great Hall ----
  for (const [house, z] of [["liondor", -59.5], ["ravenhand", -54.8], ["simpletonpuff", -48.2], ["snakerins", -43.5]] as const) {
    // From the doors (0) all the way to the dais (21). Nobody sits quite in line.
    const off = (i: number) => 0.16 * Math.sin(i * 12.9 + z);
    for (let i = 0; i < 22; i++) {
      stand(`hall.${house}.n${i}`, -51.2 - i * 1.25 + off(i), 0, z - 1.02, Math.PI + off(i + 40), { sit: 0.47 });
      stand(`hall.${house}.s${i}`, -51.5 - i * 1.25 + off(i + 80), 0, z + 1.02, off(i + 120), { sit: 0.47 });
    }
  }
  for (let i = -5; i <= 5; i++) seat(`high.${i}`, -87.9, 0.75, -51.5 + i * 1.28);
  stand("hall.door", -47.2, 0, -47, -0.9);
  stand("hall.front", -80.6, 0, -49.6, -HALF);
  stand("ante", -36.6, 0, -40, 0.5);
  bench("ante.bench", -36, 0, -38.5);
  bench("gallery.bench", -45.1, 7.6, -43.9);
  stand("trials", -12.5, 0, -40, -0.9);
  stand("grandstairs", 36.4, 0, -31.5, 2.4);

  // ---- Upstairs ----
  stand("portraits.west", -9.6, 7.6, -53, Math.PI);
  stand("portraits.east", 12.5, 7.6, -53, Math.PI);
  stand("landing", 13.6, 7.6, -36, HALF);
  sofa("lounge.sofa", -21.4, 7.6, -40.75);
  seat("lounge.a", -25.4, 7.6, -43.15);
  seat("lounge.b", -25.4, 7.6, -38.35);
  seat("lounge.chess.0", -14.2, 7.6, -46.15);
  seat("lounge.chess.1", -14.2, 7.6, -43.85);
  stand("library.desk", -16.5, 7.6, -58.8, 0.4);
  stand("library.stacks", -12.6, 7.6, -77.4, HALF);
  stand("library.gallery", -17.4, 12.4, -85.4, 0);
  [[-14.5, -62.65], [-13.2, -62.65], [-11.9, -62.65], [-14.5, -60.35], [-13.2, -60.35], [-11.9, -60.35], [-14.5, -68.65], [-13.2, -68.65], [-14.5, -66.35], [-13.2, -66.35]].forEach(([x, z], i) => seat(`library.${i}`, x, 7.6, z));
  // (Two long tables in the great hall: a south and a north side each.)
  [-22.7, -14.1].flatMap((x) => [-79.05, -81.35].flatMap((z) => [-1.3, 0, 1.3].map((d) => [x + d, z]))).forEach(([x, z], i) => seat(`library.hall.${i}`, x, 7.6, z));
  stand("champions", 2.6, 7.6, -62, 0.6);
  // ---- The Cloister, and the Headmaster's tower ----
  seat("office.chair", 45, 22.3, -7.3);
  stand("office.window", 46.9, 22.3, -8.3, 0);
  seat("filch.desk", 42.35, 0.04, 9.2);
  stand("trophies.case", 43.3, 0.04, 19.6, HALF);
  stand("cloister.walk", 51.6, 0.04, 13.6, -HALF);
  stand("cloister.lake", 66.6, 0.04, 9.6, -HALF);
  stand("covered", 56.3, L1, -16.6, -HALF);
  seat("umbridge.desk", 42.6, L1, 10);
  seat("umbridge.arm", 47.9, L1, 12.4);
  seat("lockhart.desk", 42.8, L1, 18.6);
  stand("lockhart.picture", 42.6, L1, 20.4, HALF);
  seat("slughorn.table", 44, L1, 29.6);
  seat("slughorn.arm", 52.2, L1, 32.6);
  stand("slughorn.shelf", 46.2, L1, 24.9, 0);
  stand("charms.front", 35.4, 7.6, -59.2, -HALF);
  [[39.65, 7.6, -58.2], [39.65, 7.6, -60], [39.65, 7.6, -62], [39.65, 7.6, -63.8], [43.85, 7.9, -58.2], [43.85, 7.9, -60], [43.85, 7.9, -62], [43.85, 7.9, -63.8], [48.05, 8.2, -58.2], [48.05, 8.2, -60], [48.05, 8.2, -62], [48.05, 8.2, -63.8]].forEach(([x, y, z], i) => seat(`charms.${i}`, x, y, z));

  // ---- The Schoolroom Wing ----
  // Twelve seats in every classroom, and where the teacher stands.
  const classroom = (id: string, y: number, room: number, flip = false) => {
    const [z0, z1] = SCHOOL.rooms[room];
    const at = (v: number) => (flip ? z1 - v : z0 + v);
    stand(`${id}.front`, 61.6, y, at(2.8), flip ? 0 : Math.PI);
    [4.7, 7, 9.3].flatMap((v) => [61.3, 65.3].flatMap((x) => [-0.46, 0.46].map((d) => [x + d, at(v + 0.66)]))).forEach(([x, z], i) => seat(`${id}.${i}`, x, y, z));
  };
  classroom("defence", 0, 0, true);
  classroom("transfiguration", 0, 2);
  classroom("history", L1, 0);
  classroom("runes", L1, 2, true);
  classroom("arithmancy", L2, 0);
  classroom("muggles", L2, 1, true);
  stand("choir.front", 63.6, L1 + 0.3, -48, Math.PI);
  [[61.4, 9.85, 0.6], [63, 9.85, 0.6], [64.6, 9.85, 0.6], [62.2, 11.2, 0.9], [63.8, 11.2, 0.9], [65.4, 11.2, 0.9]].forEach(([x, v, h], i) => stand(`choir.${i}`, x, L1 + h, SCHOOL.rooms[1][0] + v, 0));
  // The teachers' lounge.
  // (The middle chair on the south side is boxed in: nobody could get to it.)
  [[61, -43.28], [62.6, -43.28], [64.2, -43.28], [61, -41.32], [0, 0], [64.2, -41.32]].forEach(([x, z], i) => x && seat(`staff.table.${i}`, x, 0, z));
  [[64.1, -48.8], [65.5, -48.8], [64.1, -44.2], [65.5, -44.2]].forEach(([x, z], i) => seat(`staff.arm.${i}`, x, 0, z));
  sofa("staff.sofa", 62.2, 0, -46.5);
  stand("staff.letters", 65.6, 0, -51.4, 0);
  // Everybody's own bed, in the Professors' Quarters.
  for (const { who, at } of quartersBeds()) {
    const p = furniture(["bed"], ...at);
    stand(`quarters.${who}`, p.pos[0], p.pos[1], p.pos[2], (p.yaw ?? 0) - HALF, { lie: 0.72 });
  }
  // Up on the roof: Divination, and the telescopes.
  stand("divination.front", 62.4, L3, -36.9, Math.PI);
  seat("divination.chair", 66.6, L3, -38.6);
  SEER_TABLES.forEach(([x, z], k) => {
    for (let i = 0; i < 4; i++) {
      const t = (i * Math.PI) / 2 + Math.PI / 4;
      seat(`divination.${k * 4 + i}`, x + Math.sin(t) * 1.15, L3, z + Math.cos(t) * 1.15);
    }
  });
  stand("astronomy.front", 59.4, L3, -52.4, -1.9);
  TELESCOPES.forEach(([x, z], i) => stand(`astronomy.${i}`, x + (x > 60 ? -1.15 : 1.15), L3, z + 0.25, x > 60 ? -HALF : HALF));

  // ---- The infirmary, the cellars ----
  stand("infirmary", 48.9, 0, -57.8, -HALF);
  stand("infirmary.beds", 38.8, 0, -61.4, 0);
  seat("infirmary.chair", 52.4, 0, -57.2);
  // ---- Potions, in the dungeons: two to a bench, front row first ----
  BENCHES.flatMap(([x, z]) => [-ELBOW, ELBOW].map((d) => [x + d, z + STOOL])).forEach(([x, z], i) => seat(`potions.${i}`, x, DEEP, z));
  stand("potions.desk", POTIONS_MID - 0.4, DEEP, DESK_Z - 1.1, Math.PI);
  stand("potions.brew", POTIONS_MID + 0.95, DEEP, DESK_Z - 1, Math.PI);
  const C = -6.6;
  stand("larder.pear", -43.7, C, -51.9, HALF);
  stand("larder.guard", -43.3, C, -49.9, 0.3);
  stand("larder.end", -43.6, C, -56.4, 0);
  stand("kitchen.middle", -57.6, C, -51.8, -HALF);
  [-55.2, -51.5, -47.8].forEach((z, i) => stand(`kitchen.range.${i}`, -76.6, C, z, HALF));
  stand("kitchen.prep.0", -68.6, C, -50.3, 0);
  stand("kitchen.prep.1", -61.4, C, -52.7, Math.PI);
  stand("kitchen.prep.2", -67.6, C, -52.7, Math.PI);
  stand("kitchen.table.0", -58, C, -46.9, Math.PI);
  stand("kitchen.table.2", -65, C, -46.9, Math.PI);
  stand("kitchen.table.1", -66, C, -56.1, 0);
  // The elves' own room: a bunk each, and a cushion by the fire.
  ELF_BEDS.forEach(([x, z], i) => stand(`elves.bed.${i}`, x, C, z, HALF, { lie: ELF_BED_HIGH }));
  ELF_SEATS.forEach(([x, z], i) => seat(`elves.fire.${i}`, x, C, z));

  // ---- The plaza and the court ----
  stand("plaza.spellbook", -7.4, 0, 9.4, 2.4);
  stand("plaza.chronicle", -7.8, 0, -7.4, 0.9);
  stand("plaza.arena", -12.6, 0, 3.6, -1.9);
  for (const [i, [x, z]] of [[-5.6, -5.6], [-5.6, 5.6], [5.6, -5.6], [5.6, 5.6]].entries()) bench(`plaza.bench${i}`, x, 0.3, z);
  stand("court.a", 10.4, 0, 14.6, 1.9);
  stand("court.b", 9, 0, 15.6, -0.9);
  stand("court.c", 9, 0, 14, -2.2);
  stand("court.south", -4.6, 0, 19, -2.6);
  stand("court.east", 21, 0, -15, 1.2);
  stand("court.west", -21, 0, -15, -1.2);
  bench("court.bench", -39.8, 0, -4);
  // Watching the Mad-Eye at work.
  stand("duel.a", 51.2, 1.02, 29.6, -HALF);
  stand("duel.b", 58.4, 1.02, 29.6, HALF);
  stand("duel.teacher", 54.8, 0.04, 31.8, 0);
  stand("duel.watch", 52.4, 0.04, 27.2, Math.PI);
  stand("duel.door", 60.4, 0.04, 26.4, Math.PI - 0.6);

  // ---- The grounds ----
  stand("greenhouse.end", -63.6, 0, -27.1, -HALF);
  stand("greenhouse.0", -61.4, 0, -26.2, Math.PI);
  stand("greenhouse.1", -59.6, 0, -27.8, 0);
  stand("greenhouse.2", -58, 0, -26.2, Math.PI);
  stand("greenhouse.lawn", -52, 0, -23.6, -1);
  stand("hut", -83.6, 0, 19.2, 2.2);
  stand("hut.night", -84.4, 0, 20.6, -2.6);
  stand("pumpkins", -77.9, 0, 28.2, -2.2);
  stand("pumpkins.gate", -79.6, 0, 22, 2.8);
  stand("wood", -49.6, 0, -67.6, 0.8);
  bench("lookout.n", 66, 0, -19.4);
  bench("lookout.s", 66, 0, -14.6);
  stand("pitch.whistle", 4, 0, -88.4, 0);
  bench("pitch.bench", 4, 0, -85);
  for (let i = 0; i < 6; i++) stand(`pitch.${i}`, -12 + i * 2.8, 0, -92 - (i % 2) * 1.4, 0, { fly: true });

  // ---- Gryffindor ----
  {
    const [h, y] = ["liondor", 40] as const;
    sofa(`${h}.sofa`, -35, y, -34.7, h);
    seat(`${h}.a`, -38.7, y, -33, h);
    seat(`${h}.b`, -38.6, y, -29.6, h);
    seat(`${h}.c`, -31.5, y, -28.6, h);
    seat(`${h}.desk.0`, -30.25, y, -31.8, h);
    seat(`${h}.desk.1`, -30.25, y, -30.6, h);
    stand(`${h}.corner.0`, -37.2, y, -26.6, -1.2, { home: h });
    stand(`${h}.corner.1`, -36, y, -26.9, 1.3, { home: h });
    // By the books, telling each other stories.
    stand(`${h}.books.0`, -38.6, y, -36.1, -1.2, { home: h });
    stand(`${h}.books.1`, -37.5, y, -35.9, 1.4, { home: h });
    for (const d of LION_DORMS) beds(h, d.dorm, d.y, wingBeds(d));
  }
  // ---- Hufflepuff ----
  {
    const [h, y] = ["simpletonpuff", 15] as const;
    sofa(`${h}.sofa`, 34, y, -70.7, h);
    seat(`${h}.a`, 31.7, y, -68.6, h);
    seat(`${h}.b`, 36.4, y, -68.6, h);
    seat(`${h}.desk.0`, 31.7, y, -72.9, h);
    seat(`${h}.desk.1`, 33.1, y, -72.9, h);
    seat(`${h}.desk.2`, 31.7, y, -75.1, h);
    seat(`${h}.desk.3`, 33.1, y, -75.1, h);
    beds(h, "boys", TOWER_UPPER, [[31.15, -76.6], [31.15, -74.4], [31.15, -72.2], [31.15, -70], [36.95, -75.8], [36.95, -73.6], [36.95, -71.4]]);
    beds(h, "girls", TOWER_THIRD, [[31.15, -76.6], [31.15, -74.4], [31.15, -72.2], [38.85, -76.6], [38.85, -74.4], [38.85, -72.2], [38.85, -70]]);
  }
  // ---- Ravenclaw ----
  {
    const [h, y] = ["ravenhand", 44] as const;
    sofa(`${h}.sofa`, 36, y, -101.4, h);
    seat(`${h}.a`, 38.3, y, -103, h);
    seat(`${h}.b`, 33.7, y, -103, h);
    seat(`${h}.c`, 38.85, y, -91.5, h);
    seat(`${h}.chess.0`, 34.2, y, -91.38, h);
    seat(`${h}.chess.1`, 36.5, y, -91.58, h);
    seat(`${h}.desk`, 29.86, y, -95.46, h);
    for (const d of RAVEN_DORMS) beds(h, d.dorm, d.y, wingBeds(d));
  }
  // ---- Slytherin ----
  {
    const [h, y] = ["snakerins", -15] as const;
    sofa(`${h}.sofa`, -86.8, y, -83.1, h);
    sofa(`${h}.window`, -93.5, y, -88.2, h);
    seat(`${h}.a`, -89.55, y, -81.3, h);
    seat(`${h}.b`, -84.05, y, -81.3, h);
    seat(`${h}.chess.0`, -88.15, y, -88.5, h);
    seat(`${h}.chess.1`, -85.45, y, -87.7, h);
    seat(`${h}.lake`, -93.5, y, -81.9, h);
    for (const { dorm, at } of DORMS) beds(h, dorm, y, [at[3] - 1.15, at[2] + 1.15].flatMap((z) => SNAKE_BEDS.map((x): [number, number] => [x, z])));
  }
  for (const s of Object.values(spots)) for (let i = 0; i < 3; i++) s.at[i] = Math.round(s.at[i] * 1000) / 1000;

  // ---- Where the ghosts drift (they don't mind walls) ----
  stand("ghost.hall", -62, 0, -51.5, -HALF);
  stand("ghost.ante", -37, 0, -56, 0.6);
  stand("ghost.portraits", -20, 7.6, -53, -HALF);
  stand("ghost.terrace", -45, 0, -34, Math.PI);
  stand("ghost.lion", -31.3, 0, -22.7, 1.2);
  stand("ghost.court", -20, 0, -19, -1.4);
  stand("ghost.bridge", 48.2, 22.8, -90.6, 0);
  stand("ghost.library", -18.4, 12.4, -78, -2.6);
  stand("ghost.nowhere", 40, 15.2, -53, -HALF);
  stand("ghost.cell", -56.4, -15, -80.9, Math.PI);
  stand("ghost.vigil", -70.5, -15, -85, HALF);
  stand("ghost.history", 61.6, L1, SCHOOL.rooms[0][0] + 2.8, Math.PI);
  stand("ghost.sinks", 62.4, 15.2, -61.7, 0.3);
  stand("ghost.prefects", 48.6, L1, -22.2, Math.PI);
  stand("ghost.staff", 66.3, 0, -46.5, HALF);
  stand("ghost.under", -86.8, -15, -91, 0.4);
  return spots;
}

// ---- The timetables ----
// "hour spot doing": from that hour they're on their way there (give them
// time: from one end of the castle to the other takes over an hour).

const day = (text: string): Stop[] =>
  text.split(";").map((line) => {
    const [hour, spot, doing] = line.trim().split(/\s+/);
    return { hour: Number(hour), spot, doing: doing as Doing };
  });

export const TIMETABLES: Record<string, Stop[]> = {
  // ---- Those who teach ----
  mcgonagall: day("5.6 high.1 eat; 8 transfiguration.front teach; 11.9 staff.table.0 eat; 13.4 staff.letters work; 14.8 plaza.spellbook rest; 18.2 high.1 eat; 20 trials patrol; 21.6 portraits.west patrol; 23 quarters.mcgonagall sleep"),
  dumbledore: day("5.8 high.0 eat; 8.8 plaza.chronicle rest; 12 high.0 eat; 13.7 lookout.s.0 rest; 16.2 plaza.chronicle rest; 18.1 high.0 eat; 20.2 office.chair work; 0.4 office.window work; 1.6 quarters.dumbledore sleep"),
  snape: day("5.4 high.-1 eat; 8.1 potions.desk teach; 11.7 high.-1 eat; 13.5 potions.desk teach; 16.4 potions.brew work; 18.1 high.-1 eat; 20.1 potions.brew work; 22.2 trials patrol; 23.6 larder.end patrol; 0.9 quarters.snape sleep"),
  flitwick: day("5.2 high.2 eat; 7.9 charms.front teach; 11.4 high.2 eat; 13.3 charms.front teach; 15.6 choir.front teach; 17.6 high.2 eat; 20 charms.front work; 21.9 quarters.flitwick sleep"),
  sprout: day("5.5 high.-2 eat; 8.6 greenhouse.end teach; 12.2 high.-2 eat; 13.8 greenhouse.end teach; 18.1 high.-2 eat; 20.3 quarters.sprout sleep"),
  moody: day("6 high.-4 eat; 8.8 duel.teacher teach; 12.2 plaza.arena patrol; 18.3 high.-4 eat; 20 plaza.arena patrol; 23 court.south patrol; 0.4 court.east patrol; 1.8 quarters.moody sleep"),
  hooch: day("5.4 high.4 eat; 8.3 pitch.whistle teach; 11.2 high.4 eat; 13.5 pitch.whistle teach; 17.4 high.4 eat; 20.1 staff.sofa.0 rest; 22.8 quarters.hooch sleep"),
  hagrid: day("6 high.5 eat; 8.7 hut work; 11.6 high.5 eat; 13.4 pumpkins teach; 16.3 wood patrol; 18 high.5 eat; 20 wood patrol; 21.8 hut.night sleep"),
  // (These hardly ever leave the Schoolroom Wing.)
  lupin: day("6.1 high.-3 eat; 8.8 defence.front work; 12 staff.table.1 eat; 13.2 defence.front teach; 17.5 high.-3 eat; 20 staff.arm.0 read; 23 quarters.lupin sleep"),
  vector: day("6.8 staff.table.2 eat; 8.6 arithmancy.front work; 11.7 staff.table.2 eat; 13.2 arithmancy.front teach; 17.6 staff.table.2 eat; 19.6 staff.arm.1 read; 22 quarters.vector sleep"),
  babbling: day("7 staff.table.3 eat; 8.7 runes.front work; 12.1 staff.table.3 eat; 13.4 runes.front work; 16 runes.front teach; 18.2 staff.table.3 eat; 19.8 staff.arm.2 read; 22.2 quarters.babbling sleep"),
  burbage: day("7.1 staff.table.5 eat; 8.9 muggles.front work; 11.9 staff.table.5 eat; 13.3 muggles.front teach; 17.7 staff.table.5 eat; 19.7 staff.arm.3 rest; 22.4 quarters.burbage sleep"),
  trelawney: day("8 divination.chair rest; 10 divination.front work; 13 divination.front teach; 17.5 divination.chair rest; 20.2 staff.table.5 eat; 22.3 quarters.trelawney sleep"),
  sinistra: day("4 quarters.sinistra sleep; 14.6 staff.table.1 eat; 17 astronomy.front work; 21.2 astronomy.front teach; 0.4 astronomy.front work"),
  // (And these are seldom seen outside the Cloister.)
  slughorn: day("6.4 slughorn.table eat; 8.6 slughorn.shelf work; 11.6 slughorn.table eat; 13.6 trophies.case rest; 15.8 slughorn.arm rest; 18 slughorn.table eat; 20.4 slughorn.arm rest; 23 slughorn.arm sleep"),
  lockhart: day("7 lockhart.picture rest; 8.6 duel.watch teach; 12.2 lockhart.desk eat; 13.4 lockhart.desk work; 16 cloister.walk rest; 18.4 lockhart.desk eat; 20 lockhart.desk work; 23.4 lockhart.desk sleep"),
  umbridge: day("6.6 umbridge.desk eat; 8 umbridge.desk work; 9.6 duel.door patrol; 12 umbridge.desk eat; 13.6 covered patrol; 16.4 cloister.lake patrol; 18 umbridge.desk eat; 19.4 umbridge.desk work; 22.4 umbridge.arm sleep"),
  // ---- Those who keep it running ----
  filch: day("7 hall.door patrol; 9.2 ante patrol; 11 grandstairs patrol; 12.6 hall.door patrol; 14 portraits.east patrol; 16 filch.desk work; 17.6 hall.door patrol; 20.2 ante patrol; 21.8 portraits.east patrol; 23.4 landing patrol; 0.8 trials patrol; 1.9 larder.end patrol; 3 quarters.filch sleep"),
  pince: day("5.6 high.-5 eat; 8.3 library.desk work; 11.8 high.-5 eat; 13.6 library.desk work; 15.4 library.stacks work; 16.2 library.gallery work; 17 library.desk work; 18.2 high.-5 eat; 20.1 library.desk work; 22.6 quarters.pince sleep"),
  pomfrey: day("5.5 high.3 eat; 8.3 infirmary work; 10.4 infirmary.beds work; 11.8 high.3 eat; 13.8 infirmary work; 16 infirmary.beds work; 18 high.3 eat; 20.2 infirmary work; 22.6 quarters.pomfrey sleep"),
  molly: day("4.6 kitchen.prep.1 work; 7 kitchen.middle work; 9.5 kitchen.table.0 work; 11 kitchen.prep.1 work; 12.6 kitchen.middle work; 15.4 kitchen.table.1 work; 17 kitchen.prep.1 work; 18.8 kitchen.middle work; 23.4 kitchen.middle sleep"),
  dobby: day("4.4 kitchen.range.0 work; 5.6 kitchen.prep.0 work; 7 kitchen.table.0 work; 8.6 kitchen.range.0 work; 10.4 kitchen.prep.0 work; 12 kitchen.table.0 work; 14 kitchen.range.1 work; 16 kitchen.prep.0 work; 18 kitchen.table.0 work; 20 kitchen.range.0 work; 21.4 elves.fire.0 rest; 22.8 elves.bed.0 sleep"),
  winky: day("5 kitchen.range.2 work; 7.4 kitchen.table.1 work; 9 kitchen.range.2 work; 11.4 kitchen.table.1 work; 13.2 kitchen.prep.2 work; 14.8 kitchen.range.2 work; 17.4 kitchen.prep.2 work; 19 kitchen.table.1 work; 20.4 elves.fire.1 rest; 21.7 elves.bed.1 sleep"),
  kreacher: day("5.4 kitchen.range.1 work; 8 kitchen.prep.2 work; 10 kitchen.range.1 work; 12.2 kitchen.table.2 work; 15 kitchen.range.0 work; 17 kitchen.range.1 work; 19.4 kitchen.prep.0 work; 20.9 elves.fire.2 rest; 22.1 elves.bed.2 sleep"),
  // ---- Those who used to live here ----
  binns: day("7.4 ghost.history teach; 12 ghost.staff rest; 13.2 ghost.history teach; 17.6 ghost.staff rest"),
  nick: day("6.4 ghost.hall rest; 9.4 ghost.ante rest; 12 ghost.hall rest; 14.2 ghost.portraits rest; 17.8 ghost.hall rest; 20.8 ghost.ante rest; 23.6 ghost.terrace rest; 3 ghost.portraits rest"),
  myrtle: day("5 ghost.sinks rest; 20.5 ghost.prefects rest; 22.4 ghost.sinks rest"),
  cadogan: day("5 ghost.lion rest; 21 ghost.court patrol; 0.4 ghost.lion rest; 2.6 ghost.court patrol"),
  greylady: day("6 ghost.bridge rest; 12.4 ghost.nowhere rest; 15.6 ghost.bridge rest; 23 ghost.library rest"),
  baron: day("6 ghost.cell rest; 12.2 ghost.hall rest; 13.8 ghost.cell rest; 17 ghost.vigil rest; 20.6 ghost.under rest; 1 ghost.cell rest"),

  // ---- Gryffindor ----
  harry: day("6.4 hall.liondor.n9 eat; 8.6 potions.0 learn; 12.2 hall.liondor.n9 eat; 13.5 defence.0 learn; 16.3 pitch.0 fly; 18.1 hall.liondor.n9 eat; 20.2 liondor.sofa.0 rest; 22.1 liondor.boys.0 sleep"),
  ron: day("6.42 hall.liondor.n10 eat; 8.62 potions.1 learn; 12.22 hall.liondor.n10 eat; 13.52 defence.1 learn; 16.3 lounge.chess.0 rest; 18.1 hall.liondor.n10 eat; 20.22 liondor.sofa.1 rest; 22.14 liondor.boys.1 sleep"),
  hermione: day("6.1 hall.liondor.s9 eat; 7.8 library.0 read; 9.3 potions.2 learn; 12.1 hall.liondor.s9 eat; 13.4 arithmancy.0 learn; 16.2 runes.0 learn; 18.1 hall.liondor.s9 eat; 19.9 library.hall.1 read; 21.4 liondor.sofa.2 read; 22.9 liondor.girls.0 sleep"),
  neville: day("6.6 hall.liondor.s10 eat; 8.5 greenhouse.0 work; 12.1 hall.liondor.s10 eat; 13.56 defence.2 learn; 17.6 hall.liondor.s10 eat; 20.1 liondor.b rest; 21.9 liondor.boys.2 sleep"),
  ginny: day("6.5 hall.liondor.n11 eat; 8.2 history.0 learn; 11.6 hall.liondor.n11 eat; 13.7 pitch.1 fly; 17.9 hall.liondor.n11 eat; 20.06 liondor.c rest; 22 liondor.girls.1 sleep"),
  seamus: day("6.55 hall.liondor.s11 eat; 8.44 charms.1 learn; 12.14 hall.liondor.s11 eat; 13.75 defence.3 learn; 16.34 lounge.chess.1 rest; 18.14 hall.liondor.s11 eat; 20.24 liondor.desk.0 read; 22.2 liondor.boys.3 sleep"),
  // (These two are hardly ever in bed.)
  fred: day("6.9 hall.liondor.n4 eat; 8.7 duel.a learn; 11.5 hall.liondor.n4 eat; 13.74 pitch.2 fly; 16.2 plaza.bench0.0 rest; 18.1 hall.liondor.n4 eat; 20.1 liondor.corner.0 rest; 22.5 larder.pear patrol; 0.6 gallery.bench.0 patrol; 2.4 lounge.sofa.0 patrol; 4 liondor.boys.4 sleep"),
  george: day("6.92 hall.liondor.s4 eat; 8.73 duel.b learn; 11.53 hall.liondor.s4 eat; 13.78 pitch.3 fly; 16.24 plaza.bench0.1 rest; 18.13 hall.liondor.s4 eat; 20.13 liondor.corner.1 rest; 22.53 larder.guard patrol; 0.63 gallery.bench.1 patrol; 2.43 lounge.sofa.1 patrol; 4.03 liondor.boys.5 sleep"),
  // ---- Ravenclaw ----
  luna: day("5 hall.ravenhand.n5 eat; 8.3 pumpkins.gate work; 11.8 hall.ravenhand.n5 eat; 13.4 divination.0 learn; 17.5 hall.ravenhand.n5 eat; 20 astronomy.0 learn; 23.8 ravenhand.girls.0 sleep"),
  cho: day("5.04 hall.ravenhand.n6 eat; 8.35 charms.5 learn; 12.12 hall.ravenhand.n6 eat; 13.6 potions.0 learn; 15.6 pitch.4 fly; 18 hall.ravenhand.n6 eat; 20.04 astronomy.1 learn; 23.84 ravenhand.girls.1 sleep"),
  padma: day("5.02 hall.ravenhand.n7 eat; 8.4 charms.6 learn; 12 hall.ravenhand.n7 eat; 13.5 divination.1 learn; 17.4 hall.ravenhand.n7 eat; 19.6 ravenhand.sofa.2 read; 23.2 ravenhand.girls.2 sleep"),
  terry: day("5.1 hall.ravenhand.s6 eat; 8.46 charms.7 learn; 12.08 hall.ravenhand.s6 eat; 13.55 arithmancy.1 learn; 17.6 hall.ravenhand.s6 eat; 20.08 astronomy.2 learn; 23.88 ravenhand.boys.0 sleep"),
  michael: day("4.94 hall.ravenhand.s7 eat; 8.24 history.1 learn; 11.64 hall.ravenhand.s7 eat; 13.9 lookout.n.0 rest; 17.6 hall.ravenhand.s7 eat; 20.12 astronomy.3 learn; 23.92 ravenhand.boys.1 sleep"),
  // ---- Hufflepuff ----
  cedric: day("5.7 hall.simpletonpuff.n11 eat; 8.2 transfiguration.0 learn; 11.7 hall.simpletonpuff.n11 eat; 13.75 potions.3 learn; 15.4 pitch.5 fly; 17.65 hall.simpletonpuff.n11 eat; 19.7 simpletonpuff.sofa.0 rest; 22.6 simpletonpuff.boys.0 sleep"),
  hannah: day("5.74 hall.simpletonpuff.s11 eat; 8.24 transfiguration.1 learn; 11.74 hall.simpletonpuff.s11 eat; 13.54 potions.4 learn; 15.5 choir.0 learn; 17.7 hall.simpletonpuff.s11 eat; 19.74 simpletonpuff.sofa.2 rest; 22.7 simpletonpuff.girls.0 sleep"),
  susan: day("5.78 hall.simpletonpuff.s12 eat; 8.28 transfiguration.2 learn; 11.78 hall.simpletonpuff.s12 eat; 13.68 potions.5 learn; 15.54 choir.1 learn; 17.74 hall.simpletonpuff.s12 eat; 19.78 simpletonpuff.b rest; 22.75 simpletonpuff.girls.1 sleep"),
  justin: day("5.82 hall.simpletonpuff.n12 eat; 8.32 transfiguration.3 learn; 11.82 hall.simpletonpuff.n12 eat; 13.5 muggles.0 learn; 17.6 hall.simpletonpuff.n12 eat; 19.82 simpletonpuff.desk.0 read; 22.8 simpletonpuff.boys.1 sleep"),
  ernie: day("5.86 hall.simpletonpuff.s13 eat; 8.36 transfiguration.4 learn; 11.86 hall.simpletonpuff.s13 eat; 13.54 muggles.1 learn; 17.64 hall.simpletonpuff.s13 eat; 19.86 simpletonpuff.desk.1 read; 22.9 simpletonpuff.boys.2 sleep"),
  // ---- Slytherin ----
  draco: day("6.5 hall.snakerins.n7 eat; 8.5 potions.4 learn; 12.2 hall.snakerins.n7 eat; 13.5 charms.8 learn; 16.1 court.a rest; 18.2 hall.snakerins.n7 eat; 20.1 snakerins.sofa.2 rest; 22.3 snakerins.boys.0 sleep"),
  crabbe: day("6.52 hall.snakerins.n8 eat; 8.52 potions.5 learn; 12.22 hall.snakerins.n8 eat; 13.52 charms.9 learn; 16.12 larder.guard patrol; 17.8 hall.snakerins.n8 eat; 20.12 snakerins.a rest; 22.34 snakerins.boys.1 sleep"),
  goyle: day("6.54 hall.snakerins.s7 eat; 8.54 potions.10 learn; 12.24 hall.snakerins.s7 eat; 13.54 charms.10 learn; 16.14 larder.pear patrol; 17.82 hall.snakerins.s7 eat; 20.14 snakerins.sofa.0 rest; 22.38 snakerins.boys.2 sleep"),
  pansy: day("6.4 hall.snakerins.s8 eat; 8.28 history.2 learn; 11.68 hall.snakerins.s8 eat; 13.8 court.b rest; 18.24 hall.snakerins.s8 eat; 20.16 snakerins.window.1 rest; 22.42 snakerins.girls.0 sleep"),
  blaise: day("6.5 hall.snakerins.n9 eat; 8.32 history.3 learn; 11.72 hall.snakerins.n9 eat; 13.6 charms.11 learn; 16.2 court.c rest; 18.3 hall.snakerins.n9 eat; 20.2 snakerins.window.0 rest; 22.5 snakerins.boys.3 sleep"),
  millicent: day("6.74 hall.snakerins.s9 eat; 8.7 library.hall.9 read; 12.18 hall.snakerins.s9 eat; 13.75 muggles.2 learn; 17.68 hall.snakerins.s9 eat; 20.24 snakerins.window.2 rest; 22.54 snakerins.girls.1 sleep"),
  // ---- Always in the Great Hall: they never leave their seats ----
  rosalind: day("6.00 hall.liondor.n14 eat; 9.00 hall.liondor.n14 read; 11.60 hall.liondor.n14 eat; 14.00 hall.liondor.n14 rest; 17.40 hall.liondor.n14 eat; 20.40 hall.liondor.n14 read; 0.50 hall.liondor.n14 rest"),
  barnaby: day("6.07 hall.liondor.s15 eat; 9.07 hall.liondor.s15 read; 11.67 hall.liondor.s15 eat; 14.07 hall.liondor.s15 rest; 17.47 hall.liondor.s15 eat; 20.47 hall.liondor.s15 read; 0.57 hall.liondor.s15 rest"),
  imogen: day("6.14 hall.liondor.n15 eat; 9.14 hall.liondor.n15 read; 11.74 hall.liondor.n15 eat; 14.14 hall.liondor.n15 rest; 17.54 hall.liondor.n15 eat; 20.54 hall.liondor.n15 read; 0.64 hall.liondor.n15 rest"),
  octavia: day("6.21 hall.ravenhand.n12 eat; 9.21 hall.ravenhand.n12 read; 11.81 hall.ravenhand.n12 eat; 14.21 hall.ravenhand.n12 rest; 17.61 hall.ravenhand.n12 eat; 20.61 hall.ravenhand.n12 read; 0.71 hall.ravenhand.n12 rest"),
  lucian: day("6.28 hall.ravenhand.s12 eat; 9.28 hall.ravenhand.s12 read; 11.88 hall.ravenhand.s12 eat; 14.28 hall.ravenhand.s12 rest; 17.68 hall.ravenhand.s12 eat; 20.68 hall.ravenhand.s12 read; 0.78 hall.ravenhand.s12 rest"),
  tamsin: day("6.35 hall.ravenhand.n13 eat; 9.35 hall.ravenhand.n13 read; 11.95 hall.ravenhand.n13 eat; 14.35 hall.ravenhand.n13 rest; 17.75 hall.ravenhand.n13 eat; 20.75 hall.ravenhand.n13 read; 0.85 hall.ravenhand.n13 rest"),
  wilfred: day("6.42 hall.simpletonpuff.n3 eat; 9.42 hall.simpletonpuff.n3 rest; 12.02 hall.simpletonpuff.n3 eat; 14.42 hall.simpletonpuff.n3 read; 17.82 hall.simpletonpuff.n3 eat; 20.82 hall.simpletonpuff.n3 rest; 0.92 hall.simpletonpuff.n3 rest"),
  clementine: day("6.49 hall.simpletonpuff.s3 eat; 9.49 hall.simpletonpuff.s3 rest; 12.09 hall.simpletonpuff.s3 eat; 14.49 hall.simpletonpuff.s3 read; 17.89 hall.simpletonpuff.s3 eat; 20.89 hall.simpletonpuff.s3 rest; 0.99 hall.simpletonpuff.s3 rest"),
  jasper: day("6.56 hall.simpletonpuff.n4 eat; 9.56 hall.simpletonpuff.n4 rest; 12.16 hall.simpletonpuff.n4 eat; 14.56 hall.simpletonpuff.n4 read; 17.96 hall.simpletonpuff.n4 eat; 20.96 hall.simpletonpuff.n4 rest; 1.06 hall.simpletonpuff.n4 rest"),
  evander: day("6.63 hall.snakerins.n17 eat; 9.63 hall.snakerins.n17 rest; 12.23 hall.snakerins.n17 eat; 14.63 hall.snakerins.n17 read; 18.03 hall.snakerins.n17 eat; 21.03 hall.snakerins.n17 rest; 1.13 hall.snakerins.n17 rest"),
  sabine: day("6.70 hall.snakerins.s17 eat; 9.70 hall.snakerins.s17 rest; 12.30 hall.snakerins.s17 eat; 14.70 hall.snakerins.s17 read; 18.10 hall.snakerins.s17 eat; 21.10 hall.snakerins.s17 rest; 1.20 hall.snakerins.s17 rest"),
  magnus: day("6.77 hall.snakerins.n18 eat; 9.77 hall.snakerins.n18 rest; 12.37 hall.snakerins.n18 eat; 14.77 hall.snakerins.n18 read; 18.17 hall.snakerins.n18 eat; 21.17 hall.snakerins.n18 rest; 1.27 hall.snakerins.n18 rest"),
  // ---- Always in their common rooms ----
  phoebe: day("6.00 liondor.desk.1 learn; 11.00 liondor.desk.1 read; 15.00 liondor.desk.1 learn; 19.00 liondor.desk.1 read; 22.40 liondor.desk.1 sleep"),
  corwin: day("6.09 liondor.books.0 read; 11.09 liondor.books.0 rest; 15.09 liondor.books.0 read; 19.09 liondor.books.0 rest; 22.49 liondor.books.0 rest"),
  odette: day("6.18 liondor.books.1 rest; 11.18 liondor.books.1 read; 15.18 liondor.books.1 rest; 19.18 liondor.books.1 read; 22.58 liondor.books.1 rest"),
  isolde: day("6.27 ravenhand.chess.0 rest; 11.27 ravenhand.chess.0 rest; 15.27 ravenhand.chess.0 rest; 19.27 ravenhand.chess.0 rest; 22.67 ravenhand.chess.0 sleep"),
  caspian: day("6.36 ravenhand.chess.1 rest; 11.36 ravenhand.chess.1 rest; 15.36 ravenhand.chess.1 rest; 19.36 ravenhand.chess.1 rest; 22.76 ravenhand.chess.1 sleep"),
  linnea: day("6.45 ravenhand.desk learn; 11.45 ravenhand.desk read; 15.45 ravenhand.desk learn; 19.45 ravenhand.desk read; 22.85 ravenhand.desk learn"),
  rufus: day("6.54 simpletonpuff.desk.2 learn; 11.54 simpletonpuff.desk.2 rest; 15.54 simpletonpuff.desk.2 learn; 19.54 simpletonpuff.desk.2 rest; 22.94 simpletonpuff.desk.2 rest"),
  maribel: day("6.63 simpletonpuff.desk.3 learn; 11.63 simpletonpuff.desk.3 read; 15.63 simpletonpuff.desk.3 learn; 19.63 simpletonpuff.desk.3 read; 23.03 simpletonpuff.desk.3 rest"),
  tobias: day("6.72 simpletonpuff.sofa.1 read; 11.72 simpletonpuff.sofa.1 rest; 15.72 simpletonpuff.sofa.1 read; 19.72 simpletonpuff.sofa.1 rest; 23.12 simpletonpuff.sofa.1 sleep"),
  lysander: day("6.81 snakerins.chess.0 rest; 11.81 snakerins.chess.0 rest; 15.81 snakerins.chess.0 rest; 19.81 snakerins.chess.0 rest; 23.21 snakerins.chess.0 rest"),
  ottoline: day("6.90 snakerins.chess.1 rest; 11.90 snakerins.chess.1 rest; 15.90 snakerins.chess.1 rest; 19.90 snakerins.chess.1 rest; 23.30 snakerins.chess.1 rest"),
  silas: day("6.99 snakerins.lake read; 11.99 snakerins.lake rest; 15.99 snakerins.lake read; 19.99 snakerins.lake rest; 23.39 snakerins.lake sleep"),
};

// ---- The rest of the school ----
// They keep the tables in the Great Hall full. Everybody eats at mealtimes, in
// between they read, do their homework or talk, and late at night some of them
// nod off over it. (Neighbors do about the same thing, a little later.)
for (const [i, { id, seat }] of HALL_STUDENTS.entries()) {
  const late = ((i * 7) % 11) * 0.08;
  const between = (["rest", "read", "learn", "rest", "learn"] as const)[(i >> 1) % 5];
  const after = (["read", "rest", "rest", "learn"] as const)[(i >> 1) % 4];
  const stops: [number, Doing][] = [[5.8, "eat"], [8.6, between], [11.5, "eat"], [13.8, after], [17.4, "eat"], [20.2, i % 3 ? "rest" : between], [23.2, i % 3 === 1 ? "sleep" : after]];
  TIMETABLES[id] = stops.map(([hour, doing]) => ({ hour: Math.round((hour + late) * 100) / 100, spot: seat, doing }));
}

// ---- Guests (romance.ts) ----
// After supper they're where they'd like to be met.
Object.assign(TIMETABLES, {
  charlie: day("6.8 pumpkins work; 12.2 court.bench.0 rest; 18.8 lookout.s.1 rest; 23.6 staff.sofa.1 sleep"),
  kingsley: day("7 plaza.bench1.0 rest; 9.4 cloister.walk patrol; 14 court.west patrol; 18.9 cloister.lake rest; 23.6 staff.sofa.2 sleep"),
  hestia: day("7 pitch.bench.0 rest; 12.8 duel.watch learn; 18.7 library.gallery rest; 23.7 lounge.b sleep"),
  rosmerta: day("6.6 kitchen.table.2 work; 10.6 plaza.bench3.0 rest; 18.8 plaza.bench3.1 rest; 23.5 lounge.a sleep"),
});
