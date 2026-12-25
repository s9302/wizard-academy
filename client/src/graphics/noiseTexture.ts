// Random-looking bumps, drawn once into a small repeating image. The surface
// shaders look them up instead of working them out for every pixel, which is
// several times cheaper; and being an image, it blurs with distance instead
// of shimmering.
//
//   red    smooth noise, 64 bumps across the tile
//   green  four sizes of noise on top of each other ("fbm"), from 32 across
//   blue   thin wandering lines (cracks, veins)
//   alpha  fine grain

import * as THREE from "three";

const SIZE = 512;

function lattice(n: number, seed: number): Float32Array {
  const out = new Float32Array(n * n);
  let s = seed;
  for (let i = 0; i < out.length; i++) out[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  return out;
}

// Smooth noise with `n` bumps across the tile, added to `out` times `amount`.
function addNoise(out: Float32Array, n: number, seed: number, amount: number): void {
  const grid = lattice(n, seed);
  const step = n / SIZE;
  for (let y = 0; y < SIZE; y++) {
    const fy = y * step;
    const y0 = Math.floor(fy);
    let ty = fy - y0;
    ty = ty * ty * (3 - 2 * ty);
    const a = (y0 % n) * n;
    const b = ((y0 + 1) % n) * n;
    for (let x = 0; x < SIZE; x++) {
      const fx = x * step;
      const x0 = Math.floor(fx);
      let tx = fx - x0;
      tx = tx * tx * (3 - 2 * tx);
      const x1 = (x0 + 1) % n;
      const top = grid[a + x0] + (grid[a + x1] - grid[a + x0]) * tx;
      const bottom = grid[b + x0] + (grid[b + x1] - grid[b + x0]) * tx;
      out[y * SIZE + x] += (top + (bottom - top) * ty) * amount;
    }
  }
}

let made: THREE.DataTexture | null = null;

export function noiseTexture(): THREE.DataTexture {
  if (made) return made;
  const layer = (parts: [number, number, number][]) => {
    const out = new Float32Array(SIZE * SIZE);
    for (const [n, seed, amount] of parts) addNoise(out, n, seed, amount);
    return out;
  };
  const one = layer([[64, 101, 1]]);
  const fbm = layer([[32, 211, 0.533], [64, 223, 0.267], [128, 227, 0.133], [256, 229, 0.067]]);
  const wander = layer([[16, 307, 0.6], [32, 311, 0.28], [64, 313, 0.12]]);
  const grain = layer([[256, 401, 0.6], [128, 409, 0.4]]);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    data[i * 4] = one[i] * 255;
    data[i * 4 + 1] = Math.min(1, Math.max(0, (fbm[i] - 0.5) * 1.35 + 0.5)) * 255;
    // Where the wandering noise crosses its middle: a thin line.
    data[i * 4 + 2] = Math.max(0, 1 - Math.abs(wander[i] - 0.5) * 38) * 255;
    data[i * 4 + 3] = grain[i] * 255;
  }
  made = new THREE.DataTexture(data, SIZE, SIZE);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = THREE.LinearFilter;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.needsUpdate = true;
  made.userData.shared = true; // every room uses it (screen.ts)
  return made;
}
