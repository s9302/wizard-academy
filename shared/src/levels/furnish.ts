// Furniture and fittings for the academy's rooms: chairs, bookcases, tables,
// railings, stone arches. Each is a model made in Blender (models/) that the
// client draws, plus invisible blocks for what's solid about it.
//
// Yaws: a piece's front faces (sin yaw, cos yaw).

import type { Vec3 } from "../protocol.ts";
import type { Box, Prop } from "./types.ts";

type Look = Partial<Prop>;
export type Gap = [from: number, to: number, high?: number];

export class Furnisher {
  boxes: Box[];
  props: Prop[];
  constructor(boxes: Box[], props: Prop[]) {
    this.boxes = boxes;
    this.props = props;
  }

  // Something you bump into but don't see (the model shows it).
  solid(pos: Vec3, size: Vec3, yaw = 0): void {
    this.boxes.push({ pos, size, color: "#000000", invisible: true, ...(yaw ? { rot: [0, yaw, 0] as Vec3 } : {}) });
  }
  // A model out in the open, and one in a room (not drawn from far off).
  put(name: string, x: number, y: number, z: number, yaw = 0, look: Look = {}): void {
    this.props.push({ kind: "model", name, pos: [x, y, z], yaw, ...look });
  }
  in(name: string, x: number, y: number, z: number, yaw = 0, look: Look = {}): void {
    this.put(name, x, y, z, yaw, { inside: true, ...look });
  }

  // Lengths of a model `unit` meters long, end to end from one point to
  // another, stretched to fit. (Models run along their own x; seen from the
  // side they face, the first point is on the left.)
  row(name: string | string[], unit: number, x0: number, z0: number, x1: number, z1: number, y: number, k: [number, number] = [1, 1], look: Look = {}): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / unit));
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const which = typeof name === "string" ? name : name[i % name.length];
      this.put(which, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, yaw, { stretch: [len / n / unit, k[0], k[1]], ...look });
    }
  }

  // A stone railing, 1 m high.
  rail(x0: number, z0: number, x1: number, z1: number, y: number): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    this.row("balustrade", 1.2, x0, z0, x1, z1, y);
    this.solid([(x0 + x1) / 2, y + 0.5, (z0 + z1) / 2], [len, 1, 0.26], Math.atan2(-(z1 - z0), x1 - x0));
  }

  // A column (one of the pier models, `tall` meters high).
  pier(name: string, x: number, y: number, z: number, tall: number): void {
    this.put(name, x, y, z);
    this.solid([x, y + tall / 2, z], [0.8, tall, 0.8]);
  }
  // Pointed arches from column to column (their feet at y), 2.2 m high.
  arches(points: [number, number][], y: number, color?: string): void {
    for (let i = 0; i + 1 < points.length; i++) {
      const [[x0, z0], [x1, z1]] = [points[i], points[i + 1]];
      this.put("bayArch", (x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), { stretch: [Math.hypot(x1 - x0, z1 - z0) / 5.6, 1, 1], color });
    }
  }

  // Bookcases side by side, `len` long in all, their middle at (x, z).
  books(x: number, z: number, len: number, yaw: number, y: number, h = 4.4, depth = 0.6, look: Look = {}): void {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const half = len / 2;
    this.row(["bookcase1", "bookcase2"], 2, x - c * half, z + s * half, x + c * half, z - s * half, y, [h / 4.4, depth / 0.58], look);
    this.solid([x, y + h / 2, z], [len, h, depth], yaw);
  }

  chair(x: number, y: number, z: number, yaw: number, color?: string, high = false): void {
    this.in(high ? "throne" : "chair", x, y, z, yaw, { color });
    this.solid([x, y + 0.25, z], [0.55, 0.5, 0.55], yaw);
    this.solid([x - Math.sin(yaw) * 0.25, y + (high ? 0.9 : 0.75), z - Math.cos(yaw) * 0.25], [0.5, high ? 0.9 : 0.55, 0.1], yaw);
  }
  // An armchair, or a sofa when it's wide.
  armchair(x: number, y: number, z: number, yaw: number, color: string, wide = 1.05): void {
    this.in(wide > 2 ? "sofa" : "armchair", x, y, z, yaw, { color, stretch: [wide > 2 ? wide / 3.2 : 1, 1, 1] });
    this.solid([x, y + 0.27, z], [wide, 0.54, 0.95], yaw);
    this.solid([x - Math.sin(yaw) * 0.42, y + 0.65, z - Math.cos(yaw) * 0.42], [wide, 1.3, 0.24], yaw);
  }
  table(x: number, y: number, z: number, w: number, d: number, h = 0.85): void {
    this.in("table", x, y, z, 0, { stretch: [w / 1.6, h / 0.85, d] });
    this.solid([x, y + h / 2, z], [w, h, d]);
  }
  rug(x: number, y: number, z: number, w: number, d: number, color: string): void {
    // (4 m by 3 as it's made, its fringes at the short ends.)
    if (w >= d) this.in("rug", x, y, z, 0, { color, stretch: [w / 4, 1, d / 3] });
    else this.in("rug", x, y, z, Math.PI / 2, { color, stretch: [d / 4, 1, w / 3] });
  }
  // A great fireplace against a wall, facing into the room, with its fire and
  // two candles on the mantel. (flame: the color it burns.)
  fireplace(x: number, y: number, z: number, yaw: number, k = 1, flame?: string): void {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const at = (across: number, out: number): [number, number] => [x + across * c + out * s, z - across * s + out * c];
    this.put("fireplace", x, y, z, yaw, { stretch: [k, k, 1] });
    for (const side of [-1, 1]) {
      const [bx, bz] = at(side * 1.55 * k, 0.45);
      this.solid([bx, y + 1.05 * k, bz], [0.75 * k, 2.1 * k, 0.95], yaw);
    }
    const [mx, mz] = at(0, 0.6);
    this.solid([mx, y + 1.98 * k, mz], [4.1 * k, 0.32 * k, 1.25], yaw);
    const [tx, tz] = at(0, 0.42);
    this.solid([tx, y + 4.2 * k, tz], [3.4 * k, 4.2 * k, 0.84], yaw);
    const [hx, hz] = at(0, 1.35);
    this.solid([hx, y + 0.05, hz], [3.8 * k, 0.1, 0.95], yaw);
    const [fx, fz] = at(0, 0.5);
    this.props.push({ kind: "fire", pos: [fx, y + 0.02, fz], yaw, light: true, ...(flame ? { color: flame } : {}) });
    for (const side of [-1.6, 1.6]) {
      const [cx, cz] = at(side * k, 0.9);
      this.props.push({ kind: "candle", pos: [cx, y + 2.14 * k, cz], scale: 1.3 });
    }
  }
  // A bush in a stone urn.
  potted(x: number, y: number, z: number, k = 0.62): void {
    this.put("urn", x, y, z, 0, { scale: k });
    this.solid([x, y + 0.6 * k, z], [0.7 * k, 1.2 * k, 0.7 * k]);
    this.props.push({ kind: "bush", pos: [x, y + 1.16 * k, z], scale: k * 0.72 });
  }
  // A four-poster, its head toward (-cos yaw, sin yaw).
  bed(x: number, y: number, z: number, yaw: number, color: string): void {
    this.in("bed", x, y, z, yaw, { color });
    this.solid([x, y + 0.36, z], [2.2, 0.72, 1.4], yaw);
    this.solid([x, y + 2.42, z], [2.2, 0.1, 1.4], yaw);
  }
  // Stained glass on an inside wall: its sill at y, `w` wide.
  glass(x: number, y: number, z: number, yaw: number, w = 2.5): void {
    this.put("stained", x, y, z, yaw, { stretch: [w / 1.86, w / 1.86, 1] });
  }
  // A room's wall, from left to right as you look at it: wooden paneling, and
  // painted plaster above it up to the ceiling. gaps: what stands against it
  // or leads through it, [from, to, height] (distances from the left end); the
  // plaster carries on above that height, if it's given. (low: tiles instead of
  // the paneling, in a bathroom.)
  wall(x0: number, z0: number, x1: number, z1: number, y: number, top: number, paint: string, panel = 1.2, gaps: Gap[] = [], low: "wainscot" | "tileWall" = "wainscot"): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    const at = (t: number): [number, number] => [x0 + ((x1 - x0) * t) / len, z0 + ((z1 - z0) * t) / len];
    const plaster = (a: number, b: number, from: number) => {
      const [x, z] = at((a + b) / 2);
      this.in("plaster", x, y + from, z, yaw, { stretch: [b - a, top - y - from, 1], color: paint });
    };
    let from = 0;
    for (const [a, b, high] of [...gaps, [len, len] as Gap]) {
      if (a - from > 0.2) {
        const [p, q] = [at(from), at(a)];
        this.row(low, 2, p[0], p[1], q[0], q[1], y, [panel / (low === "wainscot" ? 1.3 : 1.6), 1], { inside: true });
        plaster(from, a, panel - 0.05);
      }
      if (high) plaster(a, b, high);
      from = Math.max(from, b);
    }
  }
  // A floor of planks, laid over the stone. (Rugs lie on top of it.)
  planks(x0: number, x1: number, z0: number, z1: number, y: number, color = "#7a5236"): void {
    this.boxes.push({ pos: [(x0 + x1) / 2, y + 0.004, (z0 + z1) / 2], size: [Math.abs(x1 - x0), 0.008, Math.abs(z1 - z0)], color });
  }
}
