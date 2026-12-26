// Works out how light fills a level, once, when it loads.
//
// Game-dev note: a real light in three.js costs every pixel on screen, even
// pixels it doesn't reach, and it shines through walls. The academy has
// dozens of torches, lamps, windows and portals. So instead of asking the
// graphics card to add them all up 60 times a second, this works out ahead
// of time how much light reaches each spot of a coarse 3D grid (a cell is
// about a meter), walls and all. Every surface then just looks itself up in
// that grid (worldLight.ts): any number of lamps for the price of two
// texture lookups.
//
// Each grid cell stores:
// - the light arriving from lamps, plus one bounce of lamp and sunlight off
//   the floors and walls around it (so a red carpet warms its corner);
// - how much of the sky it can see (rooms are dim, corners darken);
// - the main direction that light comes from, and whether the sun shines there.
//
// Where the sun moves (Sky.ts), its part is worked out again every few
// seconds. That's cheap: what each ray hits doesn't change, so it's remembered
// (prepareLight), and only the adding up is redone (lightFrom).
//
// It runs in a background thread (bakeLight.worker.ts), so the game doesn't
// stutter while it works. No three.js in here: just arrays and math.

export type SunLight = {
  toSun: [number, number, number];
  sunLight: [number, number, number];
  skyLight: [number, number, number];
};

export type BakeJob = SunLight & {
  id: number;
  keep?: boolean; // the sun moves here: SunJobs will follow
  // Per box: center xyz, half size xyz, rotation quaternion xyzw, palette index.
  boxes: Float32Array;
  palette: Float32Array; // r g b (linear) per color
  // A map of other shapes (solidMap.ts). Its convex solids: where each one's planes
  // start, those planes, the box around it, how thin it is, its color. And its
  // land: triangles (nine numbers each), and their colors.
  solid?: { at: Uint32Array; planes: Float32Array; bounds: Float32Array; thin: Float32Array; kind: Uint8Array; land: Float32Array; landKind: Uint8Array };
  // Per light: position xyz, color x intensity rgb, reach in meters.
  lights: Float32Array;
  min: [number, number, number];
  max: [number, number, number];
  cells: number; // about how many grid cells to use
  blocks: number; // ...and how many little solid-or-empty blocks to run rays through
};

// The level of the last BakeJob, with the sun somewhere else.
export type SunJob = SunLight & { id: number; of: number };

export type BakeResult = {
  id: number;
  size: [number, number, number];
  min: [number, number, number];
  cell: number;
  light: Uint16Array; // half floats: light rgb, sky seen
  from: Uint8Array; // direction xyz (0..255 = -1..1), sun
};

export const BOX_STRIDE = 11;
export const LIGHT_STRIDE = 7;
const RAYS = 44; // looked along from each cell

export const bakeLight = (job: BakeJob): BakeResult => ({ ...prepareLight(job)(job), id: job.id });

// Everything that doesn't depend on where the sun is. Returns what works out
// the rest.
export function prepareLight(job: BakeJob): (light: SunLight) => Omit<BakeResult, "id"> {
  const span = [0, 1, 2].map((a) => job.max[a] - job.min[a]);
  const volume = span[0] * span[1] * span[2];
  const cell = Math.min(2.2, Math.max(0.8, Math.cbrt(volume / job.cells)));
  const [NX, NY, NZ] = span.map((s) => Math.max(2, Math.ceil(s / cell)));
  const solid = fillSolid(job, Math.max(0.36, Math.cbrt(volume / job.blocks)));
  const { march, s: fine } = solid;
  const N = NX * NY * NZ;
  const valid = new Uint8Array(N);
  // Most of a castle's grid is thin air, where light hardly changes from one
  // cell to the next: far from anything solid only one cell in eight is worked
  // out, and the ones between are filled in from those.
  const between = new Uint8Array(N);
  const lamps = new Float32Array(N * 3);
  const lampDir = new Float32Array(N * 3); // sum of (brightness x direction)
  const lampWeight = new Float32Array(N); // sum of brightness
  const [ox, oy, oz] = job.min;
  const luminance = (r: number, g: number, b: number) => r * 0.2126 + g * 0.7152 + b * 0.0722;
  const at = (i: number, j: number, k: number) => i + NX * (j + NY * k);
  let open = 0; // how many cells are worked out

  // First: which cells matter, and what each lamp gives them.
  for (let k = 0; k < NZ; k++) {
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const c = at(i, j, k);
        const x = (i + 0.5) * cell;
        const y = (j + 0.5) * cell;
        const z = (k + 0.5) * cell;
        const room = solid.room(x, y, z);
        if (room === 0) continue;
        if ((i & 1 || j & 1 || k & 1) && room > cell * 4 && i < NX - 1 && j < NY - 1 && k < NZ - 1) {
          between[c] = 1;
          continue;
        }
        valid[c] = 1;
        open++;
      }
    }
  }
  for (let l = 0; l < job.lights.length; l += LIGHT_STRIDE) {
    const lx = job.lights[l] - ox;
    const ly = job.lights[l + 1] - oy;
    const lz = job.lights[l + 2] - oz;
    const [r, g, b] = [job.lights[l + 3], job.lights[l + 4], job.lights[l + 5]];
    const reach = job.lights[l + 6];
    const lum = luminance(r, g, b);
    const range = (v: number, n: number): [number, number] => [Math.max(0, Math.floor((v - reach) / cell)), Math.min(n - 1, Math.floor((v + reach) / cell))];
    const [i0, i1] = range(lx, NX);
    const [j0, j1] = range(ly, NY);
    const [k0, k1] = range(lz, NZ);
    for (let k = k0; k <= k1; k++) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const c = at(i, j, k);
          if (!valid[c]) continue;
          const x = (i + 0.5) * cell;
          const y = (j + 0.5) * cell;
          const z = (k + 0.5) * cell;
          const dx = lx - x;
          const dy = ly - y;
          const dz = lz - z;
          const d = Math.hypot(dx, dy, dz);
          if (d >= reach) continue;
          // The same falloff three.js uses for its point lights.
          const win = 1 - (d / reach) ** 4;
          const e = (win * win) / Math.max(d * d, 1.4);
          if (e * lum < 0.004) continue;
          // Lamps sit on or in things: don't count the last bit of the way.
          if (d > 1.1 && march(x, y, z, dx / d, dy / d, dz / d, d - 0.9) >= 0) continue;
          lamps[c * 3] += r * e;
          lamps[c * 3 + 1] += g * e;
          lamps[c * 3 + 2] += b * e;
          const w = lum * e;
          const inv = d > 0.01 ? w / d : 0;
          lampDir[c * 3] += dx * inv;
          lampDir[c * 3 + 1] += dy * inv;
          lampDir[c * 3 + 2] += dz * inv;
          lampWeight[c] += w;
        }
      }
    }
  }

  // Then: look around from every cell. A ray that gets away saw the sky; one
  // that hits something picks up the light that thing reflects.
  // (Neighboring cells look in slightly different directions, or every wall
  // would cast the same few streaks.)
  const looks = Array.from({ length: 16 }, (_, q) => sphere(RAYS, q * 2.4));
  const skyTotal = looks[0].reduce((t, r) => t + skyWeight(r[1]), 0);
  const sky = new Float32Array(N);
  const hits = new Int32Array(open * RAYS); // per ray: the cell it lands in x 256 + the color there; -1: nothing
  let ray = 0;
  const perRay = (2 * Math.PI) / RAYS;
  for (let k = 0; k < NZ; k++) {
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const c = at(i, j, k);
        if (!valid[c]) continue;
        const x = (i + 0.5) * cell;
        const y = (j + 0.5) * cell;
        const z = (k + 0.5) * cell;
        let seen = 0;
        const rays = looks[(i * 7 + j * 11 + k * 5) & 15];
        for (let q = 0; q < RAYS; q++) {
          const [rx, ry, rz] = rays[q];
          hits[ray++] = -1;
          const hit = march(x, y, z, rx, ry, rz, 140);
          if (hit < 0) {
            if (hit === -1) seen += skyWeight(ry); // out of the level: open sky
            continue;
          }
          const color = solid.kind[hit] - 1;
          if (color < 0) continue;
          // The grid cell just in front of what was hit.
          const t = Math.max(0, solid.travelled() - fine * 1.2);
          const hi = Math.min(NX - 1, Math.max(0, Math.floor((x + rx * t) / cell)));
          const hj = Math.min(NY - 1, Math.max(0, Math.floor((y + ry * t) / cell)));
          const hk = Math.min(NZ - 1, Math.max(0, Math.floor((z + rz * t) / cell)));
          hits[ray - 1] = at(hi, hj, hk) * 256 + color;
        }
        sky[c] = seen / skyTotal;
      }
    }
  }

  const worked = valid.slice();
  const openSky = sky.slice();
  let sun: Float32Array | null = null;
  let last = job.toSun;

  // Then, for wherever the sun is: which cells it reaches, and the light that
  // bounces around.
  return (now) => {
    const [sx, sy, sz] = now.toSun;
    const fresh = new Float32Array(N);
    valid.set(worked);
    sky.set(openSky);
    const direct = lamps.slice();
    const dir = lampDir.slice();
    const weight = lampWeight.slice();
    const bounce = new Float32Array(N * 3);
    for (let k = 0, c = 0; k < NZ; k++) {
      for (let j = 0; j < NY; j++) {
        for (let i = 0; i < NX; i++, c++) {
          if (!worked[c]) continue;
          const x = (i + 0.5) * cell;
          const y = (j + 0.5) * cell;
          const z = (k + 0.5) * cell;
          // Four spots across the cell, so the edge of a shadow is soft.
          let lit = 0;
          for (let q = 0; q < 4; q++) {
            const qx = x + (q & 1 ? 0.25 : -0.25) * cell;
            const qz = z + (q & 2 ? 0.25 : -0.25) * cell;
            if (solid.inside(qx, y, qz)) lit += 0.12;
            else if (march(qx, y, qz, sx, sy, sz, 1e9) < 0) lit += 0.25;
          }
          fresh[c] = Math.min(1, lit);
        }
      }
    }
    // A sun that crept along: its light creeps too, instead of jumping from
    // cell to cell. (The moon taking over from the sun is no creeping.)
    if (sun && sx * last[0] + sy * last[1] + sz * last[2] > 0.985) for (let c = 0; c < N; c++) fresh[c] = sun[c] + (fresh[c] - sun[c]) * 0.4;
    sun = fresh.slice();
    last = now.toSun;
    shine(now, fresh, direct, dir, weight, bounce);
    return finish(fresh, direct, dir, weight, bounce);
  };

  // One bounce: what each ray hit sends back the light that falls on it.
  function shine(now: SunLight, sun: Float32Array, direct: Float32Array, dir: Float32Array, weight: Float32Array, bounce: Float32Array): void {
    let ray = 0;
    for (let k = 0, c = 0; k < NZ; k++) {
      for (let j = 0; j < NY; j++) {
        for (let i = 0; i < NX; i++, c++) {
          if (!worked[c]) continue;
          const rays = looks[(i * 7 + j * 11 + k * 5) & 15];
          for (let q = 0; q < RAYS; q++) {
            const hit = hits[ray++];
            if (hit < 0) continue;
            const h = hit >> 8;
            const color = hit & 255;
            const lit = sun[h] * 0.6;
            let sum = 0;
            for (let a = 0; a < 3; a++) {
              const arriving = now.sunLight[a] * lit + direct[h * 3 + a] * 0.5 + now.skyLight[a] * 0.12 * (lit > 0 ? 1 : 0);
              const v = (arriving * job.palette[color * 3 + a] * perRay) / Math.PI;
              bounce[c * 3 + a] += v;
              sum += v * (a === 1 ? 0.7152 : a === 0 ? 0.2126 : 0.0722);
            }
            const [rx, ry, rz] = rays[q];
            dir[c * 3] += rx * sum;
            dir[c * 3 + 1] += ry * sum;
            dir[c * 3 + 2] += rz * sum;
            weight[c] += sum;
          }
        }
      }
    }
  }

  function finish(sun: Float32Array, direct: Float32Array, dir: Float32Array, weight: Float32Array, bounce: Float32Array): Omit<BakeResult, "id"> {
    // The cells between: from the worked-out ones around them.
    for (let k = 0, c = 0; k < NZ; k++) {
      for (let j = 0; j < NY; j++) {
        for (let i = 0; i < NX; i++, c++) {
          if (!between[c]) continue;
          let n = 0;
          for (let q = 0; q < 8; q++) {
            if ((q & 1 && !(i & 1)) || (q & 2 && !(j & 1)) || (q & 4 && !(k & 1))) continue;
            const o = at((i & ~1) + (q & 1 ? 2 : 0), (j & ~1) + (q & 2 ? 2 : 0), (k & ~1) + (q & 4 ? 2 : 0));
            if (!valid[o] || between[o]) continue;
            n++;
            sun[c] += sun[o];
            sky[c] += sky[o];
            weight[c] += weight[o];
            for (let a = 0; a < 3; a++) {
              direct[c * 3 + a] += direct[o * 3 + a];
              bounce[c * 3 + a] += bounce[o * 3 + a];
              dir[c * 3 + a] += dir[o * 3 + a];
            }
          }
          if (!n) continue;
          sun[c] /= n;
          sky[c] /= n;
          weight[c] /= n;
          for (let a = 0; a < 3; a++) {
            direct[c * 3 + a] /= n;
            bounce[c * 3 + a] /= n;
            dir[c * 3 + a] /= n;
          }
        }
      }
    }
    for (let c = 0; c < N; c++) if (between[c]) valid[c] = 1;

    // Smooth out the graininess of looking in only so many directions. Walls
    // aren't crossed: cells inside them don't count.
    smooth(sky, 1);
    smooth(bounce, 3);
    function smooth(values: Float32Array, n: number): void {
      const was = values.slice();
      for (let k = 0; k < NZ; k++) {
        for (let j = 0; j < NY; j++) {
          for (let i = 0; i < NX; i++) {
            const c = at(i, j, k);
            if (!valid[c]) continue;
            for (let a = 0; a < n; a++) {
              let sum = was[c * n + a] * 3;
              let of = 3;
              const add = (o: number, inside: boolean) => {
                if (!inside || !valid[o]) return;
                sum += was[o * n + a];
                of++;
              };
              add(c - 1, i > 0);
              add(c + 1, i < NX - 1);
              add(c - NX, j > 0);
              add(c + NX, j < NY - 1);
              add(c - NX * NY, k > 0);
              add(c + NX * NY, k < NZ - 1);
              values[c * n + a] = sum / of;
            }
          }
        }
      }
    }

    // Cells inside walls get their neighbors' values, so surfaces next to them
    // don't blend toward black.
    for (let pass = 0; pass < 2; pass++) {
      const was = valid.slice();
      for (let k = 0; k < NZ; k++) {
        for (let j = 0; j < NY; j++) {
          for (let i = 0; i < NX; i++) {
            const c = at(i, j, k);
            if (was[c]) continue;
            let n = 0;
            const add = (o: number) => {
              if (!was[o]) return;
              n++;
              sun[c] += sun[o];
              sky[c] += sky[o];
              weight[c] += weight[o];
              for (let a = 0; a < 3; a++) {
                direct[c * 3 + a] += direct[o * 3 + a];
                bounce[c * 3 + a] += bounce[o * 3 + a];
                dir[c * 3 + a] += dir[o * 3 + a];
              }
            };
            if (i > 0) add(c - 1);
            if (i < NX - 1) add(c + 1);
            if (j > 0) add(c - NX);
            if (j < NY - 1) add(c + NX);
            if (k > 0) add(c - NX * NY);
            if (k < NZ - 1) add(c + NX * NY);
            if (!n) continue;
            valid[c] = 1;
            sun[c] /= n;
            sky[c] /= n;
            weight[c] /= n;
            for (let a = 0; a < 3; a++) {
              direct[c * 3 + a] /= n;
              bounce[c * 3 + a] /= n;
              dir[c * 3 + a] /= n;
            }
          }
        }
      }
    }

    const light = new Uint16Array(N * 4);
    const from = new Uint8Array(N * 4);
    for (let c = 0; c < N; c++) {
      for (let a = 0; a < 3; a++) {
        light[c * 4 + a] = toHalf(direct[c * 3 + a] + bounce[c * 3 + a]);
        from[c * 4 + a] = Math.round(((weight[c] > 0 ? dir[c * 3 + a] / weight[c] : 0) * 0.5 + 0.5) * 255);
      }
      light[c * 4 + 3] = toHalf(sky[c]);
      from[c * 4 + 3] = Math.round(sun[c] * 255);
    }
    return { size: [NX, NY, NZ], min: [ox, oy, oz], cell, light, from };
  }
}

const skyWeight = (up: number) => (up > 0 ? 0.35 + 0.65 * up : 0);

// n directions spread evenly over a sphere (a sunflower's spiral).
function sphere(n: number, turn: number): [number, number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * i + 1) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963 + turn;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
}

// The level as a fine grid of solid and empty cells, and a way to run a ray
// through it. Each empty cell knows how far the nearest solid one is, so a
// ray through open air takes big steps.
function fillSolid(job: BakeJob, s: number) {
  const nx = Math.max(1, Math.ceil((job.max[0] - job.min[0]) / s));
  const ny = Math.max(1, Math.ceil((job.max[1] - job.min[1]) / s));
  const nz = Math.max(1, Math.ceil((job.max[2] - job.min[2]) / s));
  const kind = new Uint8Array(nx * ny * nz); // palette index + 1; 0: empty
  const b = job.boxes;
  for (let o = 0; o < b.length; o += BOX_STRIDE) {
    const c = [b[o] - job.min[0], b[o + 1] - job.min[1], b[o + 2] - job.min[2]];
    const h = [b[o + 3], b[o + 4], b[o + 5]];
    const [qx, qy, qz, qw] = [b[o + 6], b[o + 7], b[o + 8], b[o + 9]];
    const color = b[o + 10] + 1;
    const turned = Math.abs(qw) < 0.9999;
    // The box's own axes in the world, and the box around it.
    const axes = [
      [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qz * qw), 2 * (qx * qz - qy * qw)],
      [2 * (qx * qy - qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qx * qw)],
      [2 * (qx * qz + qy * qw), 2 * (qy * qz - qx * qw), 1 - 2 * (qx * qx + qy * qy)],
    ];
    const lo = [0, 0, 0];
    const hi = [0, 0, 0];
    const n = [nx, ny, nz];
    for (let a = 0; a < 3; a++) {
      const reach = turned ? Math.abs(axes[0][a]) * h[0] + Math.abs(axes[1][a]) * h[1] + Math.abs(axes[2][a]) * h[2] : h[a];
      lo[a] = Math.ceil((c[a] - reach) / s - 0.5);
      hi[a] = Math.floor((c[a] + reach) / s - 0.5);
      // Thinner than a cell: still one cell thick, or light would leak through.
      if (hi[a] < lo[a]) lo[a] = hi[a] = Math.floor(c[a] / s);
      lo[a] = Math.max(0, lo[a]);
      hi[a] = Math.min(n[a] - 1, hi[a]);
    }
    // Small things (books, candles, table legs) don't block light.
    if (Math.max(h[0], h[1], h[2]) < 0.35) continue;
    for (let k = lo[2]; k <= hi[2]; k++) {
      for (let j = lo[1]; j <= hi[1]; j++) {
        const row = nx * (j + ny * k);
        for (let i = lo[0]; i <= hi[0]; i++) {
          if (turned) {
            const p = [(i + 0.5) * s - c[0], (j + 0.5) * s - c[1], (k + 0.5) * s - c[2]];
            let inside = true;
            for (let a = 0; a < 3 && inside; a++) inside = Math.abs(p[0] * axes[a][0] + p[1] * axes[a][1] + p[2] * axes[a][2]) <= Math.max(h[a], s * 0.6);
            if (!inside) continue;
          }
          kind[row + i] = color;
        }
      }
    }
  }
  if (job.solid) fillMap(job.solid);
  function fillMap(m: NonNullable<BakeJob["solid"]>): void {
    const n = [nx, ny, nz];
    // The land first, and the earth under it.
    for (let t = 0; t < m.landKind.length; t++) {
      const v = m.land.subarray(t * 9, t * 9 + 9);
      const side = (a: number, b: number): number => Math.hypot(v[a * 3] - v[b * 3], v[a * 3 + 1] - v[b * 3 + 1], v[a * 3 + 2] - v[b * 3 + 2]);
      const steps = Math.min(400, Math.ceil(Math.max(side(0, 1), side(1, 2), side(2, 0)) / (s * 0.7)) + 1);
      for (let i = 0; i <= steps; i++) {
        for (let k = 0; i + k <= steps; k++) {
          const [p, q] = [i / steps, k / steps];
          const c = [0, 1, 2].map((a) => Math.floor((v[a] * (1 - p - q) + v[3 + a] * p + v[6 + a] * q - job.min[a]) / s));
          if (c.some((x, a) => x < 0 || x >= n[a])) continue;
          for (let d = 0; d < 3 && c[1] - d >= 0; d++) kind[c[0] + nx * (c[1] - d + ny * c[2])] = m.landKind[t] + 1;
        }
      }
    }
    for (let h = 0; h < m.kind.length; h++) {
      const b = m.bounds.subarray(h * 6, h * 6 + 6);
      if (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < 0.7) continue;
      const grow = Math.max(0, (s * 1.05 - m.thin[h]) / 2);
      const lo = [0, 1, 2].map((a) => Math.max(0, Math.ceil((b[a] - grow - job.min[a]) / s - 0.5)));
      const hi = [0, 1, 2].map((a) => Math.min(n[a] - 1, Math.floor((b[a + 3] + grow - job.min[a]) / s - 0.5)));
      for (let k = lo[2]; k <= hi[2]; k++) {
        const z = (k + 0.5) * s + job.min[2];
        for (let j = lo[1]; j <= hi[1]; j++) {
          const y = (j + 0.5) * s + job.min[1];
          for (let i = lo[0]; i <= hi[0]; i++) {
            const x = (i + 0.5) * s + job.min[0];
            let inside = true;
            for (let p = m.at[h] * 4; inside && p < m.at[h + 1] * 4; p += 4) inside = m.planes[p] * x + m.planes[p + 1] * y + m.planes[p + 2] * z - m.planes[p + 3] <= grow;
            if (inside) kind[i + nx * (j + ny * k)] = m.kind[h] + 1;
          }
        }
      }
    }
  }
  // Steps to the nearest solid cell (counting along the axes), up to 250.
  const gap = new Uint8Array(kind.length);
  for (let c = 0; c < gap.length; c++) gap[c] = kind[c] ? 0 : 250;
  const sweep = (stride: number, count: number, starts: (f: (start: number) => void) => void) =>
    starts((start) => {
      for (let q = 1, c = start + stride; q < count; q++, c += stride) if (gap[c] > gap[c - stride] + 1) gap[c] = gap[c - stride] + 1;
      for (let q = count - 2, c = start + stride * (count - 2); q >= 0; q--, c -= stride) if (gap[c] > gap[c + stride] + 1) gap[c] = gap[c + stride] + 1;
    });
  sweep(1, nx, (f) => {
    for (let r = 0; r < ny * nz; r++) f(r * nx);
  });
  sweep(nx, ny, (f) => {
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) f(k * nx * ny + i);
  });
  sweep(nx * ny, nz, (f) => {
    for (let r = 0; r < nx * ny; r++) f(r);
  });

  let went = 0;
  const inv = 1 / s;
  // From a point (meters from the grid's corner) along a unit direction:
  // the solid cell hit, -1 for out of the level, -2 for nothing within `max`.
  const march = (x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number): number => {
    let t = 0;
    const far = max * inv;
    x *= inv;
    y *= inv;
    z *= inv;
    for (let step = 0; step < 160; step++) {
      const px = x + dx * t;
      const py = y + dy * t;
      const pz = z + dz * t;
      if (px < 0 || py < 0 || pz < 0 || px >= nx || py >= ny || pz >= nz) return -1;
      const c = (px | 0) + nx * ((py | 0) + ny * (pz | 0));
      const g = gap[c];
      if (g === 0) {
        went = t * s;
        return c;
      }
      t += g > 4 ? (g - 3) * 0.577 : 0.55;
      if (t > far) return -2;
    }
    return -2;
  };
  const inside = (x: number, y: number, z: number) => {
    const i = (x * inv) | 0;
    const j = (y * inv) | 0;
    const k = (z * inv) | 0;
    return i < nx && j < ny && k < nz && kind[i + nx * (j + ny * k)] > 0;
  };
  // How far the nearest solid thing is (at most; 0: inside one), in meters.
  const room = (x: number, y: number, z: number) => {
    const i = (x * inv) | 0;
    const j = (y * inv) | 0;
    const k = (z * inv) | 0;
    return i < nx && j < ny && k < nz ? gap[i + nx * (j + ny * k)] * s : 1e9;
  };
  return { kind, s, march, inside, room, travelled: () => went };
}

// A number as a 16-bit float (what the texture stores).
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
function toHalf(v: number): number {
  f32[0] = Math.min(65000, Math.max(0, v));
  const x = u32[0];
  const e = ((x >> 23) & 0xff) - 112;
  if (e <= 0) return 0;
  return (e << 10) | ((x >> 13) & 0x3ff);
}
