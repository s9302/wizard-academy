// The academy's looks: gothic windows, buttresses, turrets, the great steep
// roofs, the porch over the doors. All of these are models made in Blender
// (models/architecture.py) that the client draws; what's solid about them is
// invisible boxes here. The plain walls between them are academy.ts's blocks.
//
// academy.ts calls castle() for the building and wallTops() for the garden
// wall; academyHouses.ts calls houseTower() for each corner tower.

import type { Vec3 } from "../protocol.ts";
import type { Box, Prop } from "./types.ts";

// The great roof over the middle (the numbers in architecture.py: NAVE...).
const NAVE = 11.6; // half its width at its feet
const NAVE_FOOT = 14.5;
const NAVE_TOP = 30.6;
const NAVE_SLOPE = (NAVE_TOP - NAVE_FOOT) / NAVE;
const PITCH = 0.95; // the side roofs' rise per meter
const EAVE = 14.9;
const WING_OUT = 29.4;

// A straight wall seen from outside: point t meters along it (left to right
// as you look at it), y up, out meters in front of it.
type Wall = { at: (t: number, y: number, out?: number) => Vec3; yaw: number };
const south = (z: number): Wall => ({ at: (t, y, out = 0) => [t, y, z + out], yaw: 0 });
const north = (z: number): Wall => ({ at: (t, y, out = 0) => [-t, y, z - out], yaw: Math.PI });
const east = (x: number): Wall => ({ at: (t, y, out = 0) => [x + out, y, -t], yaw: Math.PI / 2 });
const west = (x: number): Wall => ({ at: (t, y, out = 0) => [x - out, y, t], yaw: -Math.PI / 2 });

class Dresser {
  boxes: Box[];
  props: Prop[];
  constructor(boxes: Box[], props: Prop[]) {
    this.boxes = boxes;
    this.props = props;
  }
  put(name: string, pos: Vec3, yaw = 0, extra: Partial<Prop> = {}): void {
    this.props.push({ kind: "model", name, pos, yaw, ...extra });
  }
  on(wall: Wall, name: string, t: number, y: number, extra: Partial<Prop> = {}, out = 0): void {
    this.put(name, wall.at(t, y, out), wall.yaw, extra);
  }
  // Lengths of `unit` meters, side by side from t0 to t1 (stretched to fit).
  row(wall: Wall, name: string, unit: number, t0: number, t1: number, y: number, out = 0): void {
    const n = Math.max(1, Math.round((t1 - t0) / unit));
    const w = (t1 - t0) / n;
    for (let i = 0; i < n; i++) this.on(wall, name, t0 + (i + 0.5) * w, y, { stretch: [w / unit, 1, 1] }, out);
  }
  solid(pos: Vec3, size: Vec3, rot?: Vec3): void {
    this.boxes.push({ pos, size, color: "#000000", invisible: true, rot });
  }
  // A solid piece standing against a wall.
  block(wall: Wall, t: number, y0: number, y1: number, wide: number, deep: number): void {
    this.solid(wall.at(t, (y0 + y1) / 2, deep / 2), [wide, y1 - y0, deep], [0, wall.yaw, 0]);
  }
}

export type CastleFrame = { front: number; mid: number; back: number; half: number };

export function castle(boxes: Box[], props: Prop[], f: CastleFrame): void {
  const d = new Dresser(boxes, props);
  const { front, mid, back, half } = f;

  // ---- The front ----
  const F = south(front);
  d.on(F, "porch", 0, 0);
  for (const s of [-1, 1]) d.solid([s * 4.25, 4, front + 0.9], [2.5, 8, 1.8]);
  d.on(F, "naveGable", 0, 0);
  d.on(F, "gallery", 0, 13.3);
  for (const s of [-1, 1]) {
    d.on(F, "window2", s * 7.35, 2.2);
    d.on(F, "window2", s * 7.35, 8.6);
    // A stair turret either side of the middle.
    d.put("gateTurret", [s * 11, 0, front + 0.75], 0, { stretch: [s, 1, 1] });
    for (const a of [0, 1, 2, 3]) d.solid([s * 11, 12, front + 0.75], [3.5, 24, 1.45], [0, (a * Math.PI) / 4, 0]);
    // The side wings: three tall bays between buttresses.
    for (const x of [15.65, 21.2, 26.7]) {
      d.on(F, "window3", s * x, 2.3);
      d.on(F, "window3", s * x, 8.5);
    }
    for (const x of [18.45, 23.95]) {
      d.on(F, "buttress", s * x, 0);
      d.block(F, s * x, 0, 14, 1.24, 1.6);
    }
    d.row(F, "string", 4, s > 0 ? 12.6 : -29.5, s > 0 ? 29.5 : -12.6, 7.9);
    d.row(F, "plinth", 4, s > 0 ? 12.6 : -29.5, s > 0 ? 29.5 : -12.6, 0);
    d.row(F, "parapet", 2, s > 0 ? 12.7 : -29.5, s > 0 ? 29.5 : -12.7, 14.6);
  }

  // ---- The long sides, and the back ----
  for (const [wall, sign] of [[east(half), -1], [west(-half), 1]] as const) {
    // t runs along -z on the east side and +z on the west.
    const T = (z: number) => sign * z;
    for (const z of [-39.9, -45.7, -51.5, -57.3, -63.1]) {
      d.on(wall, "window3", T(z), 2.3);
      d.on(wall, "window3", T(z), 8.5);
    }
    for (const z of [-42.8, -48.6, -54.4, -60.2]) {
      d.on(wall, "buttress", T(z), 0);
      d.block(wall, T(z), 0, 14, 1.24, 1.6);
    }
    const [t0, t1] = [T(-37), T(-66)].sort((a, b) => a - b);
    d.row(wall, "string", 4, t0, t1, 7.9);
    d.row(wall, "plinth", 4, t0, t1, 0);
  }
  const B = north(back);
  const bay = 5.88;
  for (let i = 0; i < 10; i++) {
    const t = (i - 4.5) * bay;
    d.on(B, "window3", t, 2.3);
    d.on(B, "window3", t, 8.5);
    if (i < 9) {
      d.on(B, "buttress", t + bay / 2, 0);
      d.block(B, t + bay / 2, 0, 14, 1.24, 1.6);
    }
  }
  d.row(B, "string", 4, -29.5, 29.5, 7.9);
  d.row(B, "plinth", 4, -29.5, 29.5, 0);
  d.on(B, "naveGable", 0, 0);
  for (const s of [-1, 1]) d.row(B, "parapet", 2, s > 0 ? 12 : -29.5, s > 0 ? 29.5 : -12, 14.6);

  // ---- The roofs ----
  // The great roof: in front of the middle tower (open to the hall below),
  // and behind it. A gable closes the hall's end of it.
  const zHall = (front + mid) / 2 - 0.2;
  d.put("naveRoof", [0, 0, zHall]);
  d.put("naveRoof", [0, 0, (mid - 0.3 + back) / 2], 0, { stretch: [1, 1, (mid - 0.3 - back) / 21.6] });
  d.put("naveGable", [0, 0, mid + 0.3], 0);
  const slope = Math.atan(NAVE_SLOPE);
  const long = Math.hypot(NAVE, NAVE_TOP - NAVE_FOOT);
  for (const s of [-1, 1]) {
    for (const [z0, z1] of [[front, mid], [mid, back]]) {
      d.solid([s * (NAVE / 2 + 0.1), (NAVE_FOOT + NAVE_TOP) / 2 + 0.05, (z0 + z1) / 2], [long, 0.3, z0 - z1], [0, 0, -s * slope]);
    }
  }
  for (const [z, z0, z1] of [[front - 0.35, NAVE_FOOT, NAVE_TOP], [back + 0.35, NAVE_FOOT, NAVE_TOP], [mid, NAVE_FOOT, NAVE_TOP]]) {
    // The gables: a stack of slabs, narrower toward the top.
    for (let i = 0; i < 6; i++) {
      const y0 = z0 + ((z1 - z0) * i) / 6;
      const y1 = z0 + ((z1 - z0) * (i + 1)) / 6;
      d.solid([0, (y0 + y1) / 2, z], [2 * NAVE * (1 - (i + 0.5) / 6), y1 - y0, 0.7]);
    }
  }
  // The timber frames holding it up, over the great hall.
  for (const dz of [3.2, 7.4, 11.6, 15.8, 20]) d.put("truss", [0, 0, front - dz]);

  // The side wings' roofs, ridges running out from the great one.
  for (const [name, z, deep] of [["wingRoof", front - 11.5, 10.1], ["wingRoofBack", front - 34.8, 12]] as const) {
    const tilt = Math.atan(PITCH);
    for (const s of [-1, 1]) {
      d.put(name, [0, 0, z], 0, { stretch: [s, 1, 1] });
      const strips = 4;
      for (const side of [-1, 1]) {
        for (let i = 0; i < strips; i++) {
          // Strips up the slope, each reaching in as far as the great roof.
          const [a, b] = [i / strips, (i + 1) / strips];
          const y = EAVE + deep * PITCH * ((a + b) / 2);
          const inner = Math.max(1, NAVE - (y - NAVE_FOOT) / NAVE_SLOPE - 1.2);
          const out = WING_OUT + 0.35;
          d.solid(
            [(s * (inner + out)) / 2, y, z + side * deep * (1 - (a + b) / 2)],
            [out - inner, 0.3, (Math.hypot(deep, deep * PITCH) / strips) * 1.02],
            [side * tilt, 0, 0],
          );
        }
      }
      // Its gable at the outer end.
      for (let i = 0; i < 4; i++) {
        const h = (deep * PITCH) / 4;
        d.solid([s * (WING_OUT + 0.1), EAVE + h * (i + 0.5), z], [0.5, h, 2 * deep * (1 - (i + 0.5) / 4)]);
      }
    }
  }

  // The tower over the middle.
  const zTower = mid - 4.2;
  d.put("crossing", [0, 0, zTower]);
  d.solid([0, 23.5, zTower], [8.4, 19, 8.4]);
}

// ---- The garden wall ----

// A sloping cap and battlements along the top of the wall round the grounds,
// buttresses against it, and a round tower at each corner.
export function wallTops(boxes: Box[], props: Prop[], x: number, z0: number, z1: number): void {
  const d = new Dresser(boxes, props);
  // (Seen from inside the grounds.)
  const sides: [Wall, number, number][] = [
    [north(z1), -x, x], // the south wall, facing north
    [south(z0), -x, x],
    [east(-x), -z1, -z0],
    [west(x), z0, z1],
  ];
  for (const [wall, a, b] of sides) {
    d.row(wall, "coping", 2.5, a + 1.6, b - 1.6, 4);
    const n = Math.round((b - a) / 10);
    for (let i = 1; i < n; i++) {
      const t = a + ((b - a) * i) / n;
      d.on(wall, "wallPier", t, 0);
      d.solid(wall.at(t, 2.4), [1.15, 4.8, 1.75], [0, wall.yaw, 0]);
    }
  }
  for (const cx of [-x, x]) {
    for (const cz of [z0, z1]) {
      d.put("cornerTower", [cx, 0, cz]);
      for (const a of [0, 1, 2, 3]) d.solid([cx, 3.7, cz], [3.4, 7.4, 1.41], [0, (a * Math.PI) / 4, 0]);
    }
  }
}

// ---- The house towers ----

// Everything on the outside of one: cx, cz its middle; face: +1 its arch
// looks south, -1 north; its academy side is toward x = 0.
export function houseTower(props: Prop[], cx: number, cz: number, face: 1 | -1, color: string): void {
  // The model's door faces +z and the academy is at its -x side.
  const outer = Math.sign(cx);
  props.push({ kind: "model", name: "houseTower", pos: [cx, 0, cz], yaw: face > 0 ? 0 : Math.PI, stretch: [outer * face, 1, 1], color });
}
