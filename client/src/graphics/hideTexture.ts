// Scales, fur, wrinkles and pores, drawn once into a small repeating image
// for the monsters' skins (beast.ts), the way noiseTexture.ts does it for
// stone and wood.
//
//   red    scales, 13 across the tile: high in the middle, low where they meet
//   green  fur: strands running up the tile
//   blue   wrinkled hide: high, with a net of thin creases
//   alpha  pores: high, with small pits

import * as THREE from "three";

const SIZE = 256;

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// How far each spot is from the border between two cells, `n` cells across
// (0 on it, about 1 in the middle of one). tall: how much longer than wide
// they are.
function cells(n: number, m: number, seed: number, shake: number): Float32Array {
  const next = random(seed);
  const at = Array.from({ length: n * m }, () => [0.5 + (next() - 0.5) * shake, 0.5 + (next() - 0.5) * shake]);
  const out = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    const fy = (y / SIZE) * m;
    const row = Math.floor(fy);
    for (let x = 0; x < SIZE; x++) {
      const fx = (x / SIZE) * n;
      const column = Math.floor(fx);
      let [best, second] = [9, 9];
      for (let j = row - 1; j <= row + 1; j++) {
        // (Every other row starts half a cell later, like roof slates.)
        for (let i = column - 1; i <= column + 1; i++) {
          const p = at[((j + m) % m) * n + ((i + n) % n)];
          const d = Math.hypot(i + p[0] - fx, j + p[1] - fy);
          if (d < best) [best, second] = [d, best];
          else if (d < second) second = d;
        }
      }
      out[y * SIZE + x] = second - best;
    }
  }
  return out;
}

// Smooth noise, n bumps across and m up the tile, added to `out`.
function noise(out: Float32Array, n: number, m: number, seed: number, amount: number): void {
  const next = random(seed);
  const grid = Float32Array.from({ length: n * m }, () => next());
  for (let y = 0; y < SIZE; y++) {
    const fy = (y / SIZE) * m;
    const y0 = Math.floor(fy);
    const ty = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
    for (let x = 0; x < SIZE; x++) {
      const fx = (x / SIZE) * n;
      const x0 = Math.floor(fx);
      const tx = (fx - x0) ** 2 * (3 - 2 * (fx - x0));
      const a = (y0 % m) * n;
      const b = ((y0 + 1) % m) * n;
      const x1 = (x0 + 1) % n;
      const top = grid[a + x0] + (grid[a + x1] - grid[a + x0]) * tx;
      out[y * SIZE + x] += amount * (top + (grid[b + x0] + (grid[b + x1] - grid[b + x0]) * tx - top) * ty);
    }
  }
}

let made: THREE.DataTexture | null = null;

export function hideTexture(): THREE.DataTexture {
  if (made) return made;
  const layer = (...parts: [number, number, number, number][]) => {
    const out = new Float32Array(SIZE * SIZE);
    for (const p of parts) noise(out, ...p);
    return out;
  };
  const scale = cells(13, 13, 77, 0.55);
  const crease = cells(17, 17, 191, 0.95);
  const bend = layer([12, 12, 55, 1]);
  const fur = layer([128, 9, 401, 0.4], [64, 6, 409, 0.35], [24, 5, 419, 0.25]);
  const pits = layer([96, 96, 503, 0.6], [48, 48, 509, 0.4]);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const byte = (x: number) => Math.min(1, Math.max(0, x)) * 255;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const s = Math.min(1, scale[i] * 2.6);
    data[i * 4] = byte(1 - (1 - s) ** 2.2);
    data[i * 4 + 1] = byte((fur[i] - 0.5) * 1.9 + 0.5);
    data[i * 4 + 2] = byte(Math.min(1, crease[i] * 3.4) * 0.8 + bend[i] * 0.2);
    data[i * 4 + 3] = byte(1 - Math.max(0, pits[i] - 0.62) * 4.2);
  }
  made = new THREE.DataTexture(data, SIZE, SIZE);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = THREE.LinearFilter;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = 4;
  made.needsUpdate = true;
  made.userData.shared = true; // every room uses it (screen.ts)
  return made;
}
