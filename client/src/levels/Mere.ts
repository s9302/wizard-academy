// The lake below the castle that you can swim in: its surface from above and
// from below, the murk under it, the boats on it and the fish in it. Its
// shores and its bed are drawn with the land around (outskirts.ts).
//
// Game-dev notes:
// - From above, water is a mirror where you look along it and a window where
//   you look straight down, and the deeper it is the less comes back up.
// - From below it's the other way round: the whole sky squeezes into a bright
//   circle overhead ("Snell's window"), and around it the surface is a mirror.
// - Under water everything fades within some twenty meters. That's the same fog
//   the open air has, only much closer and green. Behind it hangs a backdrop of
//   the same color, so nothing far off shines through.

import * as THREE from "three";
import type { Level, Mere as Def } from "../../../shared/src/levels/types.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { chance } from "../graphics/solid.ts";
import { quality } from "../quality.ts";
import { bedAt, bedIndex, type Bed, bedOf } from "./landforms.ts";
import { type Country, HAZE } from "./outskirts.ts";
import { underWater, waterTime } from "./water.ts";

const MURK = new THREE.Color("#1c6a68"); // at noon, just under the surface
const NIGHT = new THREE.Color("#04161c");
const SEE = 25; // m, under water

export class Mere {
  readonly root = new THREE.Group(); // what's on the water and in it
  readonly box: THREE.Box3; // ...and where that is (for the occlusion test)
  readonly def: Def;
  under = false; // the camera is
  private air: { near: number; far: number; color: THREE.Color } | null = null; // the fog up there, while you're down here

  private bed: Bed;
  private daylight: { value: number };
  private backdrop: THREE.Mesh;
  private boats: { obj: THREE.Object3D; pos: Vec3; yaw: number; odd: number }[] = [];
  private shoals: Shoal[] = [];
  private fish: THREE.InstancedMesh;

  // boat: makes one (doorLooks.ts).
  constructor(parent: THREE.Object3D, level: Level, country: Country, daylight: { value: number }, boat: () => THREE.Object3D) {
    this.def = level.mere!;
    this.daylight = daylight;
    this.bed = bedOf(level);
    parent.add(this.surface(country));
    this.backdrop = new THREE.Mesh(new THREE.SphereGeometry(SEE + 12, 16, 10), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: "#000000" }));
    this.backdrop.name = "murk";
    this.backdrop.visible = false;
    this.backdrop.frustumCulled = false;
    this.backdrop.renderOrder = 70;
    parent.add(this.backdrop, this.root);
    for (const [i, { pos, yaw }] of this.def.boats.entries()) {
      const obj = boat();
      this.root.add(obj);
      this.boats.push({ obj, pos, yaw, odd: i * 1.9 });
    }
    this.fish = this.school();
    parent.add(this.fish);
    if (this.def.built) parent.add(this.weed());
    this.box = new THREE.Box3().setFromPoints(this.def.boats.map((b) => new THREE.Vector3(...b.pos))).expandByScalar(2.6);
    this.update(null, null);
  }

  // The water, on the same grid as the ground under it (it knows how deep it is),
  // but for where there's only land.
  private surface(country: Country): THREE.Mesh {
    const b = this.bed;
    const y = this.def.y;
    const pos = new Float32Array(b.h.length * 3);
    const deep = new Float32Array(b.h.length);
    for (let i = 0; i < b.h.length; i++) {
      pos.set([b.x0 + (i % b.nx) * b.step, y, b.z0 + Math.floor(i / b.nx) * b.step], i * 3);
      deep[i] = y - b.h[i];
    }
    // Blocks go straight down: the sheet carries on into them, so there's no gap.
    if (this.def.built) {
      const own = deep.slice();
      for (let i = 0; i < own.length; i++) {
        const [c, r] = [i % b.nx, Math.floor(i / b.nx)];
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const [cc, rr] = [c + dc, r + dr];
          // (Not up a beach: the foam needs to know where that comes out.)
          if (cc >= 0 && rr >= 0 && cc < b.nx && rr < b.nz && own[i] < 0 && own[rr * b.nx + cc] > 1.2) deep[i] = Math.max(deep[i], own[rr * b.nx + cc]);
        }
      }
    }
    const all = bedIndex(b);
    const index: number[] = [];
    for (let i = 0; i < all.length; i += 3) if (Math.max(deep[all[i]], deep[all[i + 1]], deep[all[i + 2]]) > -0.3) index.push(all[i], all[i + 1], all[i + 2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aDeep", new THREE.BufferAttribute(deep, 1));
    g.setIndex(index);
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        fog: true,
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...country, uHouse: { value: new THREE.Vector4(...this.def.house) }, uDay: this.daylight },
        defines: quality() === "low" ? { SIMPLE: "" } : {},
        vertexShader: /* glsl */ `
          attribute float aDeep;
          varying vec3 vPos;
          varying float vDeep;
          #include <fog_pars_vertex>
          void main() {
            vPos = position;
            vDeep = aDeep;
            vec4 mvPosition = viewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop, uDeep;
          uniform vec4 uHouse, uUnder;
          uniform float uFar, time, uDay;
          uniform sampler2D uNoise;
          varying vec3 vPos;
          varying float vDeep;
          ${HAZE}
          #include <fog_pars_fragment>
          void main() {
            vec3 to = vPos - cameraPosition;
            vec3 dir = normalize(to);
            // The same slow swell as the rest of the lake, and up close small ripples.
            vec2 drift = vec2(0.011, 0.006) * time;
            vec2 ripple = texture2D(uNoise, vPos.xz * 0.031 + drift).ga + texture2D(uNoise, vPos.zx * 0.019 - drift).ga - 1.0;
            #ifndef SIMPLE
            float near = 1.0 / (1.0 + 0.004 * dot(to, to));
            vec2 small = texture2D(uNoise, vPos.xz * 0.17 + drift * 5.0).ga + texture2D(uNoise, vPos.zx * 0.23 - drift * 6.0).ga - 1.0;
            ripple += small * 0.9 * near;
            #endif
            vec3 n = normalize(vec3(ripple.x * 0.16, 1.0, ripple.y * 0.16));
            if (gl_FrontFacing) {
              vec3 up = reflect(dir, n);
              float glance = 0.03 + 0.97 * pow(1.0 - max(dot(-dir, n), 0.0), 4.0);
              vec3 mirror = mix(uHorizon, uTop, pow(max(up.y, 0.0), 0.55));
              // In the boathouse there's a dark roof to mirror, and lanterns.
              vec2 in2 = min(vPos.xz - uHouse.xz, uHouse.yw - vPos.xz);
              float roofed = smoothstep(-0.3, 1.8, min(in2.x, in2.y));
              float lamps = smoothstep(0.05, 0.5, ripple.x + ripple.y);
              mirror = mix(mirror, mirror * 0.14 + vec3(0.2, 0.11, 0.045) * (0.6 + lamps), roofed);
              vec3 deep = uDeep * (0.35 + 0.65 * uHorizon) * mix(1.0, 0.5, roofed);
              vec3 c = mix(deep, mirror, min(0.86, glance));
              c += uSun * pow(max(dot(up, uSunDir), 0.0), 220.0) * 1.4 * (1.0 - roofed);
              // Foam where it laps at the land.
              float lap = vDeep + 0.12 * sin(time * 0.9 + vPos.x * 0.35 + vPos.z * 0.27) + 0.3 * (ripple.x + ripple.y);
              float foam = smoothstep(0.26, 0.06, abs(lap - 0.1)) * (0.25 + 0.75 * smoothstep(0.35, 0.65, texture2D(uNoise, vPos.xz * 0.43 + drift * 3.0).g));
              c = mix(c, 0.75 * uHorizon + 0.1, 0.55 * foam);
              float alpha = max(smoothstep(-0.1, 5.0, vDeep) * 0.72 + 0.28 * smoothstep(-0.12, 0.25, vDeep), min(0.86, glance));
              gl_FragColor = vec4(hazed(c, to), max(alpha, 0.6 * foam) * smoothstep(-0.25, 0.05, lap));
            } else {
              float up = dir.y + 0.5 * dot(ripple, dir.xz) * 0.5 + 0.08 * (ripple.x - ripple.y);
              float open = smoothstep(0.56, 0.76, up);
              vec3 sky = mix(uHorizon, uTop, 0.35) * (0.75 + 0.5 * (ripple.x + ripple.y));
              vec3 mirror = mix(vec3(0.012, 0.1, 0.1), vec3(0.05, 0.3, 0.28), clamp(0.5 + ripple.x + ripple.y, 0.0, 1.0)) * (0.15 + 0.85 * uDay);
              vec3 c = mix(mirror, sky * vec3(0.5, 0.95, 0.9), open);
              c += uSun * vec3(0.6, 1.0, 0.85) * pow(max(dot(normalize(dir + vec3(ripple.x, 0.0, ripple.y) * 0.25), uSunDir), 0.0), 40.0) * 0.8;
              gl_FragColor = vec4(c, 1.0);
            }
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            if (uUnder.x > 0.5) {
              #include <fog_fragment>
            }
          }`,
      }),
    );
    mesh.name = "mere";
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 1;
    return mesh;
  }

  private school(): THREE.InstancedMesh {
    const rand = chance(7, 3, 1);
    const each = quality() === "low" ? 8 : 16;
    const [x0, x1, z0, z1] = this.def.area;
    const [off, less] = this.def.built ? [6, 12] : [20, 45]; // m, to keep off the edges
    for (let tries = 0; tries < 400 && this.shoals.length < 7; tries++) {
      const [x, z] = [x0 + off + rand() * (x1 - x0 - less), z0 + (this.def.built ? 6 : 14) + rand() * (z1 - z0 - (this.def.built ? 12 : 28))];
      const [r, floor] = [3 + rand() * 4, bedAt(this.bed, x, z) ?? 0];
      // (Clear of the bottom all the way round, and of the boathouse.)
      let low = floor;
      for (let a = 0; a < 6; a++) low = Math.max(low, bedAt(this.bed, x + Math.cos(a) * r * 1.3, z + Math.sin(a) * r * 1.3) ?? 0);
      if (this.def.y - low < 3 || (x < this.def.house[1] + 9 && z > this.def.house[2] - 9 && z < this.def.house[3] + 14)) continue;
      this.shoals.push({ x, z, y: low + 0.8 + rand() * (this.def.y - low - 1.8), r, speed: (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.5), size: 0.7 + rand() * 0.8, first: this.shoals.length * each, each, odd: rand() * 9 });
    }
    // A fish: two pyramids nose to tail, flattened, and a fin.
    const g = new THREE.BufferGeometry();
    const p = [0, 0, 0.2, 0.028, 0, 0.04, 0, 0.055, 0.04, -0.028, 0, 0.04, 0, -0.05, 0.04, 0, 0, -0.13, 0, 0.07, -0.21, 0, -0.07, -0.21];
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 5, 2, 1, 5, 3, 2, 5, 4, 3, 5, 1, 4, 5, 6, 7, 5, 7, 6]);
    g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: "#9fb8b0", emissive: "#0d2a2a" }), Math.max(1, this.shoals.length * each));
    mesh.name = "fish";
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }

  // Water weed, in clumps all over an arena's bottom, leaning with the current.
  private weed(): THREE.Mesh {
    const rand = chance(11, 5, 2);
    const [x0, x1, z0, z1] = this.def.area;
    const most = Math.round((((x1 - x0) * (z1 - z0)) / 2304) * (quality() === "low" ? 110 : 300));
    const [at, how]: [number[], number[]] = [[], []];
    for (let tries = 0; tries < most && at.length < most * 4; tries++) {
      const [cx, cz] = [x0 + 1.5 + rand() * (x1 - x0 - 3), z0 + 1.5 + rand() * (z1 - z0 - 3)];
      const tall = 0.7 + rand() ** 2 * 3.2;
      const n = 4 + Math.floor(rand() * 6);
      for (let i = 0; i < n; i++) {
        const [x, z] = [cx + (rand() - 0.5) * 1.5, cz + (rand() - 0.5) * 1.5];
        const y = bedAt(this.bed, x, z);
        // (On the flat, with a good deal of water over it.)
        if (y === null || this.def.y - y < 2.5) continue;
        if ([[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([dx, dz]) => Math.abs((bedAt(this.bed, x + dx, z + dz) ?? 99) - y) > 0.05)) continue;
        at.push(x, y - 0.03, z, rand() * 6.28);
        how.push(0.1 + rand() * 0.12, Math.min(this.def.y - y - 0.7, tall * (0.6 + 0.6 * rand())), rand() * 6.28, rand());
      }
    }
    const blade = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = blade.index;
    g.setAttribute("position", blade.getAttribute("position"));
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    g.setAttribute("aHow", new THREE.InstancedBufferAttribute(new Float32Array(how), 4));
    g.instanceCount = at.length / 4;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: waterTime, uDay: this.daylight },
      vertexShader: /* glsl */ `
        attribute vec4 aAt; // its foot, which way it's turned
        attribute vec4 aHow; // how wide, how tall, out of step, its shade
        uniform float time;
        varying vec3 vCol;
        #include <fog_pars_vertex>
        void main() {
          float up = position.y;
          float wave = sin(time * 0.8 + aHow.z + up * 2.6) * 0.34 + sin(time * 0.47 + aHow.z * 1.7 + up * 4.4) * 0.16;
          float w = aHow.x * (0.5 + 1.1 * up) * (1.0 - pow(up, 5.0));
          vec2 side = vec2(cos(aAt.w), sin(aAt.w));
          vec3 p = aAt.xyz;
          p.y += up * aHow.y;
          p.xz += side * position.x * w + vec2(-side.y, side.x) * wave * up * aHow.y * 0.24 + vec2(0.4, 0.2) * up * up * sin(time * 0.21 + aAt.x * 0.1) * 0.6;
          vCol = mix(vec3(0.05, 0.2, 0.09), vec3(0.24, 0.36, 0.08), aHow.w) * (0.4 + 0.9 * up);
          vec4 mvPosition = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDay;
        varying vec3 vCol;
        #include <fog_pars_fragment>
        void main() {
          gl_FragColor = vec4(vCol * uDay, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    mesh.name = "weed";
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  // Every frame. eye: where the camera is; fog: the scene's (null: not drawing yet).
  update(eye: THREE.Vector3 | null, fog: THREE.Fog | null): void {
    const t = waterTime.value;
    const { area, y } = this.def;
    for (const { obj, pos, yaw, odd } of this.boats) {
      obj.position.set(pos[0], pos[1] + 0.035 * Math.sin(t * 0.9 + odd), pos[2]);
      obj.rotation.set(0.014 * Math.sin(t * 0.7 + odd * 2), yaw + 0.02 * Math.sin(t * 0.23 + odd), 0.035 * Math.sin(t * 1.1 + odd));
    }
    if (!eye) return;
    this.under = eye.y < y && eye.x > area[0] && eye.x < area[1] && eye.z > area[2] && eye.z < area[3] && eye.y > (bedAt(this.bed, eye.x, eye.z) ?? 0) - 1;
    underWater.value.x = this.under ? 1 : 0;
    this.backdrop.visible = this.under;
    if (fog && this.under) this.air ??= { near: fog.near, far: fog.far, color: fog.color.clone() };
    if (fog && !this.under && this.air) {
      // Back up. (Where time stands still, nobody else would clear the air.)
      fog.near = this.air.near;
      fog.far = this.air.far;
      fog.color.copy(this.air.color);
      this.air = null;
    }
    if (this.under && fog) {
      // Darker the deeper you are, and at night.
      const day = (this.daylight.value - 0.3) / 0.7;
      murk.copy(NIGHT).lerp(MURK, (0.12 + 0.88 * Math.max(0, day)) * Math.exp((eye.y - y) * 0.11));
      fog.color.copy(murk);
      fog.near = -1.5;
      fog.far = SEE;
      this.backdrop.position.copy(eye);
      (this.backdrop.material as THREE.MeshBasicMaterial).color.copy(murk);
    }
    this.fish.visible = this.under;
    if (this.under) this.swim(t, eye);
  }

  private swim(t: number, eye: THREE.Vector3): void {
    for (const s of this.shoals) {
      const shy = Math.max(0, 1 - Math.hypot(eye.x - s.x, eye.z - s.z) / (s.r + 3)); // (they keep away from you)
      for (let i = 0; i < s.each; i++) {
        const [u, v] = [frac(i * 0.618 + s.odd), frac(i * 0.755 + s.odd * 2)];
        const r = s.r * (0.75 + 0.4 * u) * (1 + shy * 0.35);
        const a = (t * s.speed) / s.r + v * 1.7 + 0.1 * Math.sin(t * 0.8 + i);
        at.set(s.x + Math.cos(a) * r, s.y + (u - 0.5) * 1.1 + 0.12 * Math.sin(t * 0.9 + i * 2), s.z + Math.sin(a) * r);
        const way = Math.sign(s.speed);
        turn.setFromAxisAngle(UP, Math.atan2(-Math.sin(a) * way, Math.cos(a) * way) + 0.25 * Math.sin(t * 9 + i * 1.3));
        this.fish.setMatrixAt(s.first + i, m.compose(at, turn, size.setScalar(s.size * (0.8 + 0.4 * v))));
      }
    }
    this.fish.instanceMatrix.needsUpdate = true;
  }
}

type Shoal = { x: number; y: number; z: number; r: number; speed: number; size: number; first: number; each: number; odd: number };
const frac = (v: number): number => v - Math.floor(v);
const UP = new THREE.Vector3(0, 1, 0);
const murk = new THREE.Color();
const at = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const m = new THREE.Matrix4();
