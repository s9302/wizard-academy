// What's in the dungeons: the long stair, the cells, the hall with the stone
// serpent, Snakerins' common room and dormitory under the lake, and the Hollow.
// (Walls, floors and doors: academySnake.ts.)

import { HOUSES } from "../houses.ts";
import type { Vec3 } from "../protocol.ts";
import { CELL_BACK, CELLS, COMMON, DEEP, DEEP_STAIR, DOOR_Z, DORM, DORM_DOOR, HOLLOW, HOLLOW_WAY, NORTH_WINDOWS, PASSAGE, PORT, PORTHOLES, TOPS, VIGIL_HALL, VIGIL_RING, WEST_WINDOWS, WINDOW } from "./academySnake.ts";
import { CELLAR } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import type { Box, Label, PointLightDef, Prop, Station } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2]; // which way a thing faces
const RIB = "#7f8f88";
const GREEN = "#1f7a3f";
const DARK = "#17492f";
const PALE = "#4f9a72";
const FLAME = "#58ff9a"; // what burns down here
const GLOW = "#6fe0a8";
const WARM = "#ffb36a";

export function snakeRooms(boxes: Box[], props: Prop[]): { stations: Station[]; labels: Label[]; lights: PointLightDef[] } {
  const kit = new Furnisher(boxes, props);
  const stations: Station[] = [];
  const labels: Label[] = [];
  const lights: PointLightDef[] = [];
  const F = DEEP;
  const look = { color: GREEN };
  const light = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => lights.push({ pos: [x, y, z], color, intensity, distance });
  const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string) => boxes.push({ pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [x1 - x0, y1 - y0, z1 - z0], color });
  const torch = (x: number, y: number, z: number, yaw: number) => props.push({ kind: "sconce", pos: [x, y, z], yaw, light: false, color: FLAME });
  const candle = (x: number, y: number, z: number, scale = 1) => props.push({ kind: "candle", pos: [x, y, z], scale });
  // A green lamp on a chain. y: the ceiling; chain: how far down it hangs.
  const lamp = (x: number, y: number, z: number, chain: number, bright = 13) => {
    kit.in("snakeLantern", x, y - chain, z, x + z, { color: GLOW });
    kit.in("lanternChain", x, y, z, 0, { stretch: [1, chain - 0.72, 1] });
    light(x, y - chain - 0.9, z, "#8fd8b4", bright * 0.62, 10);
  };
  // A cobra in stone, reared up on a plinth.
  const cobra = (x: number, z: number, yaw: number, k = 1) => {
    kit.in("cobra", x, F, z, yaw, { scale: k });
    kit.solid([x, F + 0.9 * k, z], [0.8 * k, 1.8 * k, 0.8 * k], yaw);
  };

  // ---- The end of the larder corridor, and the long stair ----
  {
    const [x0, x1, z0, z1] = DEEP_STAIR;
    const mid = (x0 + x1) / 2;
    kit.put("serpentArch", mid, CELLAR, -67.6, S, { stretch: [2.6 / 2.4, 3 / 3.2, 1] });
    labels.push({ pos: [mid, CELLAR + 3.45, -66.4], title: "The Dungeons", subtitle: "Down, and then down", color: GREEN, near: 8, width: 1.7 });
    const floorAt = (z: number) => CELLAR - ((CELLAR - F) * (z1 - z)) / (z1 - z0 - 0.4);
    for (let i = 0; i < 4; i++) {
      const z = z1 - 1.9 - i * 3.6;
      torch(i % 2 ? x0 + 0.1 : x1 - 0.1, floorAt(z) + 2.25, z, i % 2 ? E : W);
    }
    // Somebody hung their ancestors where you can't get away from them.
    for (const [i, z] of [-71.7, -75.3, -78.9].entries()) props.push({ kind: "portrait", pos: [i % 2 ? x1 - 0.06 : x0 + 0.06, floorAt(z) + 2.05, z], yaw: i % 2 ? W : E, size: [0.85, 1.1], inside: true });
  }

  // ---- The passage and its cells ----
  {
    const [x0, x1, z0, z1] = PASSAGE;
    for (const x of [-46.5, -52.8, -58.4, -64.4]) {
      for (const [a, b] of [[z0, z0 + 0.3], [z1 - 0.3, z1]]) block(x - 0.26, x + 0.26, F, F + 1.9, a, b, RIB);
      kit.put("bayArch", x, F + 1.9, (z0 + z1) / 2, E, { stretch: [(z1 - z0) / 5.6, 0.95, 0.55], inside: true, color: GREEN });
    }
    for (const x of [-49.7, -61.4]) torch(x, F + 2.3, z0 + 0.1, S);
    torch(x1 - 0.1, F + 2.3, (z0 + z1) / 2 - 0.4, W);
    props.push({ kind: "painting", pos: [-55.6, F + 1.95, z0 + 0.06], yaw: S, size: [2.4, 1.7], name: "seascape|The lake, from below", inside: true });
    props.push({ kind: "armor", pos: [-43, F, z0 + 0.75], yaw: -0.5, color: GREEN });
    kit.solid([-43, F + 1, z0 + 0.75], [0.7, 2, 0.7]);
    for (const [i, [a, b]] of CELLS.entries()) {
      const mid = (a + b) / 2;
      const open = i === 1;
      kit.in(open ? "cellBarsOpen" : "cellBars", mid, F, z1 + 0.2, N);
      // (The way into the middle one is on the right, as you look at it.)
      if (open) kit.solid([mid + 0.62, F + 1.5, z1 + 0.2], [2.36, 3, 0.12]);
      else kit.solid([mid, F + 1.5, z1 + 0.2], [b - a, 3, 0.12]);
      kit.in("shackles", mid + (i - 1) * 0.5, F + 2, CELL_BACK - 0.01, N);
      if (i !== 2) {
        kit.in("cot", b - 0.62, F, CELL_BACK - 1.3, N, { stretch: [0.9, 0.8, 0.95], color: "#5d6b66" });
        kit.solid([b - 0.62, F + 0.25, CELL_BACK - 1.3], [0.9, 0.5, 1.9]);
      }
    }
    // The first is somebody's pantry now; the last one's a store of old brews.
    const [jx] = CELLS[2];
    kit.in("junk2", jx + 1, F, CELL_BACK - 1, N);
    kit.solid([jx + 1, F + 0.6, CELL_BACK - 1], [1.5, 1.2, 1.3]);
    props.push({ kind: "cauldron", pos: [jx + 2.7, F, CELL_BACK - 1.1], color: "#7dff5a" });
    kit.solid([jx + 2.7, F + 0.4, CELL_BACK - 1.1], [0.9, 0.8, 0.9]);
    light(CELLS[1][0] + 1.8, F + 2.2, -81, "#9ad0ff", 7, 6);
    light(CELLS[0][0] + 1.8, F + 2.4, -81.2, GLOW, 4, 5);
    // The Damp Baron keeps the middle one. It's not locked. It never was.
    props.push({ kind: "npc", talk: "baron", pos: [-56.4, F, -80.9], yaw: N, scale: 0.4 });
    void x0;
  }

  // ---- The wall that waits ----
  {
    const [x0, x1, z0, z1] = VIGIL_HALL;
    const top = TOPS.vigil;
    kit.put("serpentGate", x0, F, DOOR_Z, E);
    kit.in("snakeRing", VIGIL_RING, F + 0.004, DOOR_Z, 0);
    for (const z of [DOOR_Z - 3.5, DOOR_Z + 3.4]) cobra(x0 + 1, z, E, 1.15);
    for (const [x, z] of [[x0 + 0.55, z0 + 0.55], [x1 - 0.55, z0 + 0.55], [x1 - 0.55, z1 - 0.55], [x0 + 0.55, z1 - 0.55]]) {
      kit.in("snakePier", x, F, z, x > -70 ? N : 0);
      kit.solid([x, F + 1.95, z], [0.9, 3.9, 0.9]);
      kit.in("pierCap", x, F + 3.9, z, 0, { stretch: [1, (top - F - 3.9) / 1, 1] });
    }
    for (const [z, yaw] of [[z0 + 0.1, S], [z1 - 0.1, N]]) {
      torch(-70.3, F + 2.4, z, yaw);
      props.push({ kind: "banner", pos: [-72.6, top - 0.5, z], yaw, size: [1.5, 4], color: GREEN, name: "snake" });
    }
    lamp(-71.2, top, DOOR_Z, 1.7, 9);
    light(-73.4, F + 3.4, DOOR_Z, "#b8ffd8", 11, 8); // (so you see who's looking at you)
    labels.push({ pos: [x0 + 0.9, F + 0.95, DOOR_Z], title: "Patience", subtitle: "is a sharper fang", color: GREEN, near: 7, width: 1.5 });
    props.push({ kind: "npc", talk: "sibyl", pos: [-68.4, F, -81.7], yaw: -2.2 });
  }

  // ---- The common room ----
  {
    const [x0, x1, z0, z1] = COMMON;
    const top = TOPS.common;
    const xs = [-90, -83.6];
    const zs = [-91.4, -84.8];
    const gate = [DOOR_Z - 1.2, DOOR_Z + 1.2];
    void gate;
    // Four pillars with snakes round them, and pointed arches from each to
    // the next and to the walls.
    const up = F + 3.9;
    for (const x of xs) for (const z of zs) {
      kit.in("snakePier", x, F, z, x * 2 + z);
      kit.solid([x, F + 1.95, z], [0.95, 3.9, 0.95]);
    }
    for (const x of xs) for (const [a, b] of [[z0, zs[0]], [zs[0], zs[1]], [zs[1], z1]]) kit.put("bayArch", x, up, (a + b) / 2, E, { stretch: [(b - a) / 5.6, 1, 0.8], inside: true, color: GREEN });
    for (const z of zs) for (const [a, b] of [[x0, xs[0]], [xs[0], xs[1]], [xs[1], x1]]) kit.put("bayArch", (a + b) / 2, up, z, S, { stretch: [(b - a) / 5.6, 1, 0.8], inside: true, color: GREEN });
    // The windows. What's outside is client/src/levels/Lake.ts.
    for (const z of WEST_WINDOWS) kit.put("deepWindow", x0 - 0.25, WINDOW.sill, z, E, look);
    for (const x of NORTH_WINDOWS) kit.put("deepWindow", x, WINDOW.sill, z0 - 0.25, S, look);
    for (const z of WEST_WINDOWS) light(x0 + 1.3, F + 2.8, z, "#4fc79a", 13, 11);
    for (const x of NORTH_WINDOWS) light(x, F + 2.8, z0 + 1.3, "#4fc79a", 13, 11);
    // Silk between them.
    for (const z of [-91.45, -84.95]) kit.in("silk", x0 + 0.03, F + 5.2, z, E, { color: DARK, stretch: [1.15, 1.2, 1] });
    for (const x of [-90, -83.6]) kit.in("silk", x, F + 5.2, z0 + 0.03, S, { color: DARK, stretch: [1.15, 1.2, 1] });
    for (const [x, z] of [[-86.8, -88.1], [-93.2, -81.6], [-80.4, -81.6], [-80.4, -94.7], [-93.2, -94.7]]) lamp(x, top, z, x === -86.8 ? 2 : 1.75, x === -86.8 ? 16 : 11);

    // By the fire (it burns green, and it's warm all the same).
    const fx = -86.8;
    kit.fireplace(fx, F, z1, N, 0.92, FLAME);
    for (const s of [-1, 1]) cobra(fx + s * 2.75, z1 - 0.65, N, 0.95);
    props.push({ kind: "painting", pos: [fx, F + 3.35, z1 - 0.9], yaw: N, size: [1.5, 1.75], name: `crest|${HOUSES.snakerins.name}`, color: GREEN });
    kit.rug(fx, F, -81.9, 6.2, 4.2, DARK);
    kit.armchair(fx, F, -83.1, S, DARK, 3.2);
    for (const s of [-1, 1]) kit.armchair(fx + s * 2.75, F, -81.3, s * -1.95, GREEN);
    kit.table(fx, F, -81.7, 1.5, 0.75, 0.45);
    kit.in("openBook", fx - 0.35, F + 0.45, -81.7, 0.5, look);
    candle(fx + 0.4, F + 0.45, -81.75, 1.1);
    light(fx + 0.4, F + 1.5, -81.9, WARM, 8, 7);

    // The middle: a great snake that bites its own tail, and a game nobody
    // has moved in for a week. They're both waiting.
    kit.in("snakeCarpet", fx, F + 0.006, -88.1, 0, look);
    kit.in("chessTable", fx, F, -88.1, 0.3);
    kit.solid([fx, F + 0.42, -88.1], [1.4, 0.84, 1.4], 0.3);
    kit.chair(fx - 1.35, F, -88.5, 1.3, GREEN);
    kit.chair(fx + 1.35, F, -87.7, 1.3 + Math.PI, GREEN);

    // Along the west windows: sofas that look out into the lake.
    for (const z of [-94.6, -88.2, -81.9]) kit.armchair(x0 + 2.9, F, z, W, z === -88.2 ? GREEN : DARK, 2.9);
    for (const z of [-91.4, -85]) {
      kit.table(x0 + 1.1, F, z, 0.8, 0.8, 0.6);
      candle(x0 + 1.1, F + 0.6, z, 1.2);
      light(x0 + 1.4, F + 1.5, z, WARM, 7, 6);
    }
    // Under the north windows: desks, and somebody's pet.
    for (const x of [-90, -83.6]) {
      kit.in("desk", x, F, z0 + 1, S + Math.PI, { stretch: [0.6, 0.95, 0.6], color: GREEN });
      kit.solid([x, F + 0.45, z0 + 1], [2.3, 0.9, 1]);
      kit.in("deskSet", x, F + 0.95, z0 + 1, N, { scale: 0.85, color: "#c9ccd8" });
      kit.chair(x, F, z0 + 2.15, N, GREEN);
    }
    kit.in("vivarium", -86.8, F, z0 + 0.75, S);
    kit.solid([-86.8, F + 0.85, z0 + 0.75], [1.9, 1.7, 0.85]);
    light(-86.8, F + 2, z0 + 1.6, "#ffd08a", 9, 7);
    labels.push({ pos: [-86.8, F + 2.15, z0 + 0.9], title: "Mr. Nibbles", subtitle: "Do not tap the glass", color: PALE, near: 3.2, width: 1.1 });

    // The east wall: the way in, books, the founder, and a stone snake in a
    // row of stone snakes.
    kit.put("serpentArch", x1, F, DOOR_Z, W);
    kit.books(x1 - 0.3, -88.4, 2, W, F, 3.6, 0.55, { inside: true });
    {
      const [x, z] = [x1 - 1.05, -81];
      kit.in("snakeFounder", x, F, z, W);
      kit.solid([x, F + 0.5, z], [1.7, 1, 1.7]);
      kit.solid([x, F + 2.2, z], [0.9, 2.6, 0.9]);
      kit.in("candelabra", x + 0.3, F, z + 1.5, W);
      candle(x + 0.3, F + 1.62, z + 1.5, 0.9);
      light(x - 1.4, F + 3, z, WARM, 7, 6);
    }
    const hz = (HOLLOW_WAY[2] + HOLLOW_WAY[3]) / 2;
    kit.in("snakeFrieze", x1, F, hz, W);
    torch(x1 - 0.1, F + 2.4, -92.4, W);
    torch(x1 - 0.1, F + 2.4, -97.1, W);
    // The house roll: E to join.
    kit.in("lectern", -81.7, F, -88.1, W, look);
    kit.solid([-81.7, F + 0.6, -88.1], [0.8, 1.2, 0.8]);
    stations.push({ id: "house:snakerins", kind: "house", pos: [-80.6, F, -88.1], label: "Snakerins house roll", house: "snakerins" });
    // The south wall either side of the fire.
    props.push({ kind: "painting", pos: [-92.2, F + 2.1, z1 - 0.06], yaw: N, size: [2.1, 1.35], name: `notices|${HOUSES.snakerins.name}`, color: GREEN, inside: true });
    props.push({ kind: "globe", pos: [-95.4, F, z1 - 1] });
    kit.solid([-95.4, F + 0.8, z1 - 1], [0.9, 1.6, 0.9]);
    kit.put("doorway3", (DORM_DOOR[0] + DORM_DOOR[1]) / 2, F, z1 - 0.02, N, { stretch: [2 / 3, 2.8 / 3.4, 0.7], color: GREEN, inside: true });
    props.push({ kind: "banner", pos: [-82.6, F + 5.4, z1 - 0.1], yaw: N, size: [1.2, 3.4], color: GREEN, name: "snake" });
    for (const [x, z] of [[x0 + 0.8, z0 + 0.8], [x1 - 0.8, z0 + 0.8]]) {
      kit.in("candelabra", x, F, z, 0);
      candle(x, F + 1.62, z, 0.9);
      kit.solid([x, F + 0.8, z], [0.5, 1.6, 0.5]);
    }
    labels.push({ pos: [-86.8, F + 4.6, -88.1 + 3.3], title: "Snakerins", subtitle: HOUSES.snakerins.motto, color: GREEN, near: 13, width: 2.6 });
    props.push({ kind: "student", pos: [-88.8, F, -86.2], yaw: 1, scale: 1 }, { kind: "student", pos: [-91.9, F, -90], yaw: 2, scale: 0.9 }, { kind: "student", pos: [-82.4, F, -94.2], yaw: 4, scale: 1 });
  }

  // ---- The dormitory: beds along both walls, portholes to fall asleep by ----
  {
    const [x0, x1, z0, z1] = DORM;
    const top = TOPS.dorm;
    const paint = "#5f8a72";
    kit.wall(x1, z1, x0, z1, F, top, paint, 1.15);
    kit.wall(x0, z0, x1, z0, F, top, paint, 1.15, [[DORM_DOOR[0] - x0 - 0.1, DORM_DOOR[1] - x0 + 0.1, 2.9]]);
    kit.wall(x1, z0, x1, z1, F, top, paint, 1.15);
    kit.planks(x0, x1, z0, z1, F, "#5a3e28");
    for (const x of [-92, -87.4, -82.8]) block(x - 0.13, x + 0.13, top - 0.3, top, z0, z1, "#4e3322");
    for (const z of PORTHOLES) {
      kit.put("porthole", x0 - 0.2, PORT.y, z, E);
      light(x0 + 1, F + 2.2, z, "#4fc79a", 8, 8);
    }
    for (const [i, x] of [-94.3, -91, -87.7, -84.4, -81.1].entries()) {
      kit.bed(x, F, z1 - 1.15, Math.PI / 2, i % 2 ? GREEN : DARK);
      kit.in("trunk", x, F, z1 - 2.65, N, { scale: 0.95, color: GREEN });
      kit.solid([x, F + 0.24, z1 - 2.65], [1, 0.48, 0.6]);
    }
    for (const [i, x] of [-94.3, -91, -87.7, -84.4].entries()) {
      kit.bed(x, F, z0 + 1.15, -Math.PI / 2, i % 2 ? DARK : GREEN);
      kit.in("trunk", x, F, z0 + 2.65, S, { scale: 0.95, color: GREEN });
      kit.solid([x, F + 0.24, z0 + 2.65], [1, 0.48, 0.6]);
    }
    kit.rug(-88, F, -72.5, 9, 2.6, DARK);
    kit.in("wardrobe", x1 - 0.36, F, -72.5, W, look);
    kit.solid([x1 - 0.41, F + 1.3, -72.5], [0.82, 2.6, 1.86]);
    for (const z of [-74.6, -70.4]) torch(x1 - 0.1, F + 2.2, z, W);
    for (const x of [-92.6, -85]) lamp(x, top, -72.5, 1.1, 20);
    for (const x of [-89.35, -82.75]) light(x, F + 1.9, z1 - 1.6, WARM, 7, 7);
    labels.push({ pos: [-80.6, F + 3.25, z0 + 1.6], title: "Snakerins Dormitory", subtitle: "Lights out when the lake goes dark", color: GREEN, near: 9, width: 2 });
  }

  // ---- The Hollow ----
  {
    const [x0, x1, z0, z1] = HOLLOW;
    const top = TOPS.hollow;
    const mid = (z0 + z1) / 2;
    for (const z of [(z0 - 103.6) / 2, (z1 - 98.4) / 2]) props.push({ kind: "water", name: "underground", pos: [(x0 + 3.6 + x1 - 8) / 2, F - 0.07, z], size: [x1 - x0 - 11.6, z < mid ? -103.6 - z0 : z1 + 98.4], color: "#0f3b2c" });
    for (const x of [-68.6, -64.4, -60.2]) {
      for (const z of [-104.4, -97.6]) {
        kit.in("snakePier", x, F - 0.3, z, x + z);
        kit.solid([x, F + 1.8, z], [0.95, 4.2, 0.95]);
        kit.in("pierCap", x, F + 3.6, z, 0, { stretch: [1, top - F - 3.6, 1] });
      }
      kit.put("bayArch", x, F + 3.9, mid, E, { stretch: [6.8 / 5.6, 1, 0.8], inside: true, color: GREEN });
    }
    for (const x of [-66.5, -58.6]) for (const [z, yaw] of [[z0 + 0.1, S], [z1 - 0.1, N]]) torch(x, F + 2.5, z, yaw);
    // The first of them all, in stone; what she left; and what she's guarding.
    kit.in("stoneFace", x1, F, mid, W);
    for (const s of [-1, 1]) kit.solid([x1 - 1.9, F + 2, mid + s * 1.85], [3.8, 4, 1.1]);
    kit.solid([x1 - 1.7, F + 3.9, mid], [3.4, 1.6, 4.4]);
    kit.solid([x1 - 0.4, F + 1.5, mid], [0.8, 3, 3]);
    kit.in("shedSkin", -61, F, mid - 0.2, 0);
    kit.in("serpentEgg", x1 - 1.7, F + 0.12, mid, 0);
    kit.solid([x1 - 1.7, F + 0.5, mid], [0.9, 1, 0.9]);
    light(x1 - 2.6, F + 1.3, mid, "#7dffb0", 16, 11);
    light(x1 - 5, F + 3.6, mid, GLOW, 12, 12);
    for (const x of [-70, -63.4]) light(x, F + 3.4, mid, GLOW, 9, 11);
    for (const [x, z, s] of [[-71.9, -108.6, 0.7], [-56.6, -108.4, 0.9], [-51.6, -93.6, 0.8]]) props.push({ kind: "crystal", pos: [x, F, z], scale: s, color: "#5fe0a0" });
    for (const [x, z] of [[-72.6, -106.2], [-52.4, -107.6], [-56.8, -93.3]]) kit.in("toadstool", x, F, z, x, { scale: 1.3, color: "#6fe0a8" });
    labels.push({ pos: [x1 - 5.4, F + 4.9, mid], title: "The Hollow", subtitle: "She left. She may only be late.", color: "#5fe0a0", near: 14, width: 2.8 });
  }

  return { stations, labels, lights };
}
