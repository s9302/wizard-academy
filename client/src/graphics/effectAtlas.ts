// The little pictures particles are made of: puffs of smoke, tongues of
// flame, sparks, splinters, scorch marks. Painted by code into one image the
// first time a room opens (a few hundredths of a second), so there's nothing
// to download.
//
//   alpha  how solid it is there
//   red    things that shine: how hot (white in the middle, colored outside)
//          things that don't: noise, eaten away as they fade
//   green  things that shine: that noise
//   green, blue  things that don't: which way the surface faces, for light and shade

import * as THREE from "three";
import { noiseTexture } from "./noiseTexture.ts";

const CELL = 128;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;

// Where each picture is: the first cell, and how many versions there are.
export const PICTURES = {
  glow: [0, 1],
  spark: [1, 1],
  star: [2, 1],
  ring: [3, 1],
  smoke: [4, 4],
  flame: [8, 4],
  shard: [12, 1],
  chip: [13, 2],
  leaf: [15, 1],
  rune: [16, 4],
  flake: [20, 1],
  drop: [21, 1],
  scorch: [22, 1],
  frost: [23, 1],
  crack: [24, 1],
  beam: [25, 1],
  wisp: [26, 2],
  feather: [28, 1],
  shock: [29, 1],
  fire: [30, 2],
} as const satisfies Record<string, readonly [number, number]>;
export type Picture = keyof typeof PICTURES;

type Pixel = [a: number, r: number, g: number, b: number]; // 0..1
type Paint = (x: number, y: number) => Pixel; // -1..1, y up

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const step = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function random(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

let made: THREE.DataTexture | null = null;

export function effectAtlas(): THREE.DataTexture {
  if (made) return made;
  const noiseImage = noiseTexture().image as unknown as { data: Uint8Array; width: number };
  const N = noiseImage.width;
  const bumps = noiseImage.data;
  // Noise between 0 and 1. channel 0: one size of bump; 1: many; 2: thin lines.
  const noise = (u: number, v: number, channel: number): number => {
    const x = (((u % 1) + 1) % 1) * N;
    const y = (((v % 1) + 1) % 1) * N;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const at = (i: number, j: number) => bumps[((j % N) * N + (i % N)) * 4 + channel];
    return ((at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty) / 255;
  };
  const W = CELL * ATLAS_COLS;
  const H = CELL * ATLAS_ROWS;
  const data = new Uint8Array(W * H * 4);
  // (Row 0 of a data texture is at the bottom, so y goes up.)
  const put = (cell: number, i: number, j: number, p: Pixel) => {
    const at = ((Math.floor(cell / ATLAS_COLS) * CELL + j) * W + (cell % ATLAS_COLS) * CELL + i) * 4;
    data[at] = clamp(p[1]) * 255;
    data[at + 1] = clamp(p[2]) * 255;
    data[at + 2] = clamp(p[3]) * 255;
    data[at + 3] = clamp(p[0]) * 255;
  };
  const paint = (cell: number, f: Paint) => {
    for (let j = 0; j < CELL; j++) {
      for (let i = 0; i < CELL; i++) {
        const x = ((i + 0.5) / CELL) * 2 - 1;
        const y = ((j + 0.5) / CELL) * 2 - 1;
        const p = f(x, y);
        // Nothing may touch the edge: it would show up in the next picture.
        p[0] *= 1 - step(0.93, 0.985, Math.max(Math.abs(x), Math.abs(y)));
        put(cell, i, j, p);
      }
    }
  };
  // The same, for bumpy things: `height` is worked out first, and which way
  // it slopes becomes the surface's direction.
  const relief = (cell: number, height: (x: number, y: number) => number, f: (x: number, y: number, h: number) => [a: number, noise: number], steep = 1) => {
    const hs = new Float32Array(CELL * CELL);
    const at = (i: number) => ((i + 0.5) / CELL) * 2 - 1;
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) hs[j * CELL + i] = height(at(i), at(j));
    const h = (i: number, j: number) => hs[Math.min(CELL - 1, Math.max(0, j)) * CELL + Math.min(CELL - 1, Math.max(0, i))];
    for (let j = 0; j < CELL; j++) {
      for (let i = 0; i < CELL; i++) {
        const x = at(i);
        const y = at(j);
        const nx = -((h(i + 2, j) - h(i - 2, j)) * CELL) / 8;
        const ny = -((h(i, j + 2) - h(i, j - 2)) * CELL) / 8;
        const l = Math.hypot(nx * steep, ny * steep, 1);
        const [a, wear] = f(x, y, h(i, j));
        put(cell, i, j, [a * (1 - step(0.93, 0.985, Math.max(Math.abs(x), Math.abs(y)))), wear, ((nx * steep) / l) * 0.5 + 0.5, ((ny * steep) / l) * 0.5 + 0.5]);
      }
    }
  };

  // ---- Things that shine ----

  paint(PICTURES.glow[0], (x, y) => {
    const d = Math.min(1, x * x + y * y);
    return [(1 - d) ** 2, (1 - d) ** 7, 0.5 + 0.5 * (1 - d), 0];
  });
  // Drawn out along y: a hot thread that thins toward both ends.
  paint(PICTURES.spark[0], (x, y) => {
    const along = Math.max(0, 1 - y * y);
    const w = 0.07 + 0.2 * along;
    const a = Math.exp(-((x / w) ** 2) * 2.2) * along ** 1.4;
    return [a, Math.exp(-((x / (w * 0.5)) ** 2) * 2.2) * along ** 2, 1, 0];
  });
  paint(PICTURES.star[0], (x, y) => {
    const d = Math.hypot(x, y);
    const ray = (u: number, v: number) => Math.exp(-Math.abs(u) * (16 + 40 * Math.abs(v))) * Math.max(0, 1 - Math.abs(v)) ** 1.6;
    const s = Math.SQRT1_2;
    const cross = ray(x, y) + ray(y, x) + 0.35 * (ray((x + y) * s, (x - y) * s * 1.6) + ray((x - y) * s, (x + y) * s * 1.6));
    const a = cross + 0.5 * Math.max(0, 1 - d) ** 4;
    return [a, step(0.35, 1.1, a), 1, 0];
  });
  paint(PICTURES.ring[0], (x, y) => {
    const d = Math.hypot(x, y);
    const line = Math.exp(-(((d - 0.84) / 0.035) ** 2));
    const wash = d < 0.84 ? 0.3 * (d / 0.84) ** 5 : 0;
    return [line + wash, line, 0.35 + 0.65 * noise(x * 0.11, y * 0.11, 1), 0];
  });
  // A blast's front: thicker, torn on the inside.
  paint(PICTURES.shock[0], (x, y) => {
    const d = Math.hypot(x, y);
    const n = noise(x * 0.14 + 0.3, y * 0.14, 1);
    const front = step(0.96, 0.84, d) * step(0.38 + n * 0.32, 0.88, d);
    return [front, step(0.7, 0.9, d) * step(0.95, 0.88, d), n, 0];
  });
  for (let v = 0; v < PICTURES.flame[1]; v++) {
    const u0 = v * 0.23 + 0.05;
    const lean = [0.1, -0.16, 0.05, -0.06][v];
    paint(PICTURES.flame[0] + v, (x, y) => {
      const h = (y + 0.94) / 1.86; // 0 at the foot, 1 at the tip
      if (h < 0 || h > 1) return [0, 0, 0, 0];
      const n1 = noise(x * 0.03 + u0, y * 0.045, 1) - 0.5;
      const n2 = noise(x * 0.07 - u0, y * 0.1 + u0, 1) - 0.5;
      const xx = x - lean * h * 1.6 + (n1 * 1.7 + n2 * 0.8) * h;
      const w = 0.6 * step(-0.1, 0.24, h) * (1 - h) ** 0.75;
      const body = 1 - step(0.45, 1, Math.abs(xx) / Math.max(w, 1e-3));
      const lick = noise(x * 0.06 + u0 * 2, y * 0.05 + 0.4, 1);
      const a = body * step(0, 0.16, h) * (1 - step(0.25, 0.85, h) * (1 - step(0.3, 0.62, lick + (1 - h) * 0.5)));
      const inside = 1 - Math.abs(xx) / Math.max(w, 1e-3); // 1 along its middle
      return [a * (0.55 + 0.45 * lick), a * (1.05 - h) * (0.25 + 0.85 * clamp(inside)) * (0.45 + 0.8 * lick), noise(x * 0.09 + u0, y * 0.09, 1), 0];
    });
  }
  // A rolling ball of fire: bright billows, cooler and darker where they fold
  // into each other, torn at the edge.
  for (let v = 0; v < PICTURES.fire[1]; v++) {
    const rnd = random(2203 + v * 71);
    const lumps = Array.from({ length: 13 }, (_, i) => {
      const a = rnd() * Math.PI * 2;
      const d = i < 3 ? rnd() * 0.15 : 0.18 + rnd() * 0.36;
      return [Math.cos(a) * d, Math.sin(a) * d, 0.26 + rnd() * 0.2 + (i < 3 ? 0.14 : 0)];
    });
    const u0 = v * 0.41 + 0.17;
    paint(PICTURES.fire[0] + v, (x, y) => {
      const n1 = noise(x * 0.05 + u0, y * 0.05, 1) - 0.5;
      const n2 = noise(x * 0.05, y * 0.05 + u0, 1) - 0.5;
      const n3 = noise(x * 0.14 - u0, y * 0.14 + 0.2, 1);
      const px = x + n1 * 0.9 + (n3 - 0.5) * 0.18;
      const py = y + n2 * 0.9;
      let h = 0;
      let second = 0;
      for (const [cx, cy, r] of lumps) {
        const k = 1 - ((px - cx) ** 2 + (py - cy) ** 2) / (r * r);
        if (k > h) [h, second] = [k, h];
        else if (k > second) second = k;
      }
      const fold = 1 - step(0.22, 0, h - second) * step(0, 0.4, second); // 0 where two billows meet
      const d = Math.hypot(x, y);
      const a = step(0.05, 0.55, h + (n3 - 0.5) * 0.7) * step(0.96, 0.55, d + (n3 - 0.5) * 0.25);
      const heat = (0.25 + 0.75 * h) * (0.6 + 0.4 * fold) * (0.35 + 1.05 * n3) * (1.12 - 0.5 * d);
      return [a, a * clamp(heat), n3 * 0.65 + h * 0.35, 0];
    });
  }
  // Wisps: a curl of mist or magic, bright along its spine.
  for (let v = 0; v < PICTURES.wisp[1]; v++) {
    paint(PICTURES.wisp[0] + v, (x, y) => {
      const bend = Math.sin(y * 2.6 + v * 1.9) * 0.34 + (noise(0.2 + v * 0.3, y * 0.05, 1) - 0.5) * 0.5;
      const along = Math.max(0, 1 - y * y);
      const w = 0.04 + 0.26 * along * (0.5 + 0.5 * Math.sin(y * 1.7 + 1 + v));
      const n = noise(x * 0.09 + v * 0.4, y * 0.045, 1);
      const a = Math.exp(-(((x - bend) / w) ** 2)) * along * (0.35 + 0.9 * n);
      return [a, a * a, n, 0];
    });
  }
  // Letters nobody can read anymore: strokes between the points of a grid.
  const glyphs: [number, number, number, number][][] = [
    [[-0.3, -0.7, -0.3, 0.7], [-0.3, 0.7, 0.35, 0.25], [0.35, 0.25, -0.3, 0], [-0.3, -0.1, 0.4, -0.7]],
    [[0, -0.75, 0, 0.75], [0, 0.75, 0.42, 0.35], [0, 0.35, 0.42, -0.05], [0, -0.3, -0.4, 0.1]],
    [[-0.4, 0.7, 0.4, -0.7], [0.4, 0.7, -0.4, -0.7], [-0.5, 0, 0.5, 0]],
    [[-0.38, -0.7, -0.38, 0.4], [-0.38, 0.4, 0, 0.75], [0, 0.75, 0.38, 0.4], [0.38, 0.4, 0.38, -0.7], [-0.38, -0.05, 0.38, -0.05]],
  ];
  const toLine = (x: number, y: number, [x1, y1, x2, y2]: [number, number, number, number]): number => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy));
    return Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
  };
  glyphs.forEach((lines, v) =>
    paint(PICTURES.rune[0] + v, (x, y) => {
      const d = Math.min(...lines.map((l) => toLine(x, y, l)));
      const line = step(0.085, 0.045, d);
      return [line + 0.5 * Math.exp(-d * 9), line, 0.5 + 0.5 * noise(x * 0.1, y * 0.1 + v * 0.2, 1), 0];
    }),
  );
  // A straight piece of light, the same all along (lightning is a chain of them).
  paint(PICTURES.beam[0], (x) => [Math.exp(-((x * 3.2) ** 2)) * 0.75 + Math.exp(-((x * 9) ** 2)), Math.exp(-((x * 9) ** 2)), 1, 0]);
  paint(PICTURES.flake[0], (x, y) => {
    const a = Math.atan2(y, x);
    const r = Math.hypot(x, y);
    const sixth = Math.abs((((a / (Math.PI / 3)) % 1) + 1.5) % 1 - 0.5) * (Math.PI / 3); // angle to the nearest arm
    const u = r * Math.cos(sixth); // along that arm
    const v = r * Math.sin(sixth); // and off to its side
    let line = u < 0.9 ? step(0.05, 0.018, v) : 0;
    for (const [at, len] of [[0.32, 0.2], [0.52, 0.24], [0.72, 0.13]]) {
      const t = clamp((v * 0.9 + (u - at) * 0.5) / len);
      line = Math.max(line, step(0.045, 0.016, Math.hypot(u - at - t * len * 0.5, v - t * len * 0.87)));
    }
    return [line + 0.22 * Math.max(0, 1 - r) ** 2, line, 1, 0];
  });

  // ---- Things that take the light ----

  // Smoke: a heap of round puffs with frayed edges.
  for (let v = 0; v < PICTURES.smoke[1]; v++) {
    const rnd = random(811 + v * 97);
    const puffs = Array.from({ length: 15 }, (_, i) => {
      const a = rnd() * Math.PI * 2;
      const d = i < 3 ? rnd() * 0.15 : 0.22 + rnd() * 0.36;
      return [Math.cos(a) * d, Math.sin(a) * d, 0.24 + rnd() * 0.18 + (i < 3 ? 0.14 : 0)];
    });
    const u0 = v * 0.27 + 0.1;
    relief(
      PICTURES.smoke[0] + v,
      (x, y) => {
        const n = noise(x * 0.05 + u0, y * 0.05 - u0, 1) - 0.5;
        const n2 = noise(x * 0.12 - u0, y * 0.12, 1) - 0.5;
        const px = x + n * 0.3;
        const py = y + n2 * 0.22;
        let h = 0;
        for (const [cx, cy, r] of puffs) {
          const k = r * r - (px - cx) ** 2 - (py - cy) ** 2;
          if (k > 0) h = Math.max(h, Math.sqrt(k)) + Math.min(h, Math.sqrt(k)) * 0.12;
        }
        return h + n2 * 0.1;
      },
      (x, y, h) => {
        const n = noise(x * 0.07 + u0, y * 0.07 + 0.5, 1);
        return [step(0.02, 0.34, h + (n - 0.5) * 0.3) * step(0.97, 0.6, Math.hypot(x, y)), n];
      },
      0.9,
    );
  }
  // Flat facets around a few points: broken stone, splinters.
  const facets = (seed: number, sx: number, sy: number) => {
    const rnd = random(seed);
    const planes = Array.from({ length: 7 }, (_, i) => {
      const a = ((i + rnd() * 0.7) / 7) * Math.PI * 2;
      return [Math.cos(a), Math.sin(a), 0.55 + rnd() * 0.3];
    });
    return (x: number, y: number) => {
      let h = 0.5;
      for (const [nx, ny, d] of planes) h = Math.min(h, (d - (nx * x) / sx - (ny * y) / sy) * 1.1);
      return h;
    };
  };
  for (let v = 0; v < PICTURES.chip[1]; v++) relief(PICTURES.chip[0] + v, facets(431 + v * 7, 0.95, v ? 0.6 : 0.9), (_x, _y, h) => [step(0, 0.03, h), 1], 0.8);
  relief(
    PICTURES.shard[0],
    (x, y) => {
      // A long crystal: two faces meeting in a ridge, cut to a point at each end.
      const w = 0.3 * Math.min(1, (0.94 - Math.abs(y)) * (y > 0 ? 1.5 : 3));
      return Math.min(w - Math.abs(x - 0.05) * (x > 0.05 ? 1.2 : 0.85), 0.24);
    },
    (_x, _y, h) => [step(0, 0.025, h), 1],
    1.5,
  );
  relief(
    PICTURES.leaf[0],
    (x, y) => {
      const w = 0.42 * Math.sin(Math.PI * clamp((y + 0.9) / 1.8)) ** 0.8;
      const vein = Math.exp(-((x * 26) ** 2)) + 0.5 * Math.exp(-((Math.sin((y - Math.abs(x) * 0.9) * 16) * 3.2) ** 2)) * step(0, 0.1, Math.abs(x));
      return Math.min(0.25, (w - Math.abs(x)) * 0.9) - vein * 0.02 + Math.abs(x) * 0.12;
    },
    (x, y, h) => [step(0.0, 0.03, h - Math.abs(x) * 0.12 + 0.01) * (Math.abs(y) < 0.9 ? 1 : 0), 1],
    1.4,
  );
  relief(PICTURES.drop[0], (x, y) => Math.sqrt(Math.max(0, 0.72 - x * x - y * y)), (x, y) => {
    const d = Math.hypot(x, y) / 0.85;
    return [step(1, 0.86, d) * (0.45 + 0.55 * step(0.4, 1, d)), 1];
  }, 1.1);
  relief(
    PICTURES.feather[0],
    (x, y) => {
      const mid = y * y * 0.12 - 0.06;
      const w = 0.22 * Math.sin(Math.PI * clamp((y + 0.72) / 1.62)) ** 0.7;
      return Math.max(0, w - Math.abs(x - mid)) * 0.6 + 0.02 * Math.sin((y - Math.abs(x - mid) * 1.4) * 60) + (Math.abs(x - mid) < 0.02 ? 0.06 : 0);
    },
    (x, y) => {
      const mid = y * y * 0.12 - 0.06;
      const w = 0.22 * Math.sin(Math.PI * clamp((y + 0.72) / 1.62)) ** 0.7;
      return [Math.max(step(0, 0.03, w - Math.abs(x - mid)), y < -0.5 && y > -0.92 && Math.abs(x - mid) < 0.018 ? 1 : 0), 1];
    },
  );

  // ---- Marks left on floors and walls ----

  relief(
    PICTURES.scorch[0],
    (x, y) => noise(x * 0.1, y * 0.1 + 0.2, 1) * 0.15,
    (x, y) => {
      const d = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      // Streaks thrown outward from the middle.
      const streak = noise(Math.cos(a) * 0.09 + 0.3, Math.sin(a) * 0.09 + 0.7, 1);
      const n = noise(x * 0.08 + 0.6, y * 0.08, 1);
      const reach = 0.42 + (streak - 0.3) * 0.75;
      return [step(reach + 0.2, reach * 0.35, d) * (0.55 + 0.45 * n), n];
    },
  );
  relief(
    PICTURES.frost[0],
    (x, y) => noise(x * 0.09 + 0.4, y * 0.09, 2) * 0.12 + noise(x * 0.06, y * 0.06, 1) * 0.3,
    (x, y) => {
      const d = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      const vein = noise(x * 0.12 + 0.13, y * 0.12 + 0.57, 2);
      const fern = Math.abs(Math.sin(a * 5 + noise(x * 0.05, y * 0.05, 1) * 7)) ** 5;
      const n = noise(x * 0.07, y * 0.07 + 0.3, 1);
      return [step(0.95, 0.2, d + (n - 0.5) * 0.5) * clamp(0.42 + vein * 0.6 + fern * 0.35), clamp(n * 0.6 + (1 - d) * 0.5)];
    },
  );
  {
    const rnd = random(977);
    const lines: [number, number, number, number][] = [];
    for (let i = 0; i < 9; i++) {
      let a = ((i + rnd() * 0.6) / 9) * Math.PI * 2;
      let x = 0;
      let y = 0;
      const n = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        a += (rnd() - 0.5) * 0.9;
        const l = 0.14 + rnd() * 0.12;
        const nx = x + Math.cos(a) * l;
        const ny = y + Math.sin(a) * l;
        lines.push([x, y, nx, ny]);
        if (rnd() < 0.4) lines.push([nx, ny, nx + Math.cos(a + 0.9) * l * 0.7, ny + Math.sin(a + 0.9) * l * 0.7]);
        x = nx;
        y = ny;
      }
    }
    paint(PICTURES.crack[0], (x, y) => {
      const d = Math.min(...lines.map((l) => toLine(x, y, l)));
      const r = Math.hypot(x, y);
      if (r > 0.95) return [0, 0, 0, 0];
      const w = 0.034 * (1.1 - r);
      const line = step(w, w * 0.35, d);
      return [line + 0.4 * Math.exp(-d * 16) * (1 - r), line, noise(x * 0.1, y * 0.1, 1), 0];
    });
  }

  made = new THREE.DataTexture(data, W, H);
  made.magFilter = THREE.LinearFilter;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = 4;
  made.needsUpdate = true;
  made.userData.shared = true; // every room uses it (screen.ts)
  return made;
}
