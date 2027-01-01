// Everything in a level that stands still, merged into a few big meshes.
//
// Game-dev note: each separate object costs the computer a "draw call" every
// frame (twice, with shadows), and a level has thousands of parts. Merged,
// what you see of the castle is a couple of dozen. The merged meshes are split
// into cells (16 m of ground, one storey), so the ones behind you or behind a
// wall (occlusion.ts) can be skipped.
//
// Each cell is there twice ("levels of detail"): as it is up close, and with
// about a fifth of the triangles for when it's far off and you couldn't tell.
//
// Drawing a cell with ten triangles in it costs the computer as much as one
// with ten thousand, so cells with next to nothing in them join a neighbor.
//
// All of it shares one vertex format and one material (surface.ts): where the
// corner is, which way it faces, its color, meters along its surface, and
// what it's made of.

import * as THREE from "three";
import type { Box } from "../../../shared/src/levels/types.ts";
import type { SolidMap } from "../../../shared/src/levels/solidMap.ts";
import { codMapDrawn, realTexture } from "./realLook.ts";
import { quality } from "../quality.ts";
import { BoxGrid } from "./boxGrid.ts";
import type { Model } from "./models.ts";
import { facePattern, faceTexture, family, levelMaterial, Pattern, type PatternId, patternTexture, propPattern, type Turn } from "./surface.ts";

const CELL = 16; // meters
const STOREY = 7.6;
const NEAR = { low: 11, high: 26, ultra: 42 }; // cells farther off than this are drawn simpler
const SMALL = 2600; // triangles: cells with fewer than this join a neighbor...
const WIDEST = [30, 17, 30]; // ...if the two together stay within this, meters

// Numbers appended one after another (a plain array would box each one).
class Floats {
  data = new Float32Array(4096);
  length = 0;
  push(a: number, b: number, c: number): void {
    if (this.length + 3 > this.data.length) this.grow();
    this.data[this.length++] = a;
    this.data[this.length++] = b;
    this.data[this.length++] = c;
  }
  append(o: Floats): void {
    while (this.length + o.length > this.data.length) this.grow();
    this.data.set(o.data.subarray(0, o.length), this.length);
    this.length += o.length;
  }
  private grow(): void {
    const next = new Float32Array(this.data.length * 2);
    next.set(this.data);
    this.data = next;
  }
}

type Material = { pattern: number; layer: number; meters: number };

class Chunk {
  private pos = new Floats();
  private nor = new Floats();
  private col = new Floats();
  private uv = new Floats(); // u, v, openness (0..1)
  private mat: number[] = []; // pattern, layer + 1, meters x 16
  private idx: number[] = [];
  // Only in the Call of Duty maps: their photo textures (realLook.ts).
  private real: { uv: Floats; mat: number[] } | null = null; // u, v in tiles; layer + 1, painted, tone x 200, see photo()
  count = 0;

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, u: number, v: number, m: Material, open = 1): number {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(r, g, b);
    this.uv.push(u, v, open);
    this.mat.push(m.pattern, m.layer + 1, Math.round(m.meters * 16));
    return this.count++;
  }
  // The photo that corner i shows, and where. (Corners without one: none.)
  // more: 1 if it's gone in the realistic look; in soft ground, how much of it
  // there is (0..255); 2: a plant. high: meters above the ground.
  photo(i: number, layer: number, painted: boolean, tone: number, u: number, v: number, more = 0, high = 0): void {
    const r = (this.real ??= { uv: new Floats(), mat: [] });
    while (r.mat.length < i * 4) {
      r.uv.push(0, 0, 0);
      r.mat.push(0, 0, 0, 0);
    }
    r.uv.push(u, v, high);
    r.mat.push(layer + 1, painted ? 255 : 0, Math.min(255, Math.round(tone * 200)), more);
  }
  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  get triangles(): number {
    return this.idx.length / 3;
  }

  // Makes the box big enough for everything in here.
  bounds(box: THREE.Box3): THREE.Box3 {
    const { min, max } = box;
    for (let i = 0; i < this.count * 3; i += 3) {
      const x = this.pos.data[i];
      const y = this.pos.data[i + 1];
      const z = this.pos.data[i + 2];
      if (x < min.x) min.x = x;
      if (x > max.x) max.x = x;
      if (y < min.y) min.y = y;
      if (y > max.y) max.y = y;
      if (z < min.z) min.z = z;
      if (z > max.z) max.z = z;
    }
    return box;
  }

  // Takes over everything in another one.
  absorb(o: Chunk): void {
    if (this.real || o.real) {
      const none = { uv: new Floats(), mat: [] as number[] };
      const [mine, theirs] = [(this.real ??= none), o.real];
      while (mine.mat.length < this.count * 4) {
        mine.uv.push(0, 0, 0);
        mine.mat.push(0, 0, 0, 0);
      }
      if (theirs) {
        mine.uv.append(theirs.uv);
        for (const v of theirs.mat) mine.mat.push(v);
      }
    }
    for (const k of ["pos", "nor", "col", "uv"] as const) this[k].append(o[k]);
    for (const v of o.mat) this.mat.push(v);
    for (const v of o.idx) this.idx.push(v + this.count);
    this.count += o.count;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const n = this.count;
    const normals = new Int16Array(n * 4);
    const colors = new Uint16Array(n * 4);
    const uvs = new Float32Array(n * 2);
    const surf = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 3; a++) {
        normals[i * 4 + a] = Math.round(this.nor.data[i * 3 + a] * 32767);
        colors[i * 4 + a] = Math.round(Math.min(1, Math.max(0, this.col.data[i * 3 + a])) * 65535);
        surf[i * 4 + a] = this.mat[i * 3 + a];
      }
      uvs[i * 2] = this.uv.data[i * 3];
      uvs[i * 2 + 1] = this.uv.data[i * 3 + 1];
      surf[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, this.uv.data[i * 3 + 2])) * 255);
    }
    g.setAttribute("position", new THREE.BufferAttribute(this.pos.data.slice(0, n * 3), 3));
    // Interleaved so each corner's bytes are aligned, but read as three numbers.
    const packed = <T extends Int16Array | Uint16Array>(data: T) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(data, 4), 3, 0, true);
    g.setAttribute("normal", packed(normals));
    g.setAttribute("color", packed(colors));
    g.setAttribute("aUv", new THREE.BufferAttribute(uvs, 2));
    g.setAttribute("aSurf", new THREE.BufferAttribute(surf, 4));
    if (this.real) {
      const at = new Float32Array(n * 3);
      const what = new Uint8Array(n * 4);
      what.set(this.real.mat);
      for (let i = 0; i < this.real.mat.length / 4; i++) {
        for (let a = 0; a < 3; a++) at[i * 3 + a] = this.real.uv.data[i * 3 + a];
      }
      g.setAttribute("aRealUv", new THREE.BufferAttribute(at, 3));
      g.setAttribute("aReal", new THREE.BufferAttribute(what, 4));
    }
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// A piece of the level: its two versions, and the space it takes up.
// wide: much bigger than a cell, like the ground.
export type Cell = { near: THREE.Mesh | null; far: THREE.Mesh | null; box: THREE.Box3; wide: boolean };

export type Paint = {
  color: THREE.ColorRepresentation;
  pattern?: PatternId; // default: guessed from the color
  flat?: boolean; // hard facets instead of smooth curves
  grain?: 0 | 1 | 2; // the way wood grain runs: along x, y or z (default: up)
  only?: "near" | "far"; // just for the version drawn up close, or from afar
};

export class StaticBatch {
  private chunks = new Map<string, { near: Chunk; far: Chunk }>();
  private c = new THREE.Color();

  private levelId: string;
  private soft: StaticBatch | null = null;
  plants = false; // what's being added now is a plant (the old and the modern look have their own)
  private solid: SolidMap | null = null; // that map
  photos = false; // it's one of the Call of Duty maps, which have photo textures too

  // levelId: each map gets its own mix of textures (textures.ts).
  constructor(levelId: string) {
    this.levelId = levelId;
  }

  // The cell something goes in, by its middle. Big things have a cell of their
  // own (they'd make everything around them seem in view). inside: it's in a
  // room, out of the sun.
  private cell(x: number, y: number, z: number, wide: number, inside = false): { near: Chunk; far: Chunk } {
    const key = wide > CELL ? `big${this.chunks.size}` : `${inside ? "inside" : ""}${Math.floor(x / CELL)},${Math.floor((y + 0.3) / STOREY)},${Math.floor(z / CELL)}`;
    let c = this.chunks.get(key);
    if (!c) this.chunks.set(key, (c = { near: new Chunk(), far: new Chunk() }));
    return c;
  }

  private wide(): { near: Chunk; far: Chunk } {
    let c = this.chunks.get("wide");
    if (!c) this.chunks.set("wide", (c = { near: new Chunk(), far: new Chunk() }));
    return c;
  }

  private surface(pattern: PatternId, color: string): Material {
    const [layer, meters] = patternTexture(pattern, this.levelId, color);
    return { pattern, layer, meters };
  }

  // Any three.js shape. Patterns are laid on from whichever side each
  // triangle mostly faces, in world meters.
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, paint: Paint): void {
    const hex = typeof paint.color === "string" ? paint.color : `#${this.c.set(paint.color).getHexString()}`;
    const pattern = paint.pattern ?? propPattern(hex);
    const material = this.surface(pattern, hex);
    this.c.set(hex);
    const { r, g: green, b } = this.c;
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const index = g.index;
    const n = index ? index.count : pos.count;
    const grainy = pattern === Pattern.Grain || pattern === Pattern.Bark;
    const run = paint.grain ?? 1;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const face = new THREE.Vector3();
    const { near, far } = this.cell(m.elements[12], m.elements[13], m.elements[14], 0);
    const [toNear, toFar] = [paint.only !== "far", paint.only !== "near"];
    // Corners put already (per direction the pattern is laid on from), so
    // triangles share them. Flat facets don't share.
    const seen = paint.flat ? null : new Int32Array(pos.count * 3).fill(-1);
    const ids: number[] = [];
    const from = [0, 0, 0];
    const mirrored = m.determinant() < 0;
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) {
        const at = (from[k] = index ? index.getX(i + k) : i + k);
        p[k].fromBufferAttribute(pos, at).applyMatrix4(m);
        if (nor) q[k].fromBufferAttribute(nor, at).applyMatrix3(nm).normalize();
      }
      face.crossVectors(e1.subVectors(p[1], p[0]), e2.subVectors(p[2], p[0]));
      if (face.lengthSq() < 1e-14) continue;
      face.normalize();
      if (mirrored) face.negate();
      const ax = Math.abs(face.x);
      const ay = Math.abs(face.y);
      const az = Math.abs(face.z);
      const side = ay > ax && ay > az ? 1 : ax > az ? 0 : 2;
      const upright = grainy && (side === 1 ? run !== 0 : run === 1);
      const out: number[] = [];
      for (let k = 0; k < 3; k++) {
        const v = p[k];
        const w = paint.flat || !nor ? face : q[k];
        const across = side === 0 ? v.z : v.x;
        const along = side === 1 ? v.z : v.y;
        const slot = from[k] * 3 + side;
        let id = seen ? seen[slot] : -1;
        if (id < 0) {
          // (The same in both versions; near and far number their corners apart.)
          id = ids.length;
          for (const c of [near, far]) ids[id + (c === far ? 1 : 0)] = (c === far ? toFar : toNear) ? c.vertex(v.x, v.y, v.z, w.x, w.y, w.z, r, green, b, upright ? along : across, upright ? across : along, material) : 0;
          if (seen) seen[slot] = id;
        }
        out.push(id);
      }
      const [a, bb, c] = mirrored ? [out[0], out[2], out[1]] : out;
      if (toNear) near.tri(ids[a], ids[bb], ids[c]);
      if (toFar) far.tri(ids[a + 1], ids[bb + 1], ids[c + 1]);
    }
    g.dispose();
  }

  // ---- Models made in Blender (models.ts) ----

  // colors: the level's palette, by role ("trim", "roof"). Its shining parts
  // are the GlowBatch's business. inside: it's in a room, so nobody sees it
  // from far off.
  model(m: Model, matrix: THREE.Matrix4, colors: Record<string, string>, inside = false): void {
    const mid = new THREE.Vector3((m.lo[0] + m.hi[0]) / 2, (m.lo[1] + m.hi[1]) / 2, (m.lo[2] + m.hi[2]) / 2).applyMatrix4(matrix);
    const e = matrix.elements;
    const wide = Math.max((m.hi[0] - m.lo[0]) * Math.hypot(e[0], e[2]), (m.hi[2] - m.lo[2]) * Math.hypot(e[8], e[10]));
    const { near, far } = this.cell(mid.x, mid.y, mid.z, wide, inside);
    this.merge(m, matrix, colors, near);
    if (m.far) this.merge(m.far, matrix, colors, far);
  }

  private merge(m: Model, matrix: THREE.Matrix4, colors: Record<string, string>, to: Chunk): void {
    const e = matrix.elements;
    const low = quality() === "low";
    const mats = m.parts.map((p) => {
      const color = colors[p.color] ?? p.color;
      this.c.set(color);
      const photo = this.photos ? realTexture(p.pattern === Pattern.Foliage || p.pattern === Pattern.Leaf ? "leaves*" : p.pattern === Pattern.Bark ? "bark" : undefined) : null;
      return { skip: p.glow || (low && p.fine), r: this.c.r, g: this.c.g, b: this.c.b, m: this.surface(p.pattern, color), photo };
    });
    const nm = new THREE.Matrix3().getNormalMatrix(matrix).elements;
    const flip = matrix.determinant() < 0;
    // Patterns keep their size when a model is stretched, and courses of
    // stone line up with the walls around it.
    const su = Math.hypot(e[0], e[1], e[2]);
    const sv = Math.hypot(e[4], e[5], e[6]);
    const at = new Int32Array(m.n).fill(-1);
    const put = (a: number, p: (typeof mats)[number]): number => {
      const x = m.pos[a * 3];
      const y = m.pos[a * 3 + 1];
      const z = m.pos[a * 3 + 2];
      const i = m.nor[a * 3];
      const j = m.nor[a * 3 + 1];
      const k = m.nor[a * 3 + 2];
      let nx = nm[0] * i + nm[3] * j + nm[6] * k;
      let ny = nm[1] * i + nm[4] * j + nm[7] * k;
      let nz = nm[2] * i + nm[5] * j + nm[8] * k;
      const l = 1 / (Math.hypot(nx, ny, nz) || 1);
      nx *= l;
      ny *= l;
      nz *= l;
      const tone = m.sur[a * 3 + 1] / 127.5;
      const id = to.vertex(
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14],
        nx, ny, nz, p.r * tone, p.g * tone, p.b * tone,
        p.m.pattern === Pattern.Foliage ? m.uv[a * 2] : m.uv[a * 2] * su,
        p.m.pattern === Pattern.Foliage ? m.uv[a * 2 + 1] + e[12] + e[14] : m.uv[a * 2 + 1] * sv + e[13],
        p.m, m.sur[a * 3] / 255,
      );
      // (The old and the modern look have other plants: looks/plantCards.ts.)
      if (p.photo || this.plants) to.photo(id, p.photo?.layer ?? -1, p.photo?.painted ?? false, tone, (m.uv[a * 2] * su) / (p.photo?.meters ?? 1), (-m.uv[a * 2 + 1] * sv) / (p.photo?.meters ?? 1), this.plants ? 2 : 0);
      return id;
    };
    for (let i = 0; i < m.idx.length; i += 3) {
      const [a, b, c] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
      const p = mats[m.sur[a * 3 + 2]];
      if (p.skip) continue;
      if (at[a] < 0) at[a] = put(a, p);
      if (at[b] < 0) at[b] = put(b, p);
      if (at[c] < 0) at[c] = put(c, p);
      if (flip) to.tri(at[a], at[c], at[b]);
      else to.tri(at[a], at[b], at[c]);
    }
  }

  // ---- A whole map of triangles (solidMap.ts) ----

  // soft: ground that thins out over other ground, only in the realistic look
  // (there it's drawn on its own, see-through, instead of what's `hidden`).
  map(m: SolidMap, soft = false): void {
    const drawn = soft ? m.soft : m.drawn;
    if (!drawn) return;
    const { pos, nor, tone, mat, index, alpha } = drawn;
    const hidden = new Set(soft ? [] : m.hidden);
    if (!soft && m.soft?.index.length) (this.soft = new StaticBatch(this.levelId)).map(m, true);
    this.photos = true;
    if (!soft) this.solid = m;
    const paint = m.head.palette.map(([color, pattern, , photo]) => {
      this.c.set(color);
      return { photo: realTexture(photo), r: this.c.r, g: this.c.g, b: this.c.b, m: this.surface(pattern as PatternId, color), grain: pattern === Pattern.Wood || pattern === Pattern.Grain || pattern === Pattern.Bark };
    });
    // How high above the ground a corner of a wall is, just in front of it (for
    // the dirt at the foot of walls).
    const above = (x: number, y: number, z: number, nx: number, nz: number): number => {
      const floor = m.floor(x + nx * 0.25, z + nz * 0.25, y + 0.3);
      return floor === null ? 20 : Math.min(20, Math.max(0, y - floor));
    };
    // Corners already in a chunk, per direction the pattern is laid on from.
    const put = new Map<Chunk, Map<number, number>>();
    // way: how a photo lies on it (see below).
    const corner = (to: Chunk, i: number, side: number, way: number, gone: boolean): number => {
      let seen = put.get(to);
      if (!seen) put.set(to, (seen = new Map()));
      const key = (i * 3 + side) * 2048 + way + (gone ? 1024 : 0);
      const old = seen.get(key);
      if (old !== undefined) return old;
      const [x, y, z] = [pos[i * 3] / 200, pos[i * 3 + 1] / 200, pos[i * 3 + 2] / 200];
      const p = paint[mat[i]];
      const k = tone[i] / 200;
      const across = side === 0 ? z : x;
      const along = side === 1 ? z : y;
      const id = to.vertex(x, y, z, nor[i * 3] / 127, nor[i * 3 + 1] / 127, nor[i * 3 + 2] / 127, p.r * k, p.g * k, p.b * k, p.grain ? along : across, p.grain ? across : along, p.m);
      seen.set(key, id);
      if (p.photo) {
        // On the flat, by the compass. On a wall, along it, whichever way it
        // faces (by sixteenths of a turn, so a round tower's bricks meet up);
        // a roof's rows, along its slope.
        const turn = ((way & 15) * Math.PI) / 8;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const steep = way >> 5;
        const u = way === 16 ? x : z * c - x * s;
        const v = way === 16 ? z : steep ? -(x * c + z * s) / (steep / 20) : y;
        to.photo(id, p.photo.layer, p.photo.painted, k, u / p.photo.meters, -v / p.photo.meters, alpha ? alpha[i] : gone ? 1 : 0, way === 16 ? 0 : above(x, y, z, nor[i * 3] / 127, nor[i * 3 + 2] / 127));
      }
      return id;
    };
    for (let t = 0; t < index.length; t += 3) {
      const at = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      const lo = [0, 1, 2].map((k) => Math.min(pos[at[0] + k], pos[at[1] + k], pos[at[2] + k]) / 200);
      const hi = [0, 1, 2].map((k) => Math.max(pos[at[0] + k], pos[at[1] + k], pos[at[2] + k]) / 200);
      const size = Math.max(hi[0] - lo[0], hi[2] - lo[2]);
      const { near, far } = soft || size > CELL ? this.wide() : this.cell((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, 0);
      const e = (a: number, k: number): number => (pos[at[a] + k] - pos[at[0] + k]) / 200;
      const f = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)];
      const long = Math.hypot(...f) || 1;
      const n = f.map(Math.abs);
      const side = n[1] > n[0] && n[1] > n[2] ? 1 : n[0] > n[2] ? 0 : 2;
      const compass = Math.round((Math.atan2(f[2], f[0]) * 8) / Math.PI) & 15;
      const up = n[1] / long;
      const way = up > 0.97 ? 16 : paint[mat[index[t]]].photo?.laid && up > 0.25 ? compass | (Math.round(up * 20) << 5) : up > 0.7 ? 16 : compass;
      const gone = hidden.has(t / 3);
      near.tri(corner(near, index[t], side, way, gone), corner(near, index[t + 1], side, way, gone), corner(near, index[t + 2], side, way, gone));
      if (!soft && Math.max(size, hi[1] - lo[1]) > 0.3 && Math.hypot(...n) > 0.05) far.tri(corner(far, index[t], side, way, gone), corner(far, index[t + 1], side, way, gone), corner(far, index[t + 2], side, way, gone));
    }
  }

  // ---- Blocks ----

  // Blocks with beveled edges that catch the light. Edges where another block
  // carries the surface on stay sharp, so a wall built from several blocks
  // reads as one wall; and faces nobody can see are left out.
  boxes(boxes: Box[], all: Box[]): void {
    const near = new Neighbors(all);
    for (const b of boxes) {
      const [w, h, d] = b.size;
      // Floors and long walls have few triangles: they share one mesh.
      const cell = Math.max(w, d) > CELL ? this.wide() : this.cell(b.pos[0], b.pos[1], b.pos[2], 0);
      const hidden: (boolean | undefined)[] = []; // (worked out once for both versions)
      this.box(b, near, cell.near, hidden, false);
      if (Math.max(w, h, d) > 0.3) this.box(b, near, cell.far, hidden, true);
    }
  }

  // far: without the bevels.
  private box(box: Box, near: Neighbors, chunk: Chunk, hidden: (boolean | undefined)[], far: boolean): void {
    const [w, h, d] = box.size;
    const half = [w / 2, h / 2, d / 2];
    const min = Math.min(w, h, d);
    const max = Math.max(w, h, d);
    const kind = family(box.color);
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0]))).elements;
    const axis = [[e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]];
    const C = box.pos;
    const bevel = far || min < 0.05 ? 0 : Math.min(kind === "stone" || kind === "rock" ? 0.05 : kind === "wood" ? 0.025 : 0.04, min * 0.16);
    // Which edges to bevel: open[axis the edge runs along][side of the next axis][side of the one after].
    const open: boolean[][][] = [];
    for (let a = 0; a < 3; a++) {
      const p = (a + 1) % 3;
      const q = (a + 2) % 3;
      open[a] = [0, 1].map((i) => [0, 1].map((j) => bevel > 0 && (max < 0.6 || !near.continues(box, axis, half, a, p, i ? 1 : -1, q, j ? 1 : -1))));
    }
    const isOpen = (a: number, s: number, b: number, t: number): boolean => {
      const run = 3 - a - b;
      const p = (run + 1) % 3;
      return p === a ? open[run][s > 0 ? 1 : 0][t > 0 ? 1 : 0] : open[run][t > 0 ? 1 : 0][s > 0 ? 1 : 0];
    };
    const tone = 0.96 + hash(box) * 0.08;
    this.c.set(box.color);
    const [r, g, b] = [this.c.r * tone, this.c.g * tone, this.c.b * tone];
    // Worn edges are paler, but only on things that wear that way.
    const wear = kind === "stone" ? 1.22 : kind === "wood" || kind === "rock" ? 1.15 : kind === "metal" ? 1.25 : 1.04;
    // Where a point on the block (local meters) lies on a face's pattern.
    // Upright blocks share the world's own grid, so neighbors' stones line up.
    const turned = !!box.rot;
    const uvOf = (a: number, l: number[], grain: boolean): [number, number] => {
      const v = turned ? [l[0] + C[0] * 1.7 + C[2], l[1] + C[1], l[2] + C[2] * 1.7 + C[0]] : [l[0] + C[0], l[1] + C[1], l[2] + C[2]];
      if (a === 1) return grain && w < d ? [v[2], v[0]] : [v[0], v[2]];
      const across = a === 0 ? v[2] : v[0];
      // Wood runs along the longer side.
      return grain && h > (a === 0 ? d : w) ? [v[1], across] : [across, v[1]];
    };
    const put = (l: number[], n: number, s: number, uv: [number, number], m: Material, k: number): number =>
      chunk.vertex(
        C[0] + l[0] * axis[0][0] + l[1] * axis[1][0] + l[2] * axis[2][0],
        C[1] + l[0] * axis[0][1] + l[1] * axis[1][1] + l[2] * axis[2][1],
        C[2] + l[0] * axis[0][2] + l[1] * axis[1][2] + l[2] * axis[2][2],
        axis[n][0] * s, axis[n][1] * s, axis[n][2] * s, r * k, g * k, b * k, uv[0], uv[1], m,
      );
    const corners = new Map<string, number>(); // a face's corner as the bevels see it
    for (let a = 0; a < 3; a++) {
      const p = (a + 1) % 3;
      const q = (a + 2) % 3;
      for (const s of [-1, 1]) {
        if ((hidden[a * 2 + (s > 0 ? 1 : 0)] ??= near.hides(box, axis, half, a, s))) continue;
        const [fw, fh] = a === 0 ? [d, h] : a === 1 ? [w, d] : [w, h];
        const turn = a === 1 ? (s as Turn) : 0;
        const pattern = facePattern(box, kind, turn, fw, fh);
        const [layer, meters] = faceTexture(box, kind, turn, fw, fh, this.levelId);
        const m: Material = { pattern, layer, meters };
        const grain = pattern === Pattern.Wood || pattern === Pattern.Grain;
        // The face, drawn in from its beveled edges.
        const at = (i: number, j: number): number[] => {
          const l = [0, 0, 0];
          l[a] = half[a] * s;
          l[p] = i * (half[p] - (isOpen(a, s, p, i) ? bevel : 0));
          l[q] = j * (half[q] - (isOpen(a, s, q, j) ? bevel : 0));
          return l;
        };
        const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
          const l = at(i, j);
          return put(l, a, s, uvOf(a, l, grain), m, 1);
        });
        if (s > 0) {
          chunk.tri(quad[0], quad[1], quad[2]);
          chunk.tri(quad[0], quad[2], quad[3]);
        } else {
          chunk.tri(quad[0], quad[2], quad[1]);
          chunk.tri(quad[0], quad[3], quad[2]);
        }
        if (!bevel) continue;
        // Half of each bevel belongs to this face: from its edge out to the
        // next face's edge, turning from one direction to the other.
        for (const [b2, side] of [[p, -1], [p, 1], [q, -1], [q, 1]] as const) {
          if (a > b2 || !isOpen(a, s, b2, side)) continue;
          const run = 3 - a - b2;
          const strip: number[] = [];
          for (const t of [-1, 1]) {
            const mine = [0, 0, 0];
            mine[a] = half[a] * s;
            mine[b2] = side * (half[b2] - bevel);
            mine[run] = t * (half[run] - (isOpen(a, s, run, t) ? bevel : 0));
            const theirs = [0, 0, 0];
            theirs[a] = s * (half[a] - bevel);
            theirs[b2] = side * half[b2];
            theirs[run] = t * (half[run] - (isOpen(b2, side, run, t) ? bevel : 0));
            const uv = uvOf(a, mine, grain);
            const uv2 = uvOf(a, [theirs[0], theirs[1], theirs[2]], grain);
            const i0 = put(mine, a, s, uv, m, wear);
            const i1 = put(theirs, b2, side, uv2, m, wear);
            strip.push(i0, i1);
            corners.set(`${a}${s}:${b2}${side}:${run}${t}`, i0);
            corners.set(`${b2}${side}:${a}${s}:${run}${t}`, i1);
          }
          // Wind it so it faces outward.
          const right = ((b2 - a + 3) % 3 === 1 ? 1 : -1) * s * side;
          if (right > 0) {
            chunk.tri(strip[0], strip[1], strip[2]);
            chunk.tri(strip[1], strip[3], strip[2]);
          } else {
            chunk.tri(strip[0], strip[2], strip[1]);
            chunk.tri(strip[1], strip[2], strip[3]);
          }
        }
      }
    }
    // The eight corners, where three bevels meet.
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      if (!isOpen(0, x, 1, y) || !isOpen(1, y, 2, z) || !isOpen(0, x, 2, z)) continue;
      const i = corners.get(`0${x}:1${y}:2${z}`);
      const j = corners.get(`1${y}:0${x}:2${z}`) ?? corners.get(`1${y}:2${z}:0${x}`);
      const k = corners.get(`2${z}:1${y}:0${x}`) ?? corners.get(`2${z}:0${x}:1${y}`);
      if (i === undefined || j === undefined || k === undefined) continue;
      if (x * y * z > 0) chunk.tri(i, j, k);
      else chunk.tri(i, k, j);
    }
  }

  // How many corners so far (for tests).
  get vertices(): number {
    let n = 0;
    for (const c of this.chunks.values()) n += c.near.count;
    return n;
  }

  // Two meshes per cell, all with the same material.
  readonly meshes: THREE.Mesh[] = [];
  readonly cells: Cell[] = [];
  private reach = NEAR[quality()];
  build(parent: THREE.Object3D, material: THREE.Material): void {
    this.gather();
    for (const [name, versions] of this.chunks) {
      const cell: Cell = { near: null, far: null, box: new THREE.Box3(), wide: false };
      for (const which of ["near", "far"] as const) {
        const c = versions[which];
        if (!c.count) continue;
        const mesh = new THREE.Mesh(c.geometry(), material);
        mesh.name = `still:${name}${which === "far" ? "~" : ""}`;
        mesh.receiveShadow = true;
        mesh.castShadow = !name.startsWith("inside");
        mesh.matrixAutoUpdate = false;
        mesh.visible = which === "near";
        parent.add(mesh);
        this.meshes.push(mesh);
        cell[which] = mesh;
        cell.box.union(mesh.geometry.boundingBox!);
      }
      cell.wide = Math.max(cell.box.max.x - cell.box.min.x, cell.box.max.z - cell.box.min.z) > CELL * 2.5;
      if (cell.near ?? cell.far) this.cells.push(cell);
    }
    this.chunks.clear();
    if (this.solid) codMapDrawn(this.solid, this.meshes, material, this.soft?.softMeshes(parent) ?? []);
  }

  private softMeshes(parent: THREE.Object3D): THREE.Mesh[] {
    const material = levelMaterial("soft");
    const made = [...this.chunks.values()].filter((c) => c.near.count).map((c) => new THREE.Mesh(c.near.geometry(), material));
    for (const mesh of made) {
      mesh.name = "soft ground";
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = -1; // before anything else see-through
      parent.add(mesh);
    }
    return made;
  }

  // Has the small cells join the neighbor with which they take up the least
  // extra room (indoors with indoors: those cast no shadows).
  private gather(): void {
    type Spot = { key: string; near: Chunk; far: Chunk; inside: boolean; box: THREE.Box3; room: number };
    const size = new THREE.Vector3();
    const both = new THREE.Box3();
    // (A meter around it, so that something flat takes up room too.)
    const room = (b: THREE.Box3): number => (b.getSize(size), (size.x + 1) * (size.y + 1) * (size.z + 1));
    const spots: Spot[] = [];
    for (const [key, { near, far }] of this.chunks) {
      if (key === "wide" || !near.count) continue;
      const box = far.bounds(near.bounds(new THREE.Box3()));
      spots.push({ key, near, far, inside: key.startsWith("inside"), box, room: room(box) });
    }
    const small = spots.filter((s) => s.near.triangles < SMALL).sort((a, b) => a.near.triangles - b.near.triangles);
    for (const s of small) {
      // (It may have been joined by others meanwhile, and be large enough now.)
      if (s.near.triangles >= SMALL) continue;
      let best: Spot | null = null;
      let least = Infinity;
      for (const o of spots) {
        if (o === s || o.inside !== s.inside) continue;
        both.copy(s.box).union(o.box).getSize(size);
        if (size.x > WIDEST[0] || size.y > WIDEST[1] || size.z > WIDEST[2]) continue;
        const extra = room(both) - s.room - o.room;
        if (extra < least) [best, least] = [o, extra];
      }
      if (!best) continue;
      best.near.absorb(s.near);
      best.far.absorb(s.far);
      best.box.union(s.box);
      best.room = room(best.box);
      spots.splice(spots.indexOf(s), 1);
      this.chunks.delete(s.key);
    }
  }

  // Picks each cell's version, by how far off it is, and says which to draw
  // first (drawOrder.ts).
  update(eye: THREE.Vector3): void {
    for (const { near, far, box, wide } of this.cells) {
      const away = box.distanceToPoint(eye);
      const close = away < this.reach + (near?.visible ? 2 : 0);
      if (near) near.visible = close;
      if (far) far.visible = !close;
      // The ground is always near, but mostly behind something: it goes last.
      for (const mesh of [near, far]) if (mesh) mesh.userData.away = wide ? 1000 + away : away;
    }
  }
}

// A stable pseudo-random number for a box (so colors don't change between visits).
function hash(box: Box): number {
  const v = Math.sin(box.pos[0] * 12.9898 + box.pos[1] * 78.233 + box.pos[2] * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

// Which blocks touch, to tell real edges and visible faces from hidden ones.
class Neighbors extends BoxGrid {
  constructor(boxes: Box[]) {
    super(boxes.filter((b) => !b.gate && !b.invisible && !b.glow && Math.max(...b.size) >= 0.4));
  }

  // Does another block carry on past the edge between two faces (p, s) and
  // (q, t), along axis a? Then it isn't really an edge.
  continues(box: Box, axis: number[][], half: number[], a: number, p: number, s: number, q: number, t: number): boolean {
    const eps = 0.03;
    let on = 0;
    for (const k of [-0.86, -0.43, 0, 0.43, 0.86]) {
      const pt = (dp: number, dq: number): [number, number, number] => {
        const l = [0, 0, 0];
        l[a] = half[a] * k;
        l[p] = s * (half[p] + dp);
        l[q] = t * (half[q] + dq);
        return [0, 1, 2].map((i) => box.pos[i] + l[0] * axis[0][i] + l[1] * axis[1][i] + l[2] * axis[2][i]) as [number, number, number];
      };
      if (this.covered(box, ...pt(eps, -eps)) || this.covered(box, ...pt(-eps, eps))) on++;
    }
    return on >= 4;
  }

  // Is a whole face inside one other block (like the bottom of anything
  // standing on the ground)?
  hides(box: Box, axis: number[][], half: number[], a: number, s: number): boolean {
    const eps = 0.02;
    const p = (a + 1) % 3;
    const q = (a + 2) % 3;
    let by: Box[] | null = null;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const l = [0, 0, 0];
      l[a] = s * (half[a] + eps);
      l[p] = i * half[p];
      l[q] = j * half[q];
      const [x, y, z] = [0, 1, 2].map((n) => box.pos[n] + l[0] * axis[0][n] + l[1] * axis[1][n] + l[2] * axis[2][n]);
      const here: Box[] = (by ?? this.at(x, z)).filter((b) => b !== box && this.contains(b, x, y, z));
      if (!here.length) return false;
      by = here;
    }
    return true;
  }
}
