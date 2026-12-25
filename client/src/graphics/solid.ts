// Shapes made to measure, to dress up a level's plain blocks (levels/dress.ts):
// moldings, beams, planks, rough rock. Things that are always the same size
// are modeled in Blender instead (see models/).
//
// A Solid collects flat or curved faces, then hands them over as one three.js
// geometry. Everything is in meters, y up.

import * as THREE from "three";

export type P2 = readonly [number, number]; // on the ground plan: x, z
export type P3 = readonly [number, number, number];
// A molding's cross-section, from the bottom up: how far it stands out, how high.
export type Profile = readonly (readonly [out: number, high: number])[];

export class Solid {
  private pos: number[] = [];
  private nor: number[] = [];
  private idx: number[] = [];

  get empty(): boolean {
    return this.idx.length === 0;
  }

  // A flat face, its corners counterclockwise as you look at it.
  face(...c: P3[]): this {
    const [a, b, d] = [c[0], c[1], c[c.length - 1]];
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return this;
    [nx, ny, nz] = [nx / l, ny / l, nz / l];
    const first = this.pos.length / 3;
    for (const p of c) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
    }
    for (let i = 2; i < c.length; i++) this.idx.push(first, first + i - 1, first + i);
    return this;
  }

  // A beam, plank or stone. bevel: what's taken off its edges. skip: faces
  // nobody will see, for example "-y" (their edges stay sharp).
  block(lo: P3, hi: P3, bevel = 0, skip = ""): this {
    const names = ["x", "y", "z"];
    const hidden = (a: number, s: number): boolean => skip.includes((s > 0 ? "+" : "-") + names[a]);
    const mid = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2);
    const half = [0, 1, 2].map((i) => (hi[i] - lo[i]) / 2);
    const cut = Math.min(bevel, half[0] * 0.8, half[1] * 0.8, half[2] * 0.8);
    // A face's corner: in from the edges that are beveled.
    const at = (a: number, s: number, p: number, i: number, q: number, j: number): P3 => {
      const v = [0, 0, 0];
      v[a] = mid[a] + s * half[a];
      v[p] = mid[p] + i * (half[p] - (hidden(p, i) ? 0 : cut));
      v[q] = mid[q] + j * (half[q] - (hidden(q, j) ? 0 : cut));
      return v as unknown as P3;
    };
    for (let a = 0; a < 3; a++) {
      const p = (a + 1) % 3;
      const q = (a + 2) % 3;
      for (const s of [-1, 1]) {
        if (hidden(a, s)) continue;
        const c = [at(a, s, p, -1, q, -1), at(a, s, p, 1, q, -1), at(a, s, p, 1, q, 1), at(a, s, p, -1, q, 1)];
        this.face(...(s > 0 ? c : [c[0], c[3], c[2], c[1]]));
        if (!cut) continue;
        // Its edge with the next face round.
        for (const t of [-1, 1]) {
          if (hidden(p, t)) continue;
          const mine = [at(a, s, p, t, q, -1), at(a, s, p, t, q, 1)];
          const theirs = [at(p, t, q, -1, a, s), at(p, t, q, 1, a, s)];
          const c2 = [mine[0], theirs[0], theirs[1], mine[1]];
          this.face(...(s * t > 0 ? c2 : [c2[0], c2[3], c2[2], c2[1]]));
        }
      }
    }
    if (cut) {
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
        if (hidden(0, x) || hidden(1, y) || hidden(2, z)) continue;
        const c = [at(0, x, 1, y, 2, z), at(1, y, 2, z, 0, x), at(2, z, 0, x, 1, y)];
        this.face(...(x * y * z > 0 ? c : [c[0], c[2], c[1]]));
      }
    }
    return this;
  }

  // A square beam from a to b, at any slant. side: a direction across it.
  bar(a: P3, b: P3, wide: number, thick: number, side: P3): this {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const up = [(d[1] * side[2] - d[2] * side[1]) / l, (d[2] * side[0] - d[0] * side[2]) / l, (d[0] * side[1] - d[1] * side[0]) / l];
    const at = (p: P3, i: number, k: number): P3 => [0, 1, 2].map((q) => p[q] + (up[q] * i * wide) / 2 + (side[q] * k * thick) / 2) as unknown as P3;
    const ring = (p: P3): P3[] => [at(p, -1, -1), at(p, 1, -1), at(p, 1, 1), at(p, -1, 1)];
    const [A, B] = [ring(a), ring(b)];
    for (let i = 0; i < 4; i++) this.face(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]);
    return this.face(...B).face(...A.reverse());
  }

  // A molding along a straight wall from a to b; the wall's outside is on
  // your right hand as you look... from b to a. y: what the profile's heights
  // are measured from. mitered: this end meets another molding round an
  // outside corner; otherwise it's closed off flat.
  molding(a: P2, b: P2, y: number, profile: Profile, miterA = false, miterB = false): this {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-3) return this;
    const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const [ox, oz] = [-dz, dx];
    const A = profile.map(([o, h]): P3 => [a[0] + ox * o - (miterA ? dx * o : 0), y + h, a[1] + oz * o - (miterA ? dz * o : 0)]);
    const B = profile.map(([o, h]): P3 => [b[0] + ox * o + (miterB ? dx * o : 0), y + h, b[1] + oz * o + (miterB ? dz * o : 0)]);
    for (let i = 0; i + 1 < profile.length; i++) this.face(A[i], B[i], B[i + 1], A[i + 1]);
    if (!miterA) this.face(...A);
    if (!miterB) this.face(...[...B].reverse());
    return this;
  }

  // Turns a profile round a closed, convex outline (going the same way as
  // molding() does), and closes it at the top. For columns and turrets.
  column(outline: readonly P2[], y: number, profile: Profile, cap = true): this {
    const n = outline.length;
    // Which way each corner moves when the sides move out by 1.
    const out = outline.map((p, i) => {
      const q = outline[(i + n - 1) % n];
      const r = outline[(i + 1) % n];
      const side = (a: P2, b: P2) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      };
      const [u, v] = [side(q, p), side(p, r)];
      const k = 1 / (1 + u[0] * v[0] + u[1] * v[1]);
      return [(u[0] + v[0]) * k, (u[1] + v[1]) * k];
    });
    const rings = profile.map(([o, h]) => outline.map((p, i): P3 => [p[0] + out[i][0] * o, y + h, p[1] + out[i][1] * o]));
    for (let j = 0; j + 1 < rings.length; j++) {
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        this.face(rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]);
      }
    }
    if (cap) this.face(...rings[rings.length - 1]);
    return this;
  }

  // A grid of points with soft shading, for things nobody cut to shape.
  // at(i, k): the corner in column i, row k; wound so that columns run right
  // and rows run up as you look at it. closed: the last column is the first
  // again (the shading goes all the way round without a seam).
  sheet(cols: number, rows: number, at: (i: number, k: number) => P3, closed = false): this {
    const first = this.pos.length / 3;
    const p: P3[] = [];
    for (let k = 0; k <= rows; k++) for (let i = 0; i <= cols; i++) p.push(at(i, k));
    const n = p.map(() => [0, 0, 0]);
    const w = cols + 1;
    const tri = (a: number, b: number, c: number) => {
      const [A, B, C] = [p[a], p[b], p[c]];
      const [ux, uy, uz] = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      const [vx, vy, vz] = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const v of [a, b, c]) for (let q = 0; q < 3; q++) n[v][q] += f[q];
      this.idx.push(first + a, first + b, first + c);
    };
    for (let k = 0; k < rows; k++) {
      for (let i = 0; i < cols; i++) {
        const a = k * w + i;
        // (Split each cell along alternating diagonals: no visible grain.)
        if ((i + k) % 2) {
          tri(a, a + 1, a + w);
          tri(a + 1, a + w + 1, a + w);
        } else {
          tri(a, a + 1, a + w + 1);
          tri(a, a + w + 1, a + w);
        }
      }
    }
    for (let k = 0; closed && k <= rows; k++) {
      const [a, b] = [n[k * w], n[k * w + cols]];
      for (let q = 0; q < 3; q++) a[q] = b[q] = a[q] + b[q];
    }
    p.forEach((v, i) => {
      const l = Math.hypot(...(n[i] as [number, number, number])) || 1;
      this.pos.push(v[0], v[1], v[2]);
      this.nor.push(n[i][0] / l, n[i][1] / l, n[i][2] / l);
    });
    return this;
  }

  // Shapes added since mark() can be bent afterwards, corner by corner.
  mark(): number {
    return this.pos.length;
  }
  bend(from: number, to: (p: P3) => P3): this {
    for (let i = from; i < this.pos.length; i += 3) {
      const p = to([this.pos[i], this.pos[i + 1], this.pos[i + 2]]);
      for (let k = 0; k < 3; k++) this.pos[i + k] = p[k];
    }
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setIndex(this.idx);
    return g;
  }
}

// Repeatable random numbers from a place: the same block always comes out the same.
export function chance(...seed: number[]): () => number {
  let s = 1;
  for (const v of seed) s = (Math.imul(s ^ Math.round(v * 64), 2654435761) ^ (s >>> 13)) >>> 0;
  s = (s % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
