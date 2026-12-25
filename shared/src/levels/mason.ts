// Walls and floors with openings in them, made of plain blocks.
//
// Levels are lists of boxes, and a box can't have a hole. So a wall with a
// door in it is really three boxes: left of the door, right of it, and over
// it. Doing that by hand for a whole castle gets old quickly; this does it.

import type { Vec3 } from "../protocol.ts";
import type { Box } from "./types.ts";

// A rectangle on a wall or a floor: from u0 to u1 one way, v0 to v1 the other.
export type Rect = [u0: number, u1: number, v0: number, v1: number];

// What's left of a rectangle once the holes are cut out of it, as rectangles
// that don't overlap.
export function cut([u0, u1, v0, v1]: Rect, holes: Rect[]): Rect[] {
  // Slice it at every hole's edge, then join slices that came out the same.
  const edges = [...new Set([u0, u1, ...holes.flatMap((h) => [h[0], h[1]])])].filter((u) => u >= u0 && u <= u1).sort((a, b) => a - b);
  const out: Rect[] = [];
  let growing: Rect[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const [a, b] = [edges[i], edges[i + 1]];
    let spans: [number, number][] = [[v0, v1]];
    for (const h of holes) {
      if (h[0] >= b - 1e-6 || h[1] <= a + 1e-6) continue;
      spans = spans.flatMap(([p, q]): [number, number][] => (h[2] >= q || h[3] <= p ? [[p, q]] : [[p, h[2]], [h[3], q]])).filter(([p, q]) => q - p > 1e-6);
    }
    growing = spans.map(([p, q]) => {
      const same = growing.find((r) => r[2] === p && r[3] === q);
      if (same) {
        same[1] = b;
        return same;
      }
      const fresh: Rect = [a, b, p, q];
      out.push(fresh);
      return fresh;
    });
  }
  return out;
}

export class Mason {
  boxes: Box[];
  constructor(boxes: Box[]) {
    this.boxes = boxes;
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string, extra: Partial<Box> = {}): void {
    this.boxes.push({
      pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      size: [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)],
      color,
      ...extra,
    });
  }

  // A wall running east-west, from x0 to x1, between z0 and z1 (its two
  // faces). Openings: [x from, x to, y from, y to].
  wallX(z0: number, z1: number, x0: number, x1: number, y0: number, y1: number, color: string, openings: Rect[] = [], extra: Partial<Box> = {}): void {
    for (const [a, b, p, q] of cut([x0, x1, y0, y1], openings)) this.box(a, b, p, q, z0, z1, color, extra);
  }
  // A wall running north-south. Openings: [z from, z to, y from, y to].
  wallZ(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, openings: Rect[] = [], extra: Partial<Box> = {}): void {
    for (const [a, b, p, q] of cut([z0, z1, y0, y1], openings)) this.box(x0, x1, p, q, a, b, color, extra);
  }
  // A floor or ceiling between y0 and y1. Openings: [x from, x to, z from, z to].
  slab(y0: number, y1: number, x0: number, x1: number, z0: number, z1: number, color: string, openings: Rect[] = [], extra: Partial<Box> = {}): void {
    for (const [a, b, p, q] of cut([x0, x1, z0, z1], openings)) this.box(a, b, y0, y1, p, q, color, extra);
  }

  // Steps in a straight flight: n of them, from (x, z) going (dx, dz) for
  // `run` meters, from y0 up (or down) to y1. They're solid down to the foot
  // of the flight, or (thick) only that far down below each step's top, so
  // there's room underneath.
  steps(x: number, z: number, dx: number, dz: number, run: number, wide: number, y0: number, y1: number, n: number, color: string, thick?: number): void {
    const rise = (y1 - y0) / n;
    const tread = run / n;
    const foot = Math.min(y0, y1);
    for (let i = 0; i < n; i++) {
      const top = y0 + rise * (i + 1);
      // (A solid step going up runs on to the end, under the ones after it.)
      const a = i * tread;
      const b = thick === undefined && rise > 0 ? run : a + tread;
      const low = thick === undefined ? foot : Math.max(foot, top - thick);
      if (top - low < 0.01) continue;
      const mid = (a + b) / 2;
      const long = b - a;
      const pos: Vec3 = [x + dx * mid, (low + top) / 2, z + dz * mid];
      this.boxes.push({ pos, size: [dx ? long : wide, top - low, dz ? long : wide], color });
    }
  }

  // Stairs winding round the inside of a square shaft, up from y0 to y1.
  // (cx, cz): its middle; half: from there to its walls; wide: the stairs.
  // They start at corner `from` (0: south-west, then round the way a clock
  // runs seen from above: north-west, north-east, south-east) and climb
  // toward the next. Corners are flat. Returns the corner they end at.
  spiral(cx: number, cz: number, half: number, wide: number, y0: number, y1: number, from: number, color: string, step = 0.28, dir: 1 | -1 = 1): number {
    const CORNER = [[-1, 1], [-1, -1], [1, -1], [1, 1]];
    const n = Math.round((y1 - y0) / step);
    const rise = (y1 - y0) / n;
    const per = Math.floor((2 * (half - wide)) / 0.29); // steps along one side
    const mid = half - wide / 2;
    let y = y0;
    let c = from;
    for (let i = 0; i < n; ) {
      const next = (c + dir + 4) % 4;
      const [ax, az] = CORNER[c];
      const [bx, bz] = CORNER[next];
      const k = Math.min(per, n - i);
      const run = 2 * (half - wide);
      for (let j = 0; j < k; j++) {
        y += rise;
        const t = -run / 2 + ((j + 0.5) * run) / per;
        const [dx, dz] = [Math.sign(bx - ax), Math.sign(bz - az)];
        const x = cx + (dx ? dx * t : ax * mid);
        const z = cz + (dz ? dz * t : az * mid);
        this.boxes.push({ pos: [x, y - 0.25, z], size: [dx ? run / per : wide, 0.5, dz ? run / per : wide], color });
      }
      i += k;
      c = next;
      // The corner it comes out on.
      this.boxes.push({ pos: [cx + bx * mid, y - 0.2, cz + bz * mid], size: [wide, 0.4, wide], color });
    }
    return c;
  }
}
