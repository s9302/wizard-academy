// The country around a map: what you see past its walls. Meadows and woods
// that roll off to mountains, a lake under the academy's cliffs, mesas, a
// sea, snow, lava fields or a floor of clouds, depending on the map.
//
// It's scenery only; nobody can get there, but for the lake below the castle:
// where that is, this leaves a hole, and draws its shores and its bed instead, as
// finely as you'll see them from up close (Mere.ts does the water). Game-dev note: the land is one
// mesh and its trees four, and the daylight on them is worked out while
// building, so all of it costs the graphics card less than the sky it covers.

import * as THREE from "three";
import type { Level } from "../../../shared/src/levels/types.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { chance } from "../graphics/solid.ts";
import { quality } from "../quality.ts";
import type { Sky } from "../Sky.ts";
import { type Bed, bedIndex, bedOf, bumps, floorOf, hillOf, lieOf, ramp, rolling } from "./landforms.ts";
import { underWater, waterTime } from "./water.ts";

// ---- Drawing ----

export const HAZE = /* glsl */ `
uniform vec3 uHorizon, uSun, uSunDir;
// Far things fade into the sky's own color where you're looking.
vec3 hazed(vec3 color, vec3 to) {
  float away = length(to);
  vec3 dir = to / away;
  float s = max(dot(dir, uSunDir), 0.0);
  vec3 air = uHorizon + uSun * pow(s, 6.0) * 0.18;
  return mix(color, air, min(0.84, 1.0 - exp(-pow(away / uFar, 1.35))));
}`;

// What everything out there shares: the sky's colors and light, and the time.
export type Country = Record<string, THREE.IUniform>;

export function addOutskirts(parent: THREE.Object3D, level: Level, sky: Sky): Country {
  const { land, r, base, shift, waterLine, height: heights } = lieOf(level);
  const q = quality();
  const mere = level.mere?.built ? undefined : level.mere; // (an arena's is inside its walls)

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
    uHole: { value: new THREE.Vector4(...(mere?.area ?? [0, 0, 0, 0])) },
    uWood: { value: new THREE.Vector4(...(level.wood?.area ?? [0, 0, 0, 0])) },
    uHill: { value: new THREE.Vector4(...(level.knoll?.area ?? [0, 0, 0, 0])) },
    time: waterTime,
    uUnder: underWater,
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
      // (Where you can get to the lake, water is a sheet of its own: see below.)
      pos.set([x, mere ? h : Math.max(h, waterLine), z], at * 3);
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
  const [v, c] = [new THREE.Vector3(), new THREE.Color()];
  const wooded = (x: number, z: number): number => (land.wood <= 0 ? 0 : ramp(0.62 - land.wood * 0.8, 0.95 - land.wood * 0.8, 0.5 + 0.8 * rolling((x + shift) / 58, (z - shift) / 58, 3)));
  const floorY = base - (land.lies === "beside" ? 0 : land.drop);
  // What color each corner is, how far above the water, and how wooded.
  const paint = (g: THREE.BufferGeometry, pos: Float32Array, deep: Float32Array): void => {
  const n = deep.length;
  const nor = g.getAttribute("normal");
  const col = new Float32Array(n * 3);
  const woods = new Float32Array(n);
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
  };
  paint(g, pos, deep);
  const material = (defines: Record<string, string>): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      uniforms: "FINE" in defines ? { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms } : uniforms,
      defines,
      fog: "FINE" in defines,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec2 aMore;
        varying vec3 vColor, vPos;
        varying vec2 vMore; // meters above the water, and how wooded it is
        uniform vec3 uAbove, uBelow, uLight, uToLight;
        #ifdef FINE
        #include <fog_pars_vertex>
        varying vec3 vNormal;
        #endif
        void main() {
          vColor = aColor * (mix(uBelow, uAbove, normal.y * 0.5 + 0.5) + uLight * max(0.0, dot(normal, uToLight)));
          vMore = aMore;
          vPos = position;
          vec4 mvPosition = viewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #ifdef FINE
          vNormal = normal;
          #include <fog_vertex>
          #endif
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uDeep;
        uniform float uFar, time;
        uniform sampler2D uNoise;
        varying vec3 vColor, vPos;
        varying vec2 vMore;
        ${HAZE}
        #ifdef FINE
        #include <fog_pars_fragment>
        uniform vec4 uUnder;
        varying vec3 vNormal;
        #endif
        #ifdef HOLE
        uniform vec4 uHole, uWood, uHill;
        bool within(vec4 r) { return vPos.x > r.x && vPos.x < r.y && vPos.z > r.z && vPos.z < r.w; }
        #endif
        void main() {
          #ifdef HOLE
          if (within(uHole) || within(uWood)) discard;
          #ifndef FLAT
          if (within(uHill)) discard; // (the lake goes on round its foot)
          #endif
          #endif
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
          #ifdef FINE
          {
            // Up close: grains and pebbles, and layers in bare rock.
            float near = 1.0 / (1.0 + 0.0012 * dot(to, to));
            float steep = 1.0 - smoothstep(0.62, 0.86, vNormal.y);
            vec2 flat_ = vPos.xz * 0.31;
            vec2 face = vec2((abs(vNormal.x) > abs(vNormal.z) ? vPos.z : vPos.x) * 0.16, vPos.y * 0.42);
            vec4 grain = texture2D(uNoise, mix(flat_, face, step(0.5, steep)));
            #ifdef SIMPLE
            vec4 grit = grain;
            #else
            vec4 grit = texture2D(uNoise, mix(vPos.xz, face * 2.6, step(0.5, steep)) * 1.13);
            #endif
            c *= mix(1.0, 0.62 + 0.52 * grain.g + 0.26 * grit.r, 0.35 + 0.65 * near);
            c *= 1.0 - 0.35 * steep * smoothstep(0.55, 0.3, grain.r) * (0.4 + 0.6 * near);
            // Wet just above the water; under it dimmer and greener with every meter,
            // with the ripples' light playing over the shallows.
            c *= mix(0.62, 1.0, smoothstep(0.05, 0.5, vMore.x + 0.25 * grain.g));
            if (vMore.x < 0.0) {
              #ifndef SIMPLE
              vec2 q = vPos.xz * 0.16;
              float play = texture2D(uNoise, q + vec2(0.021, 0.013) * time).g + texture2D(uNoise, q.yx * 1.3 - vec2(0.017, 0.02) * time).g;
              float lit = smoothstep(0.24, 0.0, abs(play - 1.0));
              c *= 1.0 + 0.8 * lit * lit * exp(vMore.x * 0.33) * vNormal.y;
              #endif
              c *= mix(vec3(0.24, 0.5, 0.46), vec3(1.0), exp(vMore.x * 0.4));
            }
          }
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
          #ifdef FINE
          if (uUnder.x < 0.5) c = hazed(c, to);
          gl_FragColor = vec4(c, 1.0);
          #else
          gl_FragColor = vec4(hazed(c, to), 1.0);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #ifdef FINE
          if (uUnder.x > 0.5) {
            #include <fog_fragment>
          }
          #endif
        }`,
    });
  const { WATER: _, ...dry } = defines;
  const ground = new THREE.Mesh(
    g,
    material(mere || level.wood || level.knoll ? { ...(mere ? dry : defines), HOLE: "" } : defines),
  );
  ground.name = "outskirts";
  if (sky.moves) ground.onBeforeRender = relight;
  ground.frustumCulled = false; // it's all around you
  ground.matrixAutoUpdate = false;
  ground.renderOrder = 80; // after everything that may stand in front of it, before the sky
  parent.add(ground);

  // How high the land is drawn at a spot, between the corners of its triangles: what
  // fills a hole in it is just as high along the edge.
  const beside = (x: number, z: number): number => {
    const turn = ((Math.atan2(z - r.z, x - r.x) / (Math.PI * 2) + 1) % 1) * around;
    const i = Math.floor(turn) % around;
    const k = (i + 1) % around;
    let [best, miss] = [0, Infinity];
    for (let j = 0; j + 1 < rings.length; j++) {
      const [a, b, c, d] = [j * around + i, j * around + k, (j + 1) * around + k, (j + 1) * around + i];
      for (const [p, q, s] of [[a, b, c], [a, c, d]]) {
        // How much of each corner is in this spot (all of them 0..1: it's in this triangle).
        const [px, pz, qx, qz, sx, sz] = [pos[p * 3], pos[p * 3 + 2], pos[q * 3], pos[q * 3 + 2], pos[s * 3], pos[s * 3 + 2]];
        const area = (qz - sz) * (px - sx) + (sx - qx) * (pz - sz);
        if (Math.abs(area) < 1e-9) continue;
        const u = ((qz - sz) * (x - sx) + (sx - qx) * (z - sz)) / area;
        const v = ((sz - pz) * (x - sx) + (px - sx) * (z - sz)) / area;
        const off = -Math.min(u, v, 1 - u - v);
        if (off >= miss) continue;
        miss = off;
        best = deep[p] * u + deep[q] * v + deep[s] * (1 - u - v) + waterLine;
      }
    }
    return best;
  };

  // Between the points of a hole's grid the two can still be a hair apart: a
  // curtain hangs down behind the join.
  const curtain = (corners: [number, number][]): void => {
    const way: [number, number][] = [];
    for (let i = 0; i + 1 < corners.length; i++) {
      const [[ax, az], [bx, bz]] = [corners[i], corners[i + 1]];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az));
      for (let k = 0; k <= n; k++) way.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    const [hang, high_, tris]: [number[], number[], number[]] = [[], [], []];
    way.forEach(([x, z], i) => {
      const h = beside(x, z);
      hang.push(x, h + 0.02, z, x, h - 1.5, z);
      high_.push(h - waterLine, h - waterLine);
      if (i) tris.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(hang, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(way.flatMap(() => [0, 1, 0, 0, 1, 0]), 3));
    g.setIndex(tris);
    paint(g, new Float32Array(hang), new Float32Array(high_));
    const seam = new THREE.Mesh(g, material(dry));
    (seam.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
    seam.name = "seam";
    seam.matrixAutoUpdate = false;
    seam.renderOrder = 79;
    parent.add(seam);
  };

  // A piece of land you can get to, as fine as you'll see it from up close.
  const fine = (bed: Bed, name: string): void => {
    const at = new Float32Array(bed.h.length * 3);
    for (let i = 0; i < bed.h.length; i++) at.set([bed.x0 + (i % bed.nx) * bed.step, bed.h[i], bed.z0 + Math.floor(i / bed.nx) * bed.step], i * 3);
    const shore = new THREE.BufferGeometry();
    shore.setAttribute("position", new THREE.BufferAttribute(at, 3));
    shore.setIndex(new THREE.BufferAttribute(bedIndex(bed), 1));
    shore.computeVertexNormals();
    paint(shore, at, bed.h.map((h) => h - waterLine));
    const mesh = new THREE.Mesh(shore, material({ ...dry, FINE: "" }));
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 78;
    parent.add(mesh);
  };

  if (mere) {
    // The rest of the lake lies level, and the land rises out of it.
    const flat = new THREE.BufferGeometry();
    flat.setAttribute("position", new THREE.BufferAttribute(pos.map((v, i) => (i % 3 === 1 ? waterLine : v)), 3));
    for (const name of ["aColor", "aMore"]) flat.setAttribute(name, g.getAttribute(name));
    flat.setAttribute("normal", new THREE.BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    flat.setIndex(index.filter((_, i) => { const t = i - (i % 3); return Math.min(deep[index[t]], deep[index[t + 1]], deep[index[t + 2]]) < 0; }));
    const lake = new THREE.Mesh(flat, material({ ...defines, HOLE: "", FLAT: "" }));
    lake.name = "lake";
    lake.matrixAutoUpdate = false;
    lake.renderOrder = 79;
    parent.add(lake);

    // The lake's shores and bed.
    fine(bedOf(level, beside), "shore");
    const [x0, x1, z0, z1] = mere.area;
    curtain([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  }
  if (level.knoll) {
    fine(hillOf(level, beside), "knoll");
    const [x0, x1, z0, z1] = level.knoll.area;
    curtain([[x0, z0], [x0, z1], [x1, z1], [x1, z0]]);
  }
  if (level.wood) {
    floorOf(level, beside); // (Forest.ts draws it)
    const [x0, x1, z0, z1] = level.wood.area;
    curtain([[x1, z0], [x0, z0], [x0, z1], [x1, z1]]);
  }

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
    if ([mere, level.wood, level.knoll].some((it) => it && x > it.area[0] - 1 && x < it.area[1] + 1 && z > it.area[2] - 1 && z < it.area[3] + 1)) continue;
    const y = heights(x, z);
    if (y < waterLine + 0.8 || y - floorY > 52) continue;
    if (Math.abs(heights(x + 1.5, z) - y) > 1.6 || Math.abs(heights(x, z + 1.5) - y) > 1.6) continue; // too steep
    const pine = rand() < land.pines;
    spots.push({ x, y, z, tall: (land.mesas ? 1.6 + rand() * 1.4 : pine ? 8 + rand() * 7 : 6.5 + rand() * 5), pine, turn: rand() * 6.3, tone: rand() });
  }
  if (!spots.length) return uniforms;
  const trees = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uDull: { value: 0 } },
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
      uniform float uDull; // (the modern look: no greener than real trees from afar)
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(clamp(vColor, 0.0, 1.5), 1.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.52, 0.55, 0.42), uDull);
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
  return uniforms;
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
