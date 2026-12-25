// The country around a map: what you see past its walls. Meadows and woods
// that roll off to mountains, a lake under the academy's cliffs, mesas, a
// sea, snow, lava fields or a floor of clouds, depending on the map.
//
// It's scenery only; nobody can get there. Game-dev note: the land is one
// mesh and its trees four, and the daylight on them is worked out while
// building, so all of it costs the graphics card less than the sky it covers.

import * as THREE from "three";
import type { Box, Level } from "../../../shared/src/levels/types.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { chance } from "../graphics/solid.ts";
import { quality } from "../quality.ts";
import type { Sky } from "../Sky.ts";
import { waterTime } from "./water.ts";

type Land = {
  // Where it lies: level with the map's floor outside its walls ("beside"),
  // under its cliffs ("cliff"), or far below a map that floats ("below").
  lies: "beside" | "cliff" | "below";
  drop: number; // meters down to it (not "beside")
  colors: [low: string, high: string, rock: string];
  hills: number; // meters
  peaks: number;
  snow?: number; // white above this height
  water?: string; // its color...
  waterAt?: number; // ...and how high it stands above the land's own level
  sea?: boolean; // water nearly everywhere
  mesas?: boolean;
  clouds?: boolean; // a floor of clouds instead of land
  embers?: boolean; // glowing cracks
  wood: number; // how much of it is wooded, 0..1
  pines: number; // how many of the trees are pines, 0..1
  leaf: string;
};

const MEADOW: Land = { lies: "beside", drop: 0, colors: ["#6a9a52", "#5f7f4a", "#7d7a80"], hills: 16, peaks: 120, snow: 74, water: "#2f6f93", waterAt: -2.2, wood: 0.5, pines: 0.45, leaf: "#3f7a3c" };
const FOREST: Land = { ...MEADOW, colors: ["#587f45", "#4a6d3c", "#77747a"], wood: 0.95, pines: 0.6, leaf: "#37693a" };
const DESERT: Land = { lies: "beside", drop: 0, colors: ["#bfa676", "#b08f62", "#9a6e4c"], hills: 12, peaks: 64, mesas: true, wood: 0.07, pines: 0, leaf: "#77784a" };
const CANYON: Land = { ...DESERT, colors: ["#c08a5c", "#a9683f", "#9b4f34"], peaks: 84, wood: 0.05 };
const ASH: Land = { lies: "beside", drop: 0, colors: ["#4a434b", "#3b353d", "#2f2a33"], hills: 14, peaks: 120, embers: true, wood: 0.12, pines: 1, leaf: "#2b2a2e" };
const SNOW: Land = { lies: "below", drop: 26, colors: ["#dfe7f0", "#e9eff6", "#6e7486"], hills: 16, peaks: 130, snow: -99, wood: 0.35, pines: 1, leaf: "#3d5a57" };
const SEA: Land = { ...MEADOW, water: "#1f5f7f", waterAt: -1.6, sea: true, peaks: 80, wood: 0.35 };
const CLOUDS: Land = { lies: "below", drop: 9, colors: ["#ffffff", "#ffffff", "#77788a"], hills: 0, peaks: 95, snow: 34, clouds: true, wood: 0, pines: 1, leaf: "#3f6a4a" };
const VALLEY: Land = { ...MEADOW, lies: "below", drop: 46, waterAt: 1.5, wood: 0.6 };
const LAKE: Land = { ...MEADOW, lies: "cliff", drop: 19, colors: ["#5f8a4a", "#567545", "#77747e"], waterAt: 2.4, hills: 22, peaks: 150, snow: 92, wood: 0.8, pines: 0.7, leaf: "#35653c" };

const WHERE: Record<string, Land> = {
  academy: LAKE,
  pit: DESERT, arena: DESERT, quarry: CANYON, canyon: CANYON,
  ziggurat: FOREST, treetops: FOREST, canopy: FOREST, temple: FOREST, graveyard: FOREST, trial9: FOREST,
  forge: ASH, magma: ASH, trial7: ASH, spire: ASH,
  harbor: SEA,
  citadel: CLOUDS, skyspires: CLOUDS, skyrun: CLOUDS,
  trial8: SNOW,
  trial1: VALLEY, trial2: VALLEY, trial3: VALLEY, trial4: VALLEY, trial5: VALLEY, trial6: VALLEY,
};

// ---- Heights ----

const ramp = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Smooth random hills, -1..1 (Perlin's gradient noise).
function bumps(x: number, z: number): number {
  const [i, k] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [x - i, z - k];
  const slope = (a: number, b: number): number => {
    let h = (Math.imul(i + a, 374761393) + Math.imul(k + b, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const turn = (((h ^ (h >>> 16)) >>> 0) / 4294967296) * Math.PI * 2;
    return Math.cos(turn) * (u - a) + Math.sin(turn) * (v - b);
  };
  const [s, t] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  const top = slope(0, 0) + (slope(1, 0) - slope(0, 0)) * s;
  return (top + (slope(0, 1) + (slope(1, 1) - slope(0, 1)) * s - top) * t) * 1.5;
}
function rolling(x: number, z: number, octaves: number): number {
  let [sum, size, k] = [0, 1, 1];
  for (let i = 0; i < octaves; i++) {
    sum += bumps(x * k + i * 17.3, z * k - i * 9.1) * size;
    size *= 0.5;
    k *= 2.03;
  }
  return sum;
}
// Mountain ridges, 0..1: sharp along their tops.
function ridges(x: number, z: number): number {
  let [sum, size, k, carry] = [0, 0.54, 1, 1];
  for (let i = 0; i < 5; i++) {
    const r = 1 - Math.abs(bumps(x * k + i * 31.7, z * k + i * 11.9));
    const v = r * r * carry;
    sum += v * size;
    carry = Math.min(1, v * 1.6);
    size *= 0.5;
    k *= 2.1;
  }
  return sum;
}

type Rect = { x: number; z: number; hx: number; hz: number };

// How high the land is at a spot (from the map's floor), before water fills it.
function landHeight(land: Land, r: Rect, x: number, z: number, shift: number): number {
  const d = Math.hypot(Math.max(0, Math.abs(x - r.x) - r.hx), Math.max(0, Math.abs(z - r.z) - r.hz));
  const [sx, sz] = [x + shift, z - shift * 0.7];
  if (land.clouds) {
    const puffs = 3.4 * rolling(sx / 34, sz / 34, 4) + 7 * ramp(60, 300, d) * rolling(sx / 90, sz / 90, 2);
    const peak = -land.drop - 40 + land.peaks * ramp(120, 300, d) * ridges(sx / 190, sz / 190) * 1.35;
    return Math.max(-land.drop + puffs, peak);
  }
  // Open on some sides, walled in by mountains on others.
  const way = Math.atan2(z - r.z, x - r.x);
  const open = 0.62 + 0.38 * Math.sin(way * 2 + shift) + 0.2 * Math.sin(way * 5 + shift * 3);
  let h = 3 * ramp(4, 36, d) * rolling(sx / 36, sz / 36, 3);
  h += ramp(26, 150, d) * land.hills * (0.5 + 0.9 * rolling(sx / 105, sz / 105, 3));
  if (land.mesas) {
    // Flat-topped rocks: the land rises in steps.
    const m = ramp(38, 120, d) * Math.max(0, rolling(sx / 82, sz / 82, 4) + 0.12) * land.peaks * 1.5;
    const step = 17;
    const f = m / step - Math.floor(m / step);
    h += (Math.floor(m / step) + ramp(0.55, 0.95, f)) * step;
  } else h += ramp(110, 290, d) * land.peaks * ridges(sx / 200, sz / 200) * Math.max(0.12, open);
  if (land.sea) {
    // Water all round, a few islands, a coast far behind.
    const isles = Math.max(0, rolling(sx / 70, sz / 70, 3) - 0.42) * 40 * ramp(24, 70, d);
    h = -5 * ramp(0, 7, d) + isles + ramp(190, 320, d) * (h + 6);
  }
  if (land.lies === "cliff") {
    // Crags down to a lake, and the far shore beyond it.
    const lake = 7 * ramp(8, 26, d) * (1 - ramp(78, 150, d)) * (0.75 + 0.8 * rolling(sx / 60, sz / 60, 2));
    const crag = 1 - ramp(0, 13, d + 3.2 * rolling(sx / 9, sz / 9, 3) * ramp(0, 4, d));
    h = -land.drop + crag * (land.drop - 0.7) + (h - lake) * ramp(9, 40, d);
  } else if (land.lies === "below") h += -land.drop - 6 * ramp(0.1, 0.5, rolling(sx / 130, sz / 130, 2));
  return h;
}

// ---- Drawing ----

const HAZE = /* glsl */ `
uniform vec3 uHorizon, uSun, uSunDir;
// Far things fade into the sky's own color where you're looking.
vec3 hazed(vec3 color, vec3 to) {
  float away = length(to);
  vec3 dir = to / away;
  float s = max(dot(dir, uSunDir), 0.0);
  vec3 air = uHorizon + uSun * pow(s, 6.0) * 0.18;
  return mix(color, air, min(0.84, 1.0 - exp(-pow(away / uFar, 1.35))));
}`;

export function addOutskirts(parent: THREE.Object3D, level: Level, sky: Sky): void {
  const land = WHERE[level.id] ?? (level.id.startsWith("trial") ? VALLEY : MEADOW);
  const q = quality();
  const r = extent(level.boxes, land.lies === "below");
  const shift = [...level.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7); // every map has its own
  const base = r.floor;
  const waterLine = land.water ? base - (land.lies === "beside" ? 0 : land.drop) + (land.waterAt ?? 0) : -Infinity;
  const heights = (x: number, z: number): number => base - (land.lies === "beside" ? 0.12 : 0) + landHeight(land, r, x, z, shift);

  // The sky's light on it all, as the lit materials work it out (it changes
  // where time passes, so the sky's own colors are handed on, not copies).
  // (Ultra's film look brings out bright things: a little less there.)
  const bright = q === "ultra" ? 0.72 : 1;
  const [above, below, sun] = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  const relight = (): void => {
    const l = sky.light;
    above.copy(l.hemi).multiplyScalar((bright * l.hemiIntensity) / Math.PI);
    below.copy(l.ground).multiplyScalar((bright * l.hemiIntensity) / Math.PI);
    sun.copy(l.sun).multiplyScalar((bright * l.sunIntensity) / Math.PI);
  };
  relight();

  const uniforms = {
    uHorizon: { value: sky.horizon },
    uTop: { value: sky.mood.top },
    uSun: { value: sky.glow },
    uSunDir: { value: sky.glowDirection },
    uToLight: { value: sky.sunDirection },
    uAbove: { value: above },
    uBelow: { value: below },
    uLight: { value: sun },
    uFar: sky.haze,
    uDeep: { value: new THREE.Color(land.water ?? "#000") },
    uNoise: { value: noiseTexture() },
    time: waterTime,
  };
  const defines: Record<string, string> = {
    ...(land.water ? { WATER: "" } : {}), ...(land.clouds ? { CLOUDS: "" } : {}), ...(land.embers ? { EMBERS: "" } : {}), ...(q === "low" ? { SIMPLE: "" } : {}),
  };

  // Rings round the map's edge, closer together near it. Over a map that
  // floats, the land goes on underneath.
  const around = q === "low" ? 112 : 208;
  const out = [-0.6, 0.9, 2.2, 3.6, 5.4, 7.6, 10.4, 14, 18.5, 24, 31, 39, 48, 59, 72, 87, 104, 123, 144, 167, 192, 219, 247, 276, 306, 336, 366];
  const rings = land.lies === "below" ? [-1, -0.75, -0.5, -0.25, 0, ...out.slice(3)] : out;
  const n = around * rings.length;
  const pos = new Float32Array(n * 3);
  const deep = new Float32Array(n);
  rings.forEach((d, j) => {
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const edge = 1 / Math.max(Math.abs(c) / r.hx, Math.abs(s) / r.hz);
      const far = land.lies === "below" && d <= 0 ? edge * (1 + d) : edge + d;
      const [x, z] = [r.x + c * far, r.z + s * far];
      const h = heights(x, z);
      const at = j * around + i;
      pos.set([x, Math.max(h, waterLine), z], at * 3);
      deep[at] = h - waterLine;
    }
  });
  const index: number[] = [];
  for (let j = 0; j + 1 < rings.length; j++) {
    for (let i = 0; i < around; i++) {
      const k = (i + 1) % around;
      const [a, b, c, d] = [j * around + i, j * around + k, (j + 1) * around + k, (j + 1) * around + i];
      index.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();

  const [low, high, rock] = land.colors.map((c) => new THREE.Color(c));
  const [snow, sand, wood] = [new THREE.Color("#eef3fa"), new THREE.Color("#b5a47c"), new THREE.Color(land.leaf).multiplyScalar(0.8)];
  const nor = g.getAttribute("normal");
  const col = new Float32Array(n * 3);
  const woods = new Float32Array(n);
  const [v, c] = [new THREE.Vector3(), new THREE.Color()];
  const wooded = (x: number, z: number): number => (land.wood <= 0 ? 0 : ramp(0.62 - land.wood * 0.8, 0.95 - land.wood * 0.8, 0.5 + 0.8 * rolling((x + shift) / 58, (z - shift) / 58, 3)));
  const floorY = base - (land.lies === "beside" ? 0 : land.drop);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(nor, i);
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const up = y - floorY;
    const speckle = bumps(x / 13, z / 13);
    c.copy(low).lerp(high, ramp(4, 34, up + speckle * 6));
    let trees = wooded(x, z) * (1 - ramp(38, 66, up + speckle * 8)) * ramp(0.72, 0.86, v.y);
    if (land.clouds && up < 14) trees = 0;
    else c.lerp(rock, 1 - ramp(0.66, 0.86, v.y + speckle * 0.05));
    if (land.snow !== undefined) c.lerp(snow, ramp(land.snow - 8, land.snow + 10, up + speckle * 9) * ramp(0.42, 0.66, v.y));
    if (land.water) c.lerp(sand, (1 - ramp(0.3, 1.8, deep[i])) * ramp(0.8, 0.95, v.y));
    if (trees > 0 && !land.clouds) c.lerp(wood, trees * 0.82);
    woods[i] = trees;
    for (const [k, key] of (["r", "g", "b"] as const).entries()) col[i * 3 + k] = c[key];
  }
  g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aMore", new THREE.BufferAttribute(new Float32Array([...deep].flatMap((h, i) => [Math.max(-9, Math.min(9, h)), woods[i]])), 2));
  const ground = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      defines,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec2 aMore;
        varying vec3 vColor, vPos;
        varying vec2 vMore; // meters above the water, and how wooded it is
        uniform vec3 uAbove, uBelow, uLight, uToLight;
        void main() {
          vColor = aColor * (mix(uBelow, uAbove, normal.y * 0.5 + 0.5) + uLight * max(0.0, dot(normal, uToLight)));
          vMore = aMore;
          vPos = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uDeep;
        uniform float uFar, time;
        uniform sampler2D uNoise;
        varying vec3 vColor, vPos;
        varying vec2 vMore;
        ${HAZE}
        void main() {
          vec3 to = vPos - cameraPosition;
          vec4 broad = texture2D(uNoise, vPos.xz * 0.0093);
          #ifdef SIMPLE
          vec4 fine = broad;
          #else
          vec4 fine = texture2D(uNoise, (vPos.xz + vPos.y * 0.6) * 0.047);
          #endif
          vec3 c = clamp(vColor, 0.0, 1.5);
          #ifdef CLOUDS
          // Billows: bright on top, blue in the folds.
          float puff = smoothstep(0.25, 0.75, broad.g * 0.55 + fine.g * 0.45);
          c *= mix(vec3(0.6, 0.68, 0.82), vec3(0.99, 0.98, 0.96), puff);
          #else
          // Treetops from afar: dark between the crowns.
          float crowns = smoothstep(0.32, 0.68, fine.g * 0.65 + fine.r * 0.35);
          c *= mix(0.7 + 0.36 * broad.g + 0.24 * fine.g, 0.52 + 0.8 * crowns, vMore.y);
          #endif
          #ifdef EMBERS
          float crack = fine.b * smoothstep(0.5, 0.75, broad.g);
          c += vec3(1.6, 0.42, 0.08) * crack * (0.75 + 0.25 * sin(time * 0.8 + vPos.x * 0.2));
          #endif
          #ifdef WATER
          float wet = 1.0 - smoothstep(-0.12, 0.12, vMore.x + (fine.g - 0.5) * 1.1);
          if (wet > 0.0) {
            vec2 drift = vec2(0.011, 0.006) * time;
            vec2 ripple = texture2D(uNoise, vPos.xz * 0.031 + drift).ga + texture2D(uNoise, vPos.zx * 0.019 - drift).ga - 1.0;
            vec3 dir = normalize(to);
            vec3 n = normalize(vec3(ripple.x * 0.16, 1.0, ripple.y * 0.16));
            vec3 up = reflect(dir, n);
            float glance = 0.03 + 0.97 * pow(1.0 - max(dot(-dir, n), 0.0), 4.0);
            vec3 mirror = mix(uHorizon, uTop, pow(max(up.y, 0.0), 0.55));
            vec3 water = mix(uDeep * (0.35 + 0.65 * uHorizon), mirror, min(0.86, glance));
            water += uSun * pow(max(dot(up, uSunDir), 0.0), 220.0) * 1.4;
            water += 0.25 * uHorizon * smoothstep(-0.7, -0.1, vMore.x) * fine.g; // the shallows
            c = mix(c, water, wet);
          }
          #endif
          gl_FragColor = vec4(hazed(c, to), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  ground.name = "outskirts";
  if (sky.moves) ground.onBeforeRender = relight;
  ground.frustumCulled = false; // it's all around you
  ground.matrixAutoUpdate = false;
  ground.renderOrder = 80; // after everything that may stand in front of it, before the sky
  parent.add(ground);

  // ---- Its trees ----

  const most = q === "low" ? 260 : q === "high" ? 900 : 1500;
  const rand = chance(shift, r.hx, r.hz);
  const spots: { x: number; y: number; z: number; tall: number; pine: boolean; turn: number; tone: number }[] = [];
  for (let tries = 0; land.wood > 0 && tries < most * 9 && spots.length < most; tries++) {
    // More of them near the map, where you can tell.
    const a = rand() * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const edge = land.lies === "below" ? 0 : 1 / Math.max(Math.abs(cos) / r.hx, Math.abs(sin) / r.hz);
    const d = edge + 5 + rand() ** 1.6 * 175;
    const [x, z] = [r.x + cos * d, r.z + sin * d];
    if (rand() > 0.12 * land.wood + wooded(x, z)) continue;
    const y = heights(x, z);
    if (y < waterLine + 0.8 || y - floorY > 52) continue;
    if (Math.abs(heights(x + 1.5, z) - y) > 1.6 || Math.abs(heights(x, z + 1.5) - y) > 1.6) continue; // too steep
    const pine = rand() < land.pines;
    spots.push({ x, y, z, tall: (land.mesas ? 1.6 + rand() * 1.4 : pine ? 8 + rand() * 7 : 6.5 + rand() * 5), pine, turn: rand() * 6.3, tone: rand() });
  }
  if (!spots.length) return;
  const trees = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aAt; // where it stands, and how tall it is
      attribute vec4 aLook; // its color, and its turn
      uniform float time, uFar;
      uniform vec3 uAbove, uBelow, uLight, uToLight;
      varying vec3 vColor;
      ${HAZE}
      void main() {
        float s = sin(aLook.w), c = cos(aLook.w);
        vec3 p = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x);
        vec3 n = vec3(c * normal.x + s * normal.z, normal.y, c * normal.z - s * normal.x);
        p.xz *= 0.86 + 0.28 * fract(aLook.w * 7.0);
        p = p * aAt.w + aAt.xyz;
        p.xz += vec2(0.05, 0.03) * position.y * sin(time * 0.9 + aAt.x * 0.2);
        // Dark inside and underneath, bright at the tips.
        float open = clamp(0.42 + 0.5 * position.y + 0.6 * length(position.xz), 0.0, 1.0);
        vec3 lit = mix(uBelow, uAbove, n.y * 0.5 + 0.5) * open + uLight * max(0.0, dot(n, uToLight) * 0.8 + 0.2) * open;
        vColor = hazed(aLook.rgb * lit, p - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(clamp(vColor, 0.0, 1.5), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const shapes = { pine: pineShape(q === "low" ? 3 : 6), round: roundShape() };
  // In four quarters, so those behind you aren't drawn.
  for (const kind of ["pine", "round"] as const) {
    for (let quarter = 0; quarter < 4; quarter++) {
      const here = spots.filter((t) => t.pine === (kind === "pine") && (t.x > r.x ? 1 : 0) + (t.z > r.z ? 2 : 0) === quarter);
      if (!here.length) continue;
      const shape = shapes[kind];
      const bunch = new THREE.InstancedBufferGeometry();
      bunch.index = shape.index;
      for (const name of ["position", "normal"]) bunch.setAttribute(name, shape.getAttribute(name));
      const leaf = new THREE.Color();
      bunch.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(here.flatMap((t) => [t.x, t.y - 0.3, t.z, t.tall])), 4));
      bunch.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(here.flatMap((t) => {
        leaf.set(land.leaf).offsetHSL((t.tone - 0.5) * 0.05, 0, (t.tone - 0.5) * 0.07);
        return [leaf.r, leaf.g, leaf.b, t.turn];
      })), 4));
      bunch.instanceCount = here.length;
      const box = new THREE.Box3().setFromPoints(here.flatMap((t) => [new THREE.Vector3(t.x - 4, t.y, t.z - 4), new THREE.Vector3(t.x + 4, t.y + t.tall, t.z + 4)]));
      bunch.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      bunch.boundingBox = box;
      const mesh = new THREE.Mesh(bunch, trees);
      mesh.name = `outskirts:${kind}`;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 79;
      parent.add(mesh);
    }
  }
}

// The map's outline and floor. floats: all of it, not just its ground.
function extent(boxes: Box[], floats: boolean): Rect & { floor: number } {
  const real = boxes.filter((b) => !b.invisible && !b.part);
  const big = floats ? real : [real.reduce((a, b) => (!b.rot && b.size[0] * b.size[2] > a.size[0] * a.size[2] ? b : a))];
  // (Ground made of several pieces, like the academy's.)
  const floor = big[0].pos[1] + big[0].size[1] / 2;
  const of = floats ? real : real.filter((b) => !b.rot && b.size[0] * b.size[2] > 60 && Math.abs(b.pos[1] + b.size[1] / 2 - floor) < 1.5);
  const side = (a: 0 | 2, s: 1 | -1): number => s * Math.max(...of.map((b) => s * b.pos[a] + b.size[a] / 2));
  const [x0, x1, z0, z1] = [side(0, -1), side(0, 1), side(2, -1), side(2, 1)];
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, floor: floats ? Math.min(...real.map((b) => b.pos[1] - b.size[1] / 2)) : floor };
}

// A fir from afar, 1 unit tall: ragged skirts of branches over each other.
function pineShape(tiers: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const points = 9;
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers;
    const y = 0.1 + 0.8 * k;
    const wide = 0.25 * (1 - k) ** 0.85 + 0.025;
    const top = y + 0.12 + 0.2 * (1 - k * 0.4);
    const first = pos.length / 3;
    pos.push(0, Math.min(1, top), 0);
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * Math.PI * 2 + t * 0.9;
      const r = wide * (i % 2 ? 0.66 : 1);
      pos.push(Math.cos(a) * r, y + (i % 2 ? 0.035 : -0.02), Math.sin(a) * r);
    }
    for (let i = 0; i < points * 2; i++) idx.push(first, first + 1 + ((i + 1) % (points * 2)), first + 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A leafy tree from afar, 1 unit tall: a few round clumps on a stem.
function roundShape(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const clumps = [[0, 0.66, 0, 0.33], [0.2, 0.52, 0.08, 0.24], [-0.17, 0.5, 0.13, 0.23], [0.02, 0.5, -0.2, 0.24]];
  const v = new THREE.Vector3();
  for (const [i, [x, y, z, r]] of clumps.entries()) {
    const ball = new THREE.IcosahedronGeometry(1, i ? 0 : 1); // (20 or 80 triangles)
    const p = ball.getAttribute("position");
    const first = pos.length / 3;
    for (let c = 0; c < p.count; c++) {
      v.fromBufferAttribute(p, c);
      const k = r * (1 + 0.24 * bumps(v.x * 2.4 + x * 20, v.z * 2.4 + v.y * 3.1 + z * 20));
      pos.push(x + v.x * k, y + v.y * k * 0.92, z + v.z * k);
      nor.push(v.x, v.y, v.z);
      idx.push(first + c);
    }
    ball.dispose();
  }
  const stem = pos.length / 3;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    for (const [r, y] of [[0.035, 0], [0.02, 0.45]]) {
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      nor.push(Math.cos(a), 0, Math.sin(a));
    }
  }
  for (let i = 0; i < 5; i++) {
    const [a, b] = [stem + i * 2, stem + ((i + 1) % 5) * 2];
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
