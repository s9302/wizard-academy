// The lake outside Slytherin's windows: green water that gets darker the
// farther you look, weed that sways, shoals of fish, bubbles, and something
// very long that swims round the common room every minute or so and looks in.
//
// Game-dev notes:
// - There's no lake there, only a bowl a few meters deep behind the windows.
//   But what you see at its far side depends on which way you look, not on
//   where the wall is, so your eye takes it for endless water.
// - Under water, light fades with every meter, red first and green last. Each
//   shader here works out how much of the way to you is water (the rest is
//   air, on your side of the glass) and fades what it draws by that much.
// - At night it's nearly black (daylight: Sky.ts), but for a pair of eyes.
// - Everything that swims is moved by the graphics card: each corner knows
//   how far along the animal it is, and works out where that part of it has
//   got to by now. A thousand of them cost the game itself nothing.

import * as THREE from "three";
import type { Lake as Water } from "../../../shared/src/levels/types.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { quality } from "../quality.ts";

const LAP = 88; // seconds the long one takes for a round
const BODY = 17; // m, nose to tail

let seed = 1;
const rand = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);

const COMMON = /* glsl */ `
uniform float time, daylight;
uniform vec4 uRoom; // the rooms: x from, x to, z from, z to
uniform vec4 uDepth; // the lake's floor and surface; how high the rooms are
uniform sampler2D uNoise;

// What water looks like in a direction, if there's nothing in it.
vec3 water(vec3 d) {
  float up = d.y * 0.5 + 0.5;
  vec3 col = mix(vec3(0.004, 0.028, 0.026), vec3(0.012, 0.105, 0.078), smoothstep(0.18, 0.62, up));
  col = mix(col, vec3(0.10, 0.42, 0.29), smoothstep(0.6, 1.0, up));
  return col * daylight;
}
// How much of the way from you to p is water.
float wet(vec3 p) {
  vec3 d = p - cameraPosition;
  vec2 lo = (vec2(uRoom.x, uRoom.z) - cameraPosition.xz) / d.xz;
  vec2 hi = (vec2(uRoom.y, uRoom.w) - cameraPosition.xz) / d.xz;
  vec2 far = max(lo, hi);
  float leaves = min(far.x, far.y); // (the way out of the room)
  bool indoors = all(greaterThan(cameraPosition.xz, uRoom.xz)) && all(lessThan(cameraPosition.xz, uRoom.yw));
  return length(d) * (indoors ? clamp(1.0 - leaves, 0.0, 1.0) : 1.0);
}
vec3 murk(vec3 col, vec3 p) {
  vec3 stays = exp(-wet(p) * vec3(0.30, 0.115, 0.16));
  return mix(water(normalize(p - cameraPosition)), col * daylight, stays);
}
// Light through waves: a net of bright lines that never holds still. (Waves
// that bend each other, four times over; where they crowd, it's bright.)
float net(vec2 at) {
  vec2 p = mod(at * 1.45, 6.2831853) - 250.0;
  vec2 i = p;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float t = time * 0.42 * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / sin(i.x + t), p.y / cos(i.y + t)) * 0.005);
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}
bool inLake(vec3 p) {
  return p.x < uRoom.x + 0.1 || p.z < uRoom.z + 0.1;
}
`;

// Where the long one is after s meters: a rounded square round the rooms.
const PATH = /* glsl */ `
uniform vec4 uRing; // middle x, z; half as wide, half as deep
const float BEND = 4.5;
float ringLength() { return 4.0 * (uRing.z + uRing.w - 2.0 * BEND) + 6.2831853 * BEND; }
vec2 ring(float s) {
  vec2 h = uRing.zw - BEND;
  float q = 1.5707963 * BEND;
  s = mod(s, ringLength());
  vec2 p;
  if (s < 2.0 * h.y) p = vec2(-uRing.z, h.y - s);
  else if ((s -= 2.0 * h.y) < q) p = vec2(-h.x - BEND * cos(s / BEND), -h.y - BEND * sin(s / BEND));
  else if ((s -= q) < 2.0 * h.x) p = vec2(-h.x + s, -uRing.w);
  else if ((s -= 2.0 * h.x) < q) p = vec2(h.x + BEND * sin(s / BEND), -h.y - BEND * cos(s / BEND));
  else if ((s -= q) < 2.0 * h.y) p = vec2(uRing.z, -h.y + s);
  else if ((s -= 2.0 * h.y) < q) p = vec2(h.x + BEND * cos(s / BEND), h.y + BEND * sin(s / BEND));
  else if ((s -= q) < 2.0 * h.x) p = vec2(h.x - s, uRing.w);
  else { s -= 2.0 * h.x; p = vec2(-h.x - BEND * sin(s / BEND), h.y + BEND * cos(s / BEND)); }
  return uRing.xy + p;
}
`;

export class Lake {
  readonly root = new THREE.Group();
  readonly light = new THREE.Group(); // what it throws on the rooms' floor
  readonly box: THREE.Box3;
  private uniforms: Record<string, THREE.IUniform>;

  constructor(def: Water, daylight: { value: number }) {
    seed = 70707;
    const low = quality() === "low";
    const [rx0, rx1, rz0, rz1] = def.room;
    this.box = new THREE.Box3(new THREE.Vector3(def.x0, def.y0, def.z0), new THREE.Vector3(def.x1, def.y1, def.z1));
    this.uniforms = {
      time: { value: 0 },
      daylight,
      uSwum: { value: 0 },
      uNoise: { value: noiseTexture() },
      uRoom: { value: new THREE.Vector4(rx0, rx1, rz0, rz1) },
      uDepth: { value: new THREE.Vector4(def.y0, def.y1, 0, 0) },
      // It keeps to the middle of the water, between the walls and the dark.
      uRing: { value: new THREE.Vector4((rx0 + rx1) / 2, (rz0 + rz1) / 2, (rx1 - rx0) / 2 + 4.1, (rz1 - rz0) / 2 + 5) },
    };
    this.root.name = "lake";
    this.bowl(def);
    this.weed(def, low ? 40 : 130);
    this.fish(def, low ? 70 : 220);
    this.bubbles(def, low ? 24 : 80);
    this.longOne(low);
    this.dance(def);
    for (const m of [...this.root.children, ...this.light.children]) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
    }
  }

  // now: the server's clock, ms, so everyone sees the same.
  update(now: number): void {
    this.uniforms.time.value = (now / 1000) % 7200;
    const [, , a, b] = (this.uniforms.uRing.value as THREE.Vector4).toArray();
    const lap = 4 * (a + b - 9) + Math.PI * 9;
    this.uniforms.uSwum.value = (((now / 1000) % LAP) / LAP) * lap;
  }

  private material(vertexShader: string, fragmentShader: string, more: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial {
    const end = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";
    return new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: COMMON + vertexShader, fragmentShader: COMMON + fragmentShader.trimEnd().replace(/}$/, end), ...more });
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, name: string): void {
    const mesh = new THREE.Mesh(g, m);
    mesh.name = name;
    this.root.add(mesh);
  }

  // Its floor and its far walls.
  private bowl(d: Water): void {
    const g = new THREE.BoxGeometry(d.x1 - d.x0, d.y1 - d.y0, d.z1 - d.z0).translate((d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, (d.z0 + d.z1) / 2);
    this.add(g, this.material(
      /* glsl */ `
      varying vec3 vAt;
      void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      /* glsl */ `
      varying vec3 vAt;
      void main() {
        if (!inLake(vAt)) discard; // (rock)
        vec3 d = normalize(vAt - cameraPosition);
        vec3 col = water(d);
        // Shafts of light, slanting down from the surface.
        float a = atan(d.x, d.z) * 9.0 + d.y * 2.2;
        float ray = texture2D(uNoise, vec2(a * 0.021 + time * 0.0016, 0.31)).r * texture2D(uNoise, vec2(a * 0.052 - time * 0.0023, 0.77)).r;
        col += vec3(0.10, 0.34, 0.22) * smoothstep(0.2, 0.55, ray) * smoothstep(-0.25, 0.7, d.y) * daylight * daylight;
        // Specks that drift.
        if (vAt.y < uDepth.x + 0.05) {
          float mud = texture2D(uNoise, vAt.xz * 0.11).r;
          vec3 bed = mix(vec3(0.05, 0.075, 0.05), vec3(0.13, 0.15, 0.095), mud) * (0.6 + 1.9 * net(vAt.xz));
          col = murk(bed, vAt);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
      { side: THREE.BackSide },
    ), "lake water");
  }

  // Somewhere in the water, not too near the windows.
  private somewhere(d: Water, off = 0.6): [number, number] {
    for (;;) {
      const [x, z] = [rand(d.x0 + 0.4, d.x1 - 0.5), rand(d.z0 + 0.4, d.z1 - 0.5)];
      if (x < d.room[0] - off || z < d.room[2] - off) return [x, z];
    }
  }

  private weed(d: Water, n: number): void {
    const blade = new THREE.PlaneGeometry(1, 1, 2, 9).translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = blade.index;
    g.setAttribute("position", blade.getAttribute("position"));
    const at = new Float32Array(n * 4);
    const how = new Float32Array(n * 4);
    let [cx, cz] = [0, 0];
    for (let i = 0; i < n; i++) {
      if (i % 6 === 0) [cx, cz] = this.somewhere(d, 1.2); // (it grows in clumps)
      at.set([cx + rand(-0.5, 0.5), d.y0, cz + rand(-0.5, 0.5), rand(0, 6.28)], i * 4);
      how.set([rand(0.16, 0.34), rand(2.2, 6.4), rand(0, 6.28), rand()], i * 4);
    }
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4));
    g.setAttribute("aHow", new THREE.InstancedBufferAttribute(how, 4));
    g.instanceCount = n;
    this.add(g, this.material(
      /* glsl */ `
      attribute vec4 aAt; // its foot, which way it's turned
      attribute vec4 aHow; // how wide, how tall, out of step, its shade
      varying vec3 vAt;
      varying vec3 vCol;
      void main() {
        float up = position.y;
        float wave = sin(time * 0.7 + aHow.z + up * 2.6) * 0.34 + sin(time * 0.43 + aHow.z * 1.7 + up * 4.4) * 0.16;
        float w = aHow.x * (0.35 + 1.3 * up) * (1.0 - pow(up, 5.0));
        float frill = sin(up * 34.0 + aHow.z) * 0.05 * abs(position.x) * 2.0;
        vec2 side = vec2(cos(aAt.w), sin(aAt.w));
        vec3 p = aAt.xyz;
        p.y += up * aHow.y;
        p.xz += side * position.x * w + vec2(-side.y, side.x) * (wave * up * aHow.y * 0.24 + frill) + vec2(0.5, 0.2) * up * up * sin(time * 0.21) * 0.6;
        vAt = p;
        vCol = mix(vec3(0.045, 0.13, 0.05), vec3(0.17, 0.26, 0.07), aHow.w) * (0.45 + 0.9 * up) * (1.0 - 0.35 * (1.0 - abs(position.x) * 2.0));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
      /* glsl */ `
      varying vec3 vAt;
      varying vec3 vCol;
      void main() { gl_FragColor = vec4(murk(vCol * (0.8 + 0.9 * net(vAt.xz + vAt.y * 0.4)), vAt), 1.0); }`,
      { side: THREE.DoubleSide, forceSinglePass: true },
    ), "lake weed");
  }

  // Shoals: each goes round and round its own patch of water.
  private fish(d: Water, n: number): void {
    // One fish, nose at +z: two flat diamonds and a tail, a little rounded.
    const v: number[] = [];
    const tri = (...p: number[]) => v.push(...p);
    const rings: [number, number, number][] = [[0.5, 0.005, 0.01], [0.34, 0.05, 0.1], [0.05, 0.07, 0.15], [-0.25, 0.03, 0.07], [-0.36, 0.008, 0.03]];
    for (let i = 0; i + 1 < rings.length; i++) {
      const [a, b] = [rings[i], rings[i + 1]];
      for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) tri(sx * a[1], 0, a[0], 0, sy * a[2], a[0], sx * b[1], 0, b[0], sx * b[1], 0, b[0], 0, sy * a[2], a[0], 0, sy * b[2], b[0]);
    }
    tri(0, 0.02, -0.33, 0, 0.13, -0.52, 0, 0, -0.44, 0, -0.02, -0.33, 0, 0, -0.44, 0, -0.13, -0.52);
    tri(0, 0.13, 0.12, 0, 0.21, -0.06, 0, 0.09, -0.16);
    const one = new THREE.BufferGeometry();
    one.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", one.getAttribute("position"));
    const at = new Float32Array(n * 4);
    const loop = new Float32Array(n * 4);
    const how = new Float32Array(n * 4);
    // (middle x and z, how far it goes either way, height, speed, size, color)
    const [mx, mz] = [(d.x0 + d.room[0]) / 2, (d.z0 + d.room[2]) / 2];
    const shoals = [
      [mx, -86, 2.4, 9, -12.2, 0.075, 0.42, 0.1], [-87, mz, 7.5, 3.6, -11.4, -0.062, 0.5, 0.55], [mx - 0.4, -79, 2.2, 6, -13.6, -0.1, 0.3, 0.85],
      [-84, mz + 1.5, 5, 2.6, -13.4, 0.11, 0.28, 0.2], [mx + 1, mz + 1.5, 4, 4, -10.4, 0.05, 0.75, 0.4],
    ];
    for (let i = 0; i < n; i++) {
      const s = shoals[Math.floor((i / n) * shoals.length)];
      at.set([s[0], s[4], s[1], rand(0, 6.28)], i * 4);
      loop.set([s[2], s[3], s[5], rand(-0.42, 0.42)], i * 4); // (its place in the shoal, along the way)
      how.set([rand(-0.7, 0.7), rand(-0.65, 0.65), s[6] * rand(0.75, 1.25), s[7]], i * 4);
    }
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4));
    g.setAttribute("aLoop", new THREE.InstancedBufferAttribute(loop, 4));
    g.setAttribute("aHow", new THREE.InstancedBufferAttribute(how, 4));
    g.instanceCount = n;
    this.add(g, this.material(
      /* glsl */ `
      attribute vec4 aAt, aLoop, aHow;
      varying vec3 vAt, vN;
      varying float vTint, vBack;
      vec3 path(float a) {
        vec2 r = aLoop.xy + aHow.x * 0.9;
        return vec3(aAt.x + cos(a) * r.x, aAt.y + aHow.y + 0.5 * sin(a * 2.0 + aAt.y), aAt.z + sin(a) * r.y);
      }
      void main() {
        float a = time * aLoop.z * 3.0 + aLoop.w * 1.6 + 0.12 * sin(time * 0.6 + aAt.w);
        vec3 p = path(a);
        vec3 f = normalize(path(a + 0.03 * sign(aLoop.z)) - p);
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), f));
        vec3 up = cross(f, side);
        float z = position.z;
        float wag = sin(time * 7.0 + aAt.w - z * 6.0) * 0.11 * smoothstep(0.4, -0.5, z);
        vAt = p + (side * (position.x + wag) + up * position.y + f * z) * aHow.z;
        vTint = aHow.w;
        vBack = position.y * 5.0;
        vN = side;
        gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
      }`,
      /* glsl */ `
      varying vec3 vAt, vN;
      varying float vTint, vBack;
      void main() {
        vec3 belly = mix(vec3(0.62, 0.68, 0.58), vec3(0.75, 0.5, 0.25), step(0.5, vTint));
        vec3 col = mix(belly, vec3(0.06, 0.13, 0.11), smoothstep(-0.4, 0.55, vBack));
        // A side flashes when it catches the light.
        vec3 v = normalize(cameraPosition - vAt);
        col *= 0.5 + 0.7 * pow(abs(dot(vN, v)), 3.0);
        gl_FragColor = vec4(murk(col, vAt), 1.0);
      }`,
      { side: THREE.DoubleSide, forceSinglePass: true },
    ), "lake fish");
  }

  private bubbles(d: Water, n: number): void {
    const card = new THREE.PlaneGeometry(2, 2);
    const g = new THREE.InstancedBufferGeometry();
    g.index = card.index;
    g.setAttribute("position", card.getAttribute("position"));
    const at = new Float32Array(n * 4);
    let [x, z] = [0, 0];
    for (let i = 0; i < n; i++) {
      if (i % 8 === 0) [x, z] = this.somewhere(d, 0.5);
      at.set([x + rand(-0.12, 0.12), z + rand(-0.12, 0.12), rand(0, 1), rand(0.012, 0.05)], i * 4);
    }
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4));
    g.instanceCount = n;
    this.add(g, this.material(
      /* glsl */ `
      attribute vec4 aAt;
      varying vec2 vUv2;
      varying vec3 vAt;
      void main() {
        float t = fract(aAt.z + time * (0.07 + aAt.w));
        vec3 p = vec3(aAt.x, mix(uDepth.x, uDepth.y, t), aAt.y);
        p.xz += vec2(sin(t * 31.0 + aAt.z * 40.0), cos(t * 27.0 + aAt.z * 60.0)) * 0.09;
        float r = aAt.w * (0.6 + 0.7 * t);
        vUv2 = position.xy;
        vAt = p;
        vec4 v = viewMatrix * vec4(p, 1.0);
        v.xy += position.xy * r;
        gl_Position = projectionMatrix * v;
      }`,
      /* glsl */ `
      varying vec2 vUv2;
      varying vec3 vAt;
      void main() {
        float r = length(vUv2);
        if (r > 1.0) discard;
        float shine = smoothstep(0.35, 0.05, length(vUv2 - vec2(-0.35, 0.4)));
        float a = (0.12 + 0.7 * smoothstep(0.6, 0.98, r) + shine) * exp(-wet(vAt) * 0.2);
        gl_FragColor = vec4(vec3(0.42, 0.85, 0.66), a * 0.75);
      }`,
      { transparent: true, depthWrite: false },
    ), "lake bubbles");
  }

  // Nobody knows what it is. (Nose first; s: how far back from its nose.)
  private longOne(low: boolean): void {
    const pos: number[] = [];
    const nor: number[] = [];
    const how: number[] = []; // 1: an eye, 2: a fin
    const idx: number[] = [];
    // How thick it is, and how high and low its middle: a blunt head, a neck, a long tail.
    const shape: [number, number, number, number][] = [[0, 0.03, 0.03, -0.1], [0.12, 0.2, 0.14, -0.06], [0.5, 0.34, 0.24, 0], [0.95, 0.46, 0.38, 0.05], [1.35, 0.4, 0.38, 0.04], [1.9, 0.36, 0.42, 0], [3.4, 0.55, 0.62, 0], [6, 0.7, 0.8, 0], [9, 0.58, 0.68, 0], [12.5, 0.32, 0.42, 0], [15.4, 0.12, 0.24, 0], [BODY, 0.015, 0.05, 0]];
    const girth = (s: number): [number, number, number] => {
      const i = Math.max(0, shape.findIndex((q) => q[0] > s) - 1);
      const [a, b] = [shape[i], shape[Math.min(shape.length - 1, i + 1)]];
      const k = Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0] || 1)));
      const e = k * k * (3 - 2 * k);
      return [a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e, a[3] + (b[3] - a[3]) * e];
    };
    const rings = low ? 34 : 70;
    const round = low ? 9 : 16;
    for (let i = 0; i <= rings; i++) {
      const s = BODY * (i / rings) ** 1.35;
      const [w, h, y] = girth(s);
      for (let k = 0; k <= round; k++) {
        const a = (k / round) * Math.PI * 2;
        pos.push(Math.cos(a) * w, y + Math.sin(a) * h, s);
        nor.push(Math.cos(a) / w, Math.sin(a) / h, 0);
        how.push(0);
        if (i < rings && k < round) {
          const p = i * (round + 1) + k;
          idx.push(p, p + 1, p + round + 1, p + 1, p + round + 2, p + round + 1);
        }
      }
    }
    // A fin all along its back, ragged; four paddles; whiskers; eyes.
    const strip = (points: [number, number, number, number, number, number][]) => {
      const first = pos.length / 3;
      for (const [x, y, s, x2, y2, s2] of points) {
        pos.push(x, y, s, x2, y2, s2);
        nor.push(1, 0.2, 0, 1, 0.2, 0);
        how.push(2, 2);
      }
      for (let i = 0; i + 1 < points.length; i++) idx.push(first + i * 2, first + i * 2 + 1, first + i * 2 + 2, first + i * 2 + 1, first + i * 2 + 3, first + i * 2 + 2);
    };
    const back: [number, number, number, number, number, number][] = [];
    for (let i = 0; i <= 60; i++) {
      const s = 1.6 + (i / 60) * (BODY - 1.6);
      const [, h] = girth(s);
      const tall = (0.2 + 0.34 * Math.sin(Math.min(1, i / 14) * 1.57) + (i > 48 ? (i - 48) * 0.045 : 0)) * (i % 2 ? 1 : 0.72);
      back.push([0, h * 0.93, s, 0, h + tall, s + 0.25]);
    }
    strip(back);
    for (const [s, long] of [[3.6, 1.7], [9.4, 1.15]]) for (const side of [-1, 1]) {
      const [w] = girth(s);
      strip([0, 0.25, 0.5, 0.75, 1].map((k): [number, number, number, number, number, number] => [side * (w * 0.8 + long * k), -0.2 - 0.45 * k, s - 0.28 + k * 1.0, side * (w * 0.8 + long * k), -0.22 - 0.45 * k, s + 0.42 * (1 - k * 0.7) + k * 1.05]));
    }
    for (const side of [-1, 1]) strip([0, 0.33, 0.66, 1].map((k): [number, number, number, number, number, number] => [side * (0.16 + 0.5 * k), -0.1 - 0.55 * k * k, 0.3 + 1.1 * k, side * (0.16 + 0.5 * k), -0.13 - 0.55 * k * k, 0.33 + 1.1 * k]));
    const eye = new THREE.SphereGeometry(0.105, 10, 8);
    for (const side of [-1, 1]) {
      const first = pos.length / 3;
      const p = eye.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        pos.push(side * 0.36 + p.getX(i) * 0.7, 0.2 + p.getY(i), 0.72 + p.getZ(i));
        nor.push(p.getX(i), p.getY(i), p.getZ(i));
        how.push(1);
      }
      for (let i = 0; i < eye.index!.count; i++) idx.push(first + eye.index!.getX(i));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("aHow", new THREE.Float32BufferAttribute(how, 1));
    g.setIndex(idx);
    this.add(g, this.material(
      /* glsl */ `${PATH}
      uniform float uSwum;
      attribute float aHow;
      varying vec3 vAt, vN, vOwn;
      varying float vHow;
      void main() {
        float s = uSwum - position.z;
        vec2 c = ring(s);
        vec2 f = normalize(ring(s + 0.35) - ring(s - 0.35));
        vec2 side = vec2(-f.y, f.x);
        // It swims with its whole body, its tail most.
        float w = time * 1.15 - position.z * 0.62;
        float much = 0.1 + 0.075 * position.z;
        c += side * sin(w) * much * 0.75;
        float lean = cos(w) * much * 0.35;
        f = normalize(f - side * lean);
        side = vec2(-f.y, f.x);
        float y = mix(uDepth.x, uDepth.y, 0.62) + 0.9 * sin(s * 0.11) + 0.12 * sin(w * 0.5);
        vec2 q = position.xy;
        if (aHow > 1.5) q.y += sin(time * 1.6 + position.z) * 0.2 * abs(position.x);
        vAt = vec3(c.x + side.x * q.x, y + q.y, c.y + side.y * q.x);
        vec3 n = normalize(normal);
        vN = normalize(vec3(side.x * n.x + f.x * 0.001, n.y, side.y * n.x));
        vOwn = position;
        vHow = aHow;
        gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
      }`,
      /* glsl */ `
      varying vec3 vAt, vN, vOwn;
      varying float vHow;
      void main() {
        if (!inLake(vAt) || vAt.x > uRoom.y || vAt.z > uRoom.w) discard; // (behind rock)
        vec3 n = normalize(vN);
        vec3 v = normalize(cameraPosition - vAt);
        if (vHow > 1.5 && dot(n, v) < 0.0) n = -n;
        if (vHow > 0.5 && vHow < 1.5) {
          // An eye, pale as a lamp, with a slit in it.
          float slit = smoothstep(0.018, 0.03, abs(vOwn.z - 0.72));
          gl_FragColor = vec4(murk(vec3(1.5, 1.35, 0.55) / daylight * (0.12 + slit), vAt), 1.0);
        } else {
          float up = n.y * 0.5 + 0.5;
          // Scales in rows, a pale belly, bands down its sides.
          vec2 q = vec2(vOwn.z * 6.0, atan(vOwn.y, vOwn.x) * 5.0);
          q = vec2(q.x + q.y, q.x - q.y);
          float scale = length(fract(q) - vec2(0.35)); // (each a little lighter at its front edge)
          float band = smoothstep(0.35, 0.7, sin(vOwn.z * 2.4 + sin(vOwn.y * 3.0)));
          vec3 col = mix(vec3(0.42, 0.46, 0.3), vec3(0.05, 0.16, 0.12), smoothstep(0.2, 0.5, up));
          col = mix(col, vec3(0.03, 0.07, 0.07), band * smoothstep(0.3, 0.6, up) * 0.8);
          if (vHow > 1.5) col = vec3(0.1, 0.26, 0.17);
          else col *= 1.12 - 0.3 * smoothstep(0.15, 0.85, scale);
          col *= 0.35 + 1.0 * up + 1.1 * net(vAt.xz) * smoothstep(0.45, 0.9, up);
          col += vec3(0.10, 0.34, 0.24) * pow(1.0 - max(dot(n, v), 0.0), 3.0); // (light from behind it)
          gl_FragColor = vec4(murk(col, vAt), 1.0);
        }
      }`,
      { side: THREE.DoubleSide, forceSinglePass: true },
    ), "the long one");
  }

  // Its light on the floor inside, moving, brightest under the windows.
  private dance(d: Water): void {
    const [[x0, x1, z0, z1], y] = d.floor;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const mesh = new THREE.Mesh(g, this.material(
      /* glsl */ `
      varying vec3 vAt;
      void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      /* glsl */ `
      varying vec3 vAt;
      void main() {
        vec2 off = vAt.xz - uRoom.xz;
        float near = exp(-off.x * 0.3) + exp(-off.y * 0.3);
        gl_FragColor = vec4(vec3(0.10, 0.42, 0.28) * net(vAt.xz * 0.8) * min(near, 1.2) * 0.8 * daylight * daylight, 1.0);
      }`,
      { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending },
    ));
    mesh.name = "lake light";
    this.light.add(mesh);
  }
}
