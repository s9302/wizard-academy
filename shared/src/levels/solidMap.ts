// A map that isn't built of blocks: the Call of Duty arenas (codMaps.ts), whose
// shapes come from fan-made maps. Each is one file (levels/packs/*.pack), made by
// a converter that's kept outside the game. In it:
//  - hulls: convex solids (a wall, a stair, a crate), as corners and planes;
//  - land: triangles, for the ground and anything else that isn't convex;
//  - what's drawn: triangles, each made of something on the pack's palette;
//  - the bots' walking map, worked out beforehand (with a real body's width).
// Some things stop people and not spells (the invisible walls round the edge),
// and a few the other way round; `flags` says which.
//
// The server and the client ask it the same two questions geometry.ts asks of a
// block: where does this line first touch something, and how high is the floor?

import type { Vec3 } from "../protocol.ts";

export const STOPS_PEOPLE = 1;
export const STOPS_SPELLS = 2;
export const SMALL_THING = 4; // (too small to matter to the light)
const UNIT = 1 / 200; // m: what the file's whole numbers count in
const CELL = 2; // m: the columns it's searched by
export const NOWHERE = -32768;

type Head = {
  bin: Record<string, [offset: number, length: number]>;
  palette: [color: string, pattern: number, top: number, photo?: string][]; // (photo: its texture in the realistic look, realLook.ts)
  nav: { cols: number; rows: number; x: number; z: number };
  plants: ["tree" | "pine" | "bush", x: number, y: number, z: number, scale: number][];
  lights: [x: number, y: number, z: number, color: string, intensity: number, reach: number][];
};

export class SolidMap {
  readonly head: Head;
  readonly hulls: number;
  readonly flags: Uint8Array; // per hull
  readonly hullColor: Uint8Array; // (255: you can't see it)
  readonly corners: Int16Array; // xyz of every hull's corners, one hull after another
  readonly cornerAt: Uint32Array; // where each hull's start
  readonly planes: Float32Array; // normal xyz (outward), distance
  readonly planeAt: Uint32Array;
  readonly bounds: Float32Array; // per hull: min xyz, max xyz
  readonly points: Int16Array; // the land's corners
  readonly tris: Uint32Array;
  readonly triFlags: Uint8Array;
  readonly triColor: Uint8Array;
  readonly navFloor: Int16Array;
  readonly navWays: Uint16Array; // which of the cells around it you can step to
  // What's drawn (left out on the server).
  readonly drawn: { pos: Int16Array; nor: Int8Array; tone: Uint8Array; mat: Uint8Array; index: Uint32Array; alpha?: Uint8Array } | null;
  // The realistic look only (realLook.ts): ground that thins out over other
  // ground (alpha), and which of the triangles above it's drawn instead of.
  readonly soft: SolidMap["drawn"];
  readonly hidden: Uint32Array;

  // Which hulls and triangles stand in each column: those of column c are
  // items[starts[c]] to items[starts[c + 1]] (hulls first, then triangles + hulls).
  private x0 = 0;
  private z0 = 0;
  private cols = 1;
  private rows = 1;
  private starts: Uint32Array;
  private items: Uint32Array;
  private stamp: Uint32Array;
  private turn = 0;

  // data: the unzipped file.
  constructor(data: ArrayBuffer, draw: boolean) {
    const view = new DataView(data);
    if (view.getUint32(0, false) !== 0x434d4150) throw new Error("not a map pack");
    const length = view.getUint32(4, true);
    this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, length))) as Head;
    const base = 8 + length;
    // (Copies, so that what isn't needed can go.)
    const part = <T>(name: string, make: { new (b: ArrayBuffer): T; BYTES_PER_ELEMENT: number }): T => {
      const [offset, n] = this.head.bin[name];
      return new make(data.slice(base + offset, base + offset + n * make.BYTES_PER_ELEMENT));
    };
    const heads = part("hullHead", Uint8Array);
    const n = (this.hulls = heads.length / 4);
    this.corners = part("hullPoints", Int16Array);
    this.planes = part("hullPlanes", Float32Array);
    this.points = part("triPoints", Int16Array);
    this.tris = part("tris", Uint32Array);
    this.triFlags = part("triFlags", Uint8Array);
    this.triColor = part("triMat", Uint8Array);
    this.navFloor = part("nav", Int16Array);
    this.navWays = part("ways", Uint16Array);
    this.drawn = draw ? { pos: part("pos", Int16Array), nor: part("nor", Int8Array), tone: part("tone", Uint8Array), mat: part("mat", Uint8Array), index: part("index", Uint32Array) } : null;

    this.soft = draw ? { pos: part("softPos", Int16Array), nor: part("softNor", Int8Array), tone: part("softTone", Uint8Array), alpha: part("softAlpha", Uint8Array), mat: part("softMat", Uint8Array), index: part("softIndex", Uint32Array) } : null;
    this.hidden = draw ? part("hidden", Uint32Array) : new Uint32Array(0);

    this.flags = new Uint8Array(n);
    this.hullColor = new Uint8Array(n);
    this.cornerAt = new Uint32Array(n + 1);
    this.planeAt = new Uint32Array(n + 1);
    this.bounds = new Float32Array(n * 6);
    for (let h = 0; h < n; h++) {
      this.flags[h] = heads[h * 4];
      this.hullColor[h] = heads[h * 4 + 3];
      this.cornerAt[h + 1] = this.cornerAt[h] + heads[h * 4 + 1];
      this.planeAt[h + 1] = this.planeAt[h] + heads[h * 4 + 2];
      const b = this.bounds.subarray(h * 6, h * 6 + 6).fill(Infinity, 0, 3).fill(-Infinity, 3);
      for (let i = this.cornerAt[h] * 3; i < this.cornerAt[h + 1] * 3; i++) {
        const v = this.corners[i] * UNIT;
        b[i % 3] = Math.min(b[i % 3], v);
        b[(i % 3) + 3] = Math.max(b[(i % 3) + 3], v);
      }
    }
    [this.starts, this.items] = this.sort();
    this.stamp = new Uint32Array(n + this.tris.length / 3);
  }

  // What the last line that hit() something touched: its place on the palette
  // (255: nothing you can see).
  private touched = 0;
  get touchedColor(): number {
    return this.touched < this.hulls ? this.hullColor[this.touched] : this.triColor[this.touched - this.hulls];
  }

  // How far the triangle's corners reach along an axis.
  private reach(t: number, axis: number): [number, number] {
    const [a, b, c] = [0, 1, 2].map((k) => this.points[this.tris[t * 3 + k] * 3 + axis] * UNIT);
    return [Math.min(a, b, c), Math.max(a, b, c)];
  }

  private sort(): [Uint32Array, Uint32Array] {
    const all = this.hulls + this.tris.length / 3;
    const span = new Float32Array(all * 4); // x from, to, z from, to
    const [lo, hi] = [[Infinity, Infinity], [-Infinity, -Infinity]];
    for (let i = 0; i < all; i++) {
      const b = i * 6;
      const [x, z] = i < this.hulls ? [[this.bounds[b], this.bounds[b + 3]], [this.bounds[b + 2], this.bounds[b + 5]]] : [this.reach(i - this.hulls, 0), this.reach(i - this.hulls, 2)];
      span.set([...x, ...z], i * 4);
      lo[0] = Math.min(lo[0], x[0]);
      hi[0] = Math.max(hi[0], x[1]);
      lo[1] = Math.min(lo[1], z[0]);
      hi[1] = Math.max(hi[1], z[1]);
    }
    [this.x0, this.z0] = lo;
    this.cols = Math.floor((hi[0] - lo[0]) / CELL) + 1;
    this.rows = Math.floor((hi[1] - lo[1]) / CELL) + 1;
    // Twice: count what's in each column, then put it there.
    const starts = new Uint32Array(this.cols * this.rows + 1);
    const each = (i: number, f: (c: number) => void): void => {
      const s = i * 4;
      for (let r = Math.floor((span[s + 2] - this.z0) / CELL); r <= Math.floor((span[s + 3] - this.z0) / CELL); r++) {
        for (let c = Math.floor((span[s] - this.x0) / CELL); c <= Math.floor((span[s + 1] - this.x0) / CELL); c++) f(r * this.cols + c);
      }
    };
    for (let i = 0; i < all; i++) each(i, (c) => starts[c + 1]++);
    for (let c = 0; c + 1 < starts.length; c++) starts[c + 1] += starts[c];
    const next = starts.slice();
    const items = new Uint32Array(starts[starts.length - 1]);
    for (let i = 0; i < all; i++) each(i, (c) => (items[next[c]++] = i));
    return [starts, items];
  }

  // Where along from -> to (0..1) it first touches something that stops spells,
  // grown by `pad` meters; null if nothing's in the way.
  hit(from: Vec3, to: Vec3, pad = 0): number | null {
    const turn = ++this.turn;
    let best = Infinity;
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    // The columns it passes through, in steps of at most half a column (and,
    // with a pad, those next to them).
    const steps = Math.max(1, Math.ceil((Math.hypot(dx, dz) / CELL) * 2));
    const wide = pad + CELL * 0.26;
    let last = -1;
    for (let s = 0; s <= steps; s++) {
      if ((s - 1) / steps > best) break;
      const x = from[0] + (dx * s) / steps - this.x0;
      const z = from[2] + (dz * s) / steps - this.z0;
      const c0 = Math.max(0, Math.floor((x - wide) / CELL));
      const c1 = Math.min(this.cols - 1, Math.floor((x + wide) / CELL));
      const r0 = Math.max(0, Math.floor((z - wide) / CELL));
      const r1 = Math.min(this.rows - 1, Math.floor((z + wide) / CELL));
      const same = c0 * 1e9 + c1 * 1e6 + r0 * 1e3 + r1;
      if (same === last) continue;
      last = same;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const cell = r * this.cols + c;
          for (let q = this.starts[cell]; q < this.starts[cell + 1]; q++) {
            const i = this.items[q];
            if (this.stamp[i] === turn) continue;
            this.stamp[i] = turn;
            const t = i < this.hulls ? this.hitHull(i, from, to, pad) : this.hitTri(i - this.hulls, from, to, pad);
            if (t < best) [best, this.touched] = [t, i];
          }
        }
      }
    }
    return best === Infinity ? null : best;
  }

  private hitHull(h: number, from: Vec3, to: Vec3, pad: number): number {
    if (!(this.flags[h] & STOPS_SPELLS)) return Infinity;
    const b = h * 6;
    for (let k = 0; k < 3; k++) {
      if (Math.min(from[k], to[k]) > this.bounds[b + 3 + k] + pad || Math.max(from[k], to[k]) < this.bounds[b + k] - pad) return Infinity;
    }
    const P = this.planes;
    let t0 = 0;
    let t1 = 1;
    for (let p = this.planeAt[h] * 4; p < this.planeAt[h + 1] * 4; p += 4) {
      const a = P[p] * from[0] + P[p + 1] * from[1] + P[p + 2] * from[2] - P[p + 3] - pad;
      const z = P[p] * to[0] + P[p + 1] * to[1] + P[p + 2] * to[2] - P[p + 3] - pad;
      if (a > 0) {
        if (z > 0) return Infinity;
        t0 = Math.max(t0, a / (a - z));
      } else if (z > 0) t1 = Math.min(t1, a / (a - z));
      if (t0 > t1) return Infinity;
    }
    return t0;
  }

  // (Thin things: hit from either side, `pad` meters before you're at them.)
  private hitTri(t: number, from: Vec3, to: Vec3, pad: number): number {
    if (!(this.triFlags[t] & STOPS_SPELLS)) return Infinity;
    const p = this.points;
    const [i, j, k] = [this.tris[t * 3] * 3, this.tris[t * 3 + 1] * 3, this.tris[t * 3 + 2] * 3];
    const [ax, ay, az] = [p[i] * UNIT, p[i + 1] * UNIT, p[i + 2] * UNIT];
    const [ux, uy, uz] = [p[j] * UNIT - ax, p[j + 1] * UNIT - ay, p[j + 2] * UNIT - az];
    const [vx, vy, vz] = [p[k] * UNIT - ax, p[k + 1] * UNIT - ay, p[k + 2] * UNIT - az];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return Infinity;
    [nx, ny, nz] = [nx / l, ny / l, nz / l];
    const a = nx * (from[0] - ax) + ny * (from[1] - ay) + nz * (from[2] - az);
    const b = nx * (to[0] - ax) + ny * (to[1] - ay) + nz * (to[2] - az);
    const side = a < 0 ? -1 : 1;
    const near = a * side - pad;
    const far = b * side - pad;
    if (far > 0 || (near < 0 && a * side - b * side < 1e-9 && a * side > pad)) return Infinity;
    const s = near <= 0 ? 0 : near / (near - far);
    // Is that spot over the triangle?
    const x = from[0] + (to[0] - from[0]) * s - ax;
    const y = from[1] + (to[1] - from[1]) * s - ay;
    const z = from[2] + (to[2] - from[2]) * s - az;
    const uu = ux * ux + uy * uy + uz * uz;
    const uv = ux * vx + uy * vy + uz * vz;
    const vv = vx * vx + vy * vy + vz * vz;
    const wu = x * ux + y * uy + z * uz;
    const wv = x * vx + y * vy + z * vz;
    const d = uu * vv - uv * uv;
    const q = (vv * wu - uv * wv) / d;
    const r = (uu * wv - uv * wu) / d;
    return q < -1e-4 || r < -1e-4 || q + r > 1.0002 ? Infinity : s;
  }

  // Which hull that stops people is at this spot, or -1 (for tests).
  hullAt(x: number, y: number, z: number): number {
    for (let h = 0; h < this.hulls; h++) {
      if (!(this.flags[h] & STOPS_PEOPLE)) continue;
      let inside = true;
      for (let p = this.planeAt[h] * 4; inside && p < this.planeAt[h + 1] * 4; p += 4) inside = this.planes[p] * x + this.planes[p + 1] * y + this.planes[p + 2] * z - this.planes[p + 3] < 0.02;
      if (inside) return h;
    }
    return -1;
  }

  // The highest floor at (x, z) no higher than maxY, or null.
  floor(x: number, z: number, maxY: number): number | null {
    const c = Math.floor((x - this.x0) / CELL);
    const r = Math.floor((z - this.z0) / CELL);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return null;
    let best = -Infinity;
    const cell = r * this.cols + c;
    for (let q = this.starts[cell]; q < this.starts[cell + 1]; q++) {
      const i = this.items[q];
      const y = i < this.hulls ? this.topOfHull(i, x, z) : this.heightOf(i - this.hulls, x, z);
      if (y <= maxY && y > best) best = y;
    }
    return best === -Infinity ? null : best;
  }

  private topOfHull(h: number, x: number, z: number): number {
    if (!(this.flags[h] & STOPS_SPELLS)) return NaN;
    const b = h * 6;
    if (x < this.bounds[b] || x > this.bounds[b + 3] || z < this.bounds[b + 2] || z > this.bounds[b + 5]) return NaN;
    const P = this.planes;
    let top = Infinity;
    let bottom = -Infinity;
    for (let p = this.planeAt[h] * 4; p < this.planeAt[h + 1] * 4; p += 4) {
      const left = P[p + 3] - P[p] * x - P[p + 2] * z;
      const ny = P[p + 1];
      if (Math.abs(ny) < 1e-6) {
        if (left < 0) return NaN;
      } else if (ny > 0) top = Math.min(top, left / ny);
      else bottom = Math.max(bottom, left / ny);
    }
    return top >= bottom ? top : NaN;
  }

  private heightOf(t: number, x: number, z: number): number {
    if (!(this.triFlags[t] & STOPS_SPELLS)) return NaN;
    const p = this.points;
    const [i, j, k] = [this.tris[t * 3] * 3, this.tris[t * 3 + 1] * 3, this.tris[t * 3 + 2] * 3];
    const [cx, cz] = [p[k] * UNIT, p[k + 2] * UNIT];
    const [ax, az, bx, bz] = [p[i] * UNIT - cx, p[i + 2] * UNIT - cz, p[j] * UNIT - cx, p[j + 2] * UNIT - cz];
    const d = ax * bz - bx * az;
    if (Math.abs(d) < 1e-9) return NaN; // (upright)
    const u = ((x - cx) * bz - (z - cz) * bx) / d;
    const v = ((z - cz) * ax - (x - cx) * az) / d;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) return NaN;
    return (u * p[i + 1] + v * p[j + 1] + (1 - u - v) * p[k + 1]) * UNIT;
  }
}

// ---- Getting at them ----

// The files are big, so a map is read when somebody first plays on it: from the
// disk on the server (server/src/mapFiles.ts), over the net in a browser
// (client/src/levels/mapFiles.ts), which has to do so before the level is built.
const read = new Map<string, SolidMap>();
let reader: ((id: string) => SolidMap) | null = null;
export const readMapsWith = (f: (id: string) => SolidMap): void => void (reader = f);
export const keepMap = (id: string, map: SolidMap): void => void read.set(id, map);
// (Several of them at once is a lot of memory for a browser.)
export const forgetMapsBut = (id: string | undefined): void => {
  for (const k of read.keys()) if (k !== id) read.delete(k);
};
export const mapRead = (id: string): boolean => read.has(id);
export function solidMap(id: string): SolidMap {
  let map = read.get(id);
  if (!map) {
    if (!reader) throw new Error(`the map ${id} hasn't been loaded`);
    read.set(id, (map = reader(id)));
  }
  return map;
}
