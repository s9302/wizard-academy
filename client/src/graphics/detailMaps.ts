// Ultra's surface maps, made from noise when the game starts (no downloads).
//
// One tiling 512 px layer per surface pattern (see Pattern in surface.ts).
// Each is first drawn as a height map (how far the surface sticks out at
// every point) by layering noise, then turned into what the lighting needs:
//
//   red, green  normal map: which way the surface leans, sideways and up
//   blue        roughness: rough spots scatter light, smooth ones glint
//   alpha       ambient occlusion: pits get less light from the sky
//
// Being real textures (not math in the shader), they get mipmaps, so distant
// walls blur smoothly instead of shimmering.

import * as THREE from "three";

const SIZE = 512;
export const DETAIL_METERS = 2; // one tile covers this much wall

// The same "random" number every time for a grid point (0..1).
function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth noise (0..1) over the tile, fx by fy bumps across it. The grid wraps
// around, so the tile's edges meet.
function noise(u: number, v: number, fx: number, fy: number, seed: number): number {
  const x = u * fx;
  const y = v * fy;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const xa = x0 % fx;
  const xb = (x0 + 1) % fx;
  const ya = y0 % fy;
  const yb = (y0 + 1) % fy;
  const top = hash(xa, ya, seed) * (1 - sx) + hash(xb, ya, seed) * sx;
  const bottom = hash(xa, yb, seed) * (1 - sx) + hash(xb, yb, seed) * sx;
  return top * (1 - sy) + bottom * sy;
}

// Several sizes of noise on top of each other, each half as strong.
function fbm(u: number, v: number, fx: number, fy: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(u, v, fx << i, fy << i, seed + i);
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}

// Distance to the nearest of a grid of scattered points (0 = on one).
function cells(u: number, v: number, f: number, seed: number): number {
  const x = u * f;
  const y = v * f;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let best = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = (xi + i + f) % f;
      const cy = (yi + j + f) % f;
      const dx = xi + i + hash(cx, cy, seed) - x;
      const dy = yi + j + hash(cx, cy, seed + 1) - y;
      best = Math.min(best, dx * dx + dy * dy);
    }
  }
  return Math.sqrt(best);
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// height(u, v) is 0..1; relief is how many meters that spans; rough is how
// rough the surface is on average, and roughVary how much its low spots add.
type Recipe = { height: (u: number, v: number) => number; relief: number; rough: number; roughVary: number };

// Chiseled stone: broad unevenness, grain, chips where a second noise peaks,
// and a few small pits (most of the scattered points are skipped).
const chiseled = (seed: number, chips: number) => (u: number, v: number) => {
  const chip = smooth(0.6, 0.72, fbm(u, v, 9, 9, 4, seed + 10));
  const pit = (1 - smooth(0.04, 0.16, cells(u, v, 22, seed + 20))) * smooth(0.6, 0.8, noise(u, v, 7, 7, seed + 30));
  return 0.3 + 0.7 * fbm(u, v, 5, 5, 7, seed) - chips * (0.24 * chip + 0.06 * pit);
};

// In the order of Pattern's numbers.
const RECIPES: Recipe[] = [
  { height: (u, v) => fbm(u, v, 8, 8, 5, 11), relief: 0.014, rough: 0.78, roughVary: 0.25 }, // plain: plaster
  { height: (u, v) => 0.5 * fbm(u, v, 5, 5, 3, 21) + 0.5 * fbm(u, v, 64, 40, 3, 27), relief: 0.05, rough: 0.94, roughVary: 0.1 }, // grass
  { height: chiseled(31, 1), relief: 0.034, rough: 0.8, roughVary: 0.4 }, // cut stone
  { height: (u, v) => 0.7 * fbm(u, v, 3, 60, 3, 41) + 0.3 * fbm(u, v, 4, 6, 3, 47), relief: 0.012, rough: 0.62, roughVary: 0.45 }, // wood: noise stretched along the boards
  { height: (u, v) => 0.6 * fbm(u, v, 5, 5, 4, 51) + 0.4 * fbm(u, v, 90, 90, 2, 57), relief: 0.03, rough: 0.94, roughVary: 0.1 }, // sand
  { height: chiseled(61, 0.5), relief: 0.02, rough: 0.56, roughVary: 0.6 }, // floor slabs: walked smooth
  { height: (u, v) => fbm(u, v, 24, 6, 4, 71), relief: 0.014, rough: 0.58, roughVary: 0.45 }, // slate shingles
];

function drawLayer(r: Recipe, out: Uint8Array, offset: number): void {
  const n = SIZE;
  const h = new Float32Array(n * n);
  let mean = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) mean += h[y * n + x] = r.height(x / n, y / n);
  }
  mean /= n * n;
  const slope = (r.relief * n) / DETAIL_METERS / 2; // height step between neighbors -> steepness
  const at = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * slope;
      const dy = (at(x, y + 1) - at(x, y - 1)) * slope;
      const len = Math.hypot(dx, dy, 1);
      const here = at(x, y);
      // Lower than what's around it: in a pit, so less sky reaches it.
      let around = 0;
      for (const d of [3, 8]) around += at(x + d, y) + at(x - d, y) + at(x, y + d) + at(x, y - d);
      const pit = Math.max(0, around / 8 - here);
      const i = offset + (y * n + x) * 4;
      out[i] = 127.5 - (dx / len) * 127.5;
      out[i + 1] = 127.5 - (dy / len) * 127.5;
      out[i + 2] = 255 * Math.min(1, Math.max(0.2, r.rough + (mean - here) * r.roughVary));
      out[i + 3] = 255 * Math.max(0.35, 1 - pit * 3);
    }
  }
}

let maps: THREE.DataArrayTexture | null = null;

// Made the first time Ultra needs it (a fraction of a second), then kept.
export function detailMaps(): THREE.DataArrayTexture {
  if (maps) return maps;
  const data = new Uint8Array(SIZE * SIZE * 4 * RECIPES.length);
  RECIPES.forEach((r, i) => drawLayer(r, data, i * SIZE * SIZE * 4));
  maps = new THREE.DataArrayTexture(data, SIZE, SIZE, RECIPES.length);
  maps.wrapS = maps.wrapT = THREE.RepeatWrapping;
  maps.magFilter = THREE.LinearFilter;
  maps.minFilter = THREE.LinearMipmapLinearFilter;
  maps.generateMipmaps = true;
  maps.anisotropy = 8;
  maps.needsUpdate = true;
  maps.userData.shared = true; // every room uses them (screen.ts)
  return maps;
}
