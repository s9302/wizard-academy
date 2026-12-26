// The castle's floor plan: where each part of the academy stands. The files
// that build the parts (academy*.ts) and the scripts that walk through them
// all take their numbers from here.
//
// North is -z, up is +y, everything in meters. The storeys are STOREY apart.
//
//                              Library      Ravenclaw Tower
//        Great     Owlery       hall          |bridge|
//        Hall   <  antechamber  main building  East Range      | Schoolroom (north of it: the teachers' own house)
//                  Gryffindor     (Hall of      Grand Staircase | Wing
//                               Trials)
//    west ward  |          plaza court         |   east ward

export const STOREY = 7.6;
export const L1 = STOREY; // the old upper floor: Common Room, Library, Study Hall
export const L2 = STOREY * 2;
export const L3 = STOREY * 3; // the roof walk and the bridge to Ravenclaw Tower
export const CELLAR = -6.6; // the floor of everything under the castle
export const DEEP = -15; // ...but for the dungeons, whose floor is here
// The Potions Classroom in the dungeons: x from, x to, z from, z to. Its door is
// at the foot of the long stair (x).
export const POTIONS: [number, number, number, number] = [-46.3, -29.5, -103.5, -88.2];
export const POTIONS_DOOR: [number, number] = [-44.7, -42.3];

// All the ground there is: past its edges are the cliffs.
export const GROUNDS = { x0: -104, x1: 70, z0: -112, z1: 38 };
// The walled court with the plaza and the portals, south of the castle.
export const COURT = 38; // x = +-COURT, and z = COURT
export const COURT_GATE = -16; // z of the archways in its side walls

// The main building (academy.ts): the oldest part, in the middle.
export const MAIN = { half: 30, front: -28, mid: -50, back: -76 };

// The library's great hall, on its back (academyLibrary.ts). Outside
// measurements; gallery: the floor of the one round its walls, top: where the
// roof starts. Its stairs are in a square turret on its east side.
export const LIBRARY = { x0: -29.5, x1: -7.3, z0: -88, wall: 0.7, gallery: 12.4, top: 17, ridge: 28.6 };
export const LIBRARY_STAIR = { x: -4.4, z: -84, half: 3.4, wall: 0.5, wide: 1.4, top: 19 };

// The room between the Hall of Trials and the Great Hall, filling the gap
// between two house towers.
export const ANTE = { x0: -42, x1: -30, z0: -66, z1: -37, door: -43.5 };
// Upstairs, a bridge runs across it.
export const ANTE_BRIDGE = { z0: -54.5, z1: -51.1 };

// The Great Hall. x0..x1 and z +- half are its inside.
export const HALL = { x0: -91.2, x1: -42.6, z: -51.5, half: 11.4, wall: 0.8, eaves: 15.2, ridge: 33, bays: 6, dais: -81.5, daisHigh: 0.75, gallery: -47.2 };

// The Grand Staircase: a square tower with a hollow middle. half: outside.
export const STAIRS = { x: 42, z: -39, half: 12, wall: 1, ring: 3.3, top: 43 };
// The wing behind it.
export const RANGE = { x0: 30, x1: 54, z0: -66, z1: -51 };
// The bridge from its roof to Ravenclaw Tower.
export const BRIDGE = { x: 48.2, half: 2, z0: -94.8, z1: -66 };

// The Schoolroom Wing, against the east side of both: on every floor a corridor
// along its west side (up to x = hall) and three rooms behind that, [z from, z
// to], south to north. doors: the z of each one's door. ways: where you come in
// from the Grand Staircase and from the East Range (z).
export const SCHOOL = {
  x0: 54, x1: 69, z0: -66, z1: -27, hall: 57.2,
  rooms: [[-40, -27.8], [-52.6, -40.4], [-65.2, -53]] as [number, number][],
  doors: [-33.9, -46.5, -59.1],
  ways: { stairs: -39, range: -52.8 },
};
// Its own stairs, in a square tower at its north end. half: outside.
export const SCHOOL_STAIR = { x: 57.6, z: -69.4, half: 3.4, wall: 0.5, wide: 1.4, top: L3 + 4.6 };
// The Professors' Quarters, north of that stair (academyQuarters.ts): outside,
// but for hall (the corridor's x). floors: each floor's height; the first is
// where the stair's first corner is. high: up to the ceilings. landing: where the
// landings end and the rooms begin (z). stair: its own flights, along the south
// wall, x from and to, and from where on the floor above is open over them.
export const QUARTERS = {
  x0: 51.4, x1: 66.2, z0: -93.8, z1: -72.8, wall: 0.6, hall: [57.5, 60.1] as [number, number], landing: -78,
  floors: [1.94, 6.74, 11.54], high: 4.4, eaves: 16.34, ridge: 24.6,
  stair: { x0: 57, x1: 62.8, wide: 1.4, open: [58.6, 62.8] as [number, number] },
};
// The Divination tower on its roof, over the south room, and a little out over
// the edge of it. half: outside. Three floors: the classroom, the Prophecy Room
// (over: its floor), and on the very top (top) the Observatory, under a dome of
// brass ribs. stair: the flights, one above the other along the west wall: x of
// their middle, how wide, from which z to which, and where the floor above is
// open for them (z from, z to).
export const SEER = {
  x: 62.6, z: -33.4, half: 7, wall: 0.6, door: 60.4, over: L3 + 5.8, top: L3 + 11.6,
  stair: { x: 56.95, wide: 1.5, z0: -38.2, z1: -29, open: [-34.4, -29] as [number, number] },
};

// The Bath Wing, against the Grand Staircase's south side: a washroom, and the
// Prefects' bathroom over it. (Outside; its north wall is the staircase's.)
// door: the x of the doors from the staircase.
export const BATHS = { x0: 41, x1: 53, z0: -27, z1: -18.4, wall: 0.6, door: 46.8 };
// Moaning Myrtle's bathroom, on the second floor of the Schoolroom Wing: the
// middle of the ring of sinks. There's a pipe under it...
export const SINKS = { x: 62.9, z: -58.1 };
// ...that comes out down here: tunnels as deep as the dungeons, x from, x to,
// z from, z to (and the z of the pipe). At their west end is the way into the
// Chamber of Secrets.
export const PIPES = { x0: -73.6, x1: -50, z0: -110, z1: -92, floor: -15, top: -8.9, mid: -101, pipe: -107 };

// Ravenclaw Tower, the tallest. r: outside; the turret with its stairs stands
// against its east side.
export const RAVEN = { x: 36, z: -98, r: 9, wall: 1, floor: 44, gallery: 48.6, top: 53.6, turret: { x: 48.2, r: 3.7, wall: 0.55 } };

// The Cloister, on the lawn outside the court's east gate (academyCloister.ts):
// four walks round a garden, with rooms on its west and south sides and more
// over those. x0..z1: the inside, wall: its outer walls. west and south: where
// the walks end and the rooms' walls begin (x, z). garth: the garden. high: the
// walks' ceilings, up: the upper floor's, eaves: where the roofs start.
export const CLOISTER = {
  x0: 41.6, x1: 68, z0: -1, z1: 35, wall: 0.6, west: 49.4, south: 23, north: 6,
  garth: [53.2, 64.8, 2.2, 19.8] as [number, number, number, number],
  high: 5, up: L1 + 5.5, eaves: L1 + 6,
};
// Its stair, in a square tower on its north side, and the covered bridge that
// comes to it from the Schoolroom Wing's first floor (x of its middle).
export const CLOISTER_STAIR = { x: 57.8, z: -4.9, half: 3.4, wall: 0.5, wide: 1.4, top: L1 + 5.6 };
export const COVERED = { x: 55.6, wide: 3, z0: SCHOOL.z1, z1: CLOISTER_STAIR.z - CLOISTER_STAIR.half };
// The Headmaster's tower at its north-west corner (academyHead.ts): a stair
// behind a gargoyle, and on top of it a round office, whose middle is `off`
// north of the stair's. r: outside.
export const HEAD = { x: 45, z: 0.6, r: 4.8, wall: 0.7, floor: 22, off: 3.2, office: 8, high: 8.4 };
// The trapdoor in the forbidden room on the Cloister's upper floor, and the
// rooms it leads to, deep under the lawn (academyUnder.ts): x from, x to, z
// from, z to.
export const TRAP = { x: 64.8, z: 31.6 };
export const UNDER_FLOOR = -20;
export const PARTING = { x0: 46, x1: 56.4, z0: 25, z1: 35, floor: UNDER_FLOOR + 4.9 }; // where you land: the easy way or the hard one
export const TRIALS_UNDER = {
  snare: [57, 67, 25, 35], keys: [57, 67, 7.4, 24.4], chess: [40.8, 56.4, 3.6, 20.4], flasks: [44, 53.4, -7, 3], mirror: [54.2, 68, -13, 2.4],
} as Record<"snare" | "keys" | "chess" | "flasks" | "mirror", [number, number, number, number]>;
