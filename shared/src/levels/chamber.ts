// The Chamber of Secrets: a long hall deep under the school, between two rows
// of stone serpents, and at the end of it the founder's face, as high as the
// roof. What lives in there comes out of his mouth. Not a trial: you find it
// (academyBaths.ts), and fight it with your battle royale class (BossRoom).
//
// What's here for the fight: the pillars, to break the Basilisk's gaze; and
// the mouths of the great pipes in the side walls, which it goes in and out of.

import { FALL_RESPAWN_Y } from "../constants.ts";
import type { Vec3 } from "../protocol.ts";
import { Furnisher } from "./furnish.ts";
import { Mason } from "./mason.ts";
import type { Box, Label, Level, Pipe, PointLightDef, Prop } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const FLOOR = "#56645f";
const STONE = "#6f7f79";
const WALL = "#4f5f5a";
const DARK = "#3c4a46";
const GREEN = "#6fe0a8";

const HALF = 22; // x
const [BACK, FRONT] = [-40, 32]; // z: the face, and where you come in
const TOP = 17;
const CHANNEL = [12.4, 15.6]; // x: black water, a step deep, along both sides
const PILLARS: [number, number][] = [-24, -13, -2, 9, 20].flatMap((z): [number, number][] => [[-8.6, z], [8.6, z]]);

// Its ways in and out: his mouth first.
const PIPES: Pipe[] = [
  { pos: [0, 0, BACK], yaw: S },
  { pos: [-HALF, 0, -18.5], yaw: E },
  { pos: [HALF, 0, -18.5], yaw: W },
  { pos: [-HALF, 0, 14.5], yaw: E },
  { pos: [HALF, 0, 14.5], yaw: W },
];

function chamberOfSecrets(): Level {
  const boxes: Box[] = [];
  const props: Prop[] = [];
  const lights: PointLightDef[] = [];
  const labels: Label[] = [];
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const light = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => lights.push({ pos: [x, y, z], color, intensity, distance });
  const [c0, c1] = CHANNEL;

  // ---- The hall ----
  m.box(-HALF - 1, HALF + 1, -1.4, -0.35, BACK - 1, FRONT + 1, DARK);
  m.box(-c0, c0, -0.35, 0, BACK, FRONT, FLOOR);
  for (const s of [-1, 1]) m.box(s * c1, s * HALF, -0.35, 0, BACK, FRONT, FLOOR);
  m.wallX(BACK - 1, BACK, -HALF - 1, HALF + 1, -0.35, TOP, WALL);
  m.wallX(FRONT, FRONT + 1, -HALF - 1, HALF + 1, -0.35, TOP, WALL);
  m.wallZ(-HALF - 1, -HALF, BACK, FRONT, -0.35, TOP, WALL);
  m.wallZ(HALF, HALF + 1, BACK, FRONT, -0.35, TOP, WALL);
  m.box(-HALF - 1, HALF + 1, TOP, TOP + 1, BACK - 1, FRONT + 1, DARK, { overhead: true });
  for (const s of [-1, 1]) props.push({ kind: "water", name: "underground", pos: [(s * (c0 + c1)) / 2, -0.1, (BACK + FRONT) / 2], size: [c1 - c0, FRONT - BACK], color: "#0f3b2c" });

  // ---- The serpents that hold up the roof ----
  const K = 2.7;
  for (const [x, z] of PILLARS) {
    kit.in("snakePier", x, 0, z, x * 2 + z, { scale: K });
    kit.solid([x, TOP / 2, z], [2.5, TOP, 2.5]);
    kit.in("pierCap", x, 3.9 * K, z, 0, { stretch: [K, TOP - 3.9 * K, K] });
  }

  // ---- The founder ----
  kit.in("founderFace", 0, 0, BACK, S);
  for (const s of [-1, 1]) {
    kit.solid([s * 3.3, 4, BACK + 1.4], [2, 8, 2.8]);
    light(s * 5.6, 3.4, BACK + 5.5, GREEN, 26, 15);
  }
  light(0, 9, BACK + 7, "#8fe8b8", 46, 22);
  light(0, 1.6, BACK + 1.2, "#3dff94", 7, 6);

  // ---- The pipes ----
  for (const { pos: [x, y, z], yaw } of PIPES.slice(1)) {
    kit.in("pipeMouth", x, y, z, yaw);
    light(x - Math.sign(x) * 2.6, 2.4, z, GREEN, 9, 9);
  }

  // ---- Everything else ----
  for (const s of [-1, 1]) {
    for (const z of [-30, -7.5, 3.5, 25]) props.push({ kind: "sconce", pos: [s * (HALF - 0.12), 3.6, z], yaw: -s * E, light: false, color: "#58ff9a" });
    for (const z of [-29, -2, 26]) light(s * 18.4, 4, z, GREEN, 30, 17);
  }
  for (const z of [-25, -10, 5, 20]) light(0, 8, z, "#9adcbc", 70, 26);
  for (const x of [-6, 6]) props.push({ kind: "sconce", pos: [x, 3.6, FRONT - 0.12], yaw: N, light: false, color: "#58ff9a" });
  light(0, 4, FRONT - 4, GREEN, 24, 16);
  for (const [x, z, k] of [[-4.6, -30.5, 1.7], [5.2, -32, 1.9], [-19.4, -14.6, 1.5], [19.6, 10.4, 1.6], [-18.6, 20, 1.3], [3.4, 12, 1.1], [18.8, -23.4, 1.4], [-5.4, 24.6, 1.2]]) kit.in("bones", x, 0, z, x * 3, { scale: k });
  kit.in("shedSkin", 17.9, 0, -4, E, { scale: 0.9 });
  for (const [x, z] of [[-20.8, 30.6], [20.9, 30.4], [-20.8, -38.6], [20.6, -38.4], [-20.9, 4]]) kit.in("toadstool", x, 0, z, x, { scale: 1.6, color: GREEN });
  for (const [x, z, w, d] of [[-2.4, -6.5, 5, 3.4], [3.2, 16.4, 3.6, 4.6], [1.6, -20, 4.4, 3]]) props.push({ kind: "water", name: "underground", pos: [x, 0.02, z], size: [w, d], color: "#17443a" });
  // Fawkes, by the way in. (You'll be glad of him.)
  props.push({ kind: "phoenix", pos: [10.4, 0, 28.6], yaw: -2.6 });
  kit.solid([10.4, 0.8, 28.6], [0.6, 1.6, 0.6]);
  light(9.8, 2.6, 27.8, "#ffb35a", 16, 9);

  const at = (x: number, z: number): Vec3 => [x, 0.9, z];
  return {
    id: "chamber",
    name: "The Chamber of Secrets",
    spawn: [0, 1, 28],
    spawnSpread: 0.5,
    spawnPoints: [[0, 1, 28], [-3, 1, 28], [3, 1, 28], [-6, 1, 29], [6, 1, 29], [-1.5, 1, 25], [1.5, 1, 25]],
    killY: FALL_RESPAWN_Y,
    sky: "#0c1a18",
    skyStyle: "night",
    boxes,
    props,
    lights,
    labels,
    pickupSpots: [at(0, 4), at(-18.6, -8), at(18.6, -10), at(-18.6, 24), at(18.6, 24), at(0, -27), at(-18.6, -30), at(18.6, -30)],
    arena: { size: "medium", stormRadius: 60, stormScale: 60 / 46 },
    bossFight: { boss: "basilisk", home: [0, 1.7, BACK - 21.5], pipes: PIPES, exit: [0, 0, -29] },
  };
}

export const chamber = chamberOfSecrets();
