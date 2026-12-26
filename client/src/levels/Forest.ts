// The Forbidden Forest as you see it: its floor, its trees and ferns, the shade
// under them, and the mist between them. (Where everything stands is in
// shared/src/levels/academyForest.ts; who lives there, in hub/Wilds.ts.)

import * as THREE from "three";
import type { Level, Wood } from "../../../shared/src/levels/types.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { particles } from "../graphics/Particles.ts";
import { Thicket } from "../graphics/thicket.ts";
import { leafRoof, withWorldLight } from "../graphics/worldLight.ts";
import { clamp, easing, mix, smooth } from "../motion/ease.ts";
import { quality } from "../quality.ts";
import { type Bed, bedAt, bedIndex, floorOf } from "./landforms.ts";

const LEAF: Record<string, string> = { oldTree: "#35602f", fir: "#24493a", tree: "#4a7d3a", bush: "#3f6b33", fern: "#4a7a38", snag: "#3f5a3a" };
// How near (m) a tree is drawn in full, a fern, and how far ferns are drawn at all.
const NEAR = { low: [9, 4, 26], high: [20, 11, 44], ultra: [32, 18, 62] } as const;
const SEE = 74; // m, through the mist
const GRID = 2; // m between the numbers of the shade map

export class Forest {
  readonly shades: THREE.InstancedMesh[];
  deep = 0; // 0..1: how far into it the camera is
  private wood: Wood;
  private floor: Bed;
  private thicket: Thicket;
  private mist = new THREE.Color();
  private daylight: { value: number };
  private flies = 0;
  private wisps = 0;

  constructor(root: THREE.Object3D, level: Level, material: THREE.Material, daylight: { value: number }) {
    this.wood = level.wood!;
    this.floor = floorOf(level);
    this.daylight = daylight;
    root.add(ground(this.floor, this.wood));
    this.shade();
    const { trees, growth } = this.wood;
    this.thicket = new Thicket(root, level.id, material);
    const [tree, fern, ferns] = NEAR[quality()];
    const kinds = (list: { model: string }[]) => [...new Set(list.map((t) => t.model))];
    const leaf = (name: string) => LEAF[name.replace(/\d/, "")];
    for (const name of kinds(trees)) this.thicket.make(trees, name, leaf(name), tree, 400, true);
    for (const name of kinds(growth)) this.thicket.make(growth, name, leaf(name), fern, ferns, false);
    this.shades = this.thicket.shades;
  }

  // The leaves overhead keep out most of the sky's light, and of the sun's.
  private shade(): void {
    const [x0, x1, z0, z1] = this.wood.area;
    const [w, h] = [Math.ceil((x1 - x0) / GRID), Math.ceil((z1 - z0) / GRID)];
    const map = new Uint8Array(w * h * 4);
    for (let k = 0; k < h; k++) {
      for (let i = 0; i < w; i++) {
        const [x, z] = [x0 + ((i + 0.5) / w) * (x1 - x0), z0 + ((k + 0.5) / h) * (z1 - z0)];
        map.set([255 * (1 - this.wood.gloom(x, z)), clamp((this.wood.height(x, z) + 10) * 8, 0, 255), 0, 255], (k * w + i) * 4);
      }
    }
    leafRoof({ map, w, h, area: this.wood.area });
  }

  // The floor's height, or null outside it.
  heightAt(x: number, z: number): number | null {
    return bedAt(this.floor, x, z);
  }

  // Every frame. time: s.
  update(camera: THREE.PerspectiveCamera, eye: THREE.Vector3, fog: THREE.Fog | null, dt: number): void {
    const y = this.heightAt(eye.x, eye.z);
    const inside = y === null ? 0 : smooth(1 - (eye.y - y - 7) / 7) * smooth((this.wood.area[1] - 3 - eye.x) / 22);
    this.deep += (inside - this.deep) * (dt > 0.3 ? 1 : easing(2.5, dt));
    if (Math.abs(inside - this.deep) < 0.002) this.deep = inside;
    const { deep } = this;
    if (fog && deep > 0) {
      // (Sky.ts sets the fog afresh every frame.)
      const night = 1 - clamp((this.daylight.value - 0.3) / 0.7, 0, 1);
      this.mist.copy(fog.color).multiply(MIST).lerp(NIGHT, night * 0.35);
      fog.color.lerp(this.mist, deep);
      fog.near = mix(fog.near, 3, deep);
      fog.far = mix(fog.far, SEE, smooth(deep * 1.4));
    }
    this.thicket.update(camera, eye, deep > 0.98 ? SEE + 6 : 400);
    if (y !== null && deep > 0.3 && dt > 0) this.air(eye, dt);
  }

  // Fireflies, and shreds of mist along the ground.
  private air(eye: THREE.Vector3, dt: number): void {
    const night = this.daylight.value < 0.75;
    this.flies += dt * (night ? 7 : 2.4);
    this.wisps += dt * 1.5;
    const spot = (least: number, most: number): [number, number, number] | null => {
      const [a, r] = [Math.random() * Math.PI * 2, mix(least, most, Math.random())];
      const [x, z] = [eye.x + Math.cos(a) * r, eye.z + Math.sin(a) * r];
      const y = this.heightAt(x, z);
      return y === null || this.wood.gloom(x, z) < 0.25 ? null : [x, y, z];
    };
    for (; this.flies > 1; this.flies--) {
      const at = spot(3, 20);
      if (at) particles.emit({ at: [at[0], at[1] + 0.5 + Math.random() * 2.2, at[2]], count: 1, color: "#d8ff7a", color2: "#9fe05a", size: 0.07, grow: 1, speed: 0.15, gravity: -0.02, wander: 0.9, life: 4.5, even: true });
    }
    for (; this.wisps > 1; this.wisps--) {
      const at = spot(7, 26);
      if (at) particles.emit({ at: [at[0], at[1] + 0.5, at[2]], kind: "smoke", count: 1, color: "#a9b8b4", color2: "#8fa39a", solid: 1, lit: 1, alpha: 0.13, size: 3.4, grow: 1.7, speed: 0.12, gravity: -0.01, wander: 1.4, spin: 0.05, life: 9, floor: at[1] });
    }
  }
}
const MIST = new THREE.Color(0.34, 0.45, 0.42);
const NIGHT = new THREE.Color("#0b1518");

// ---- The floor ----

function ground(b: Bed, wood: Wood): THREE.Mesh {
  const n = b.nx * b.nz;
  const pos = new Float32Array(n * 3);
  const more = new Float32Array(n * 3); // how far it is to a path; how dark it is; how far from the lawn
  for (let i = 0; i < n; i++) {
    const [x, z] = [b.x0 + (i % b.nx) * b.step, b.z0 + Math.floor(i / b.nx) * b.step];
    pos.set([x, b.h[i], z], i * 3);
    more.set([Math.min(9, wood.path(x, z)), wood.gloom(x, z), wood.area[1] - x], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aMore", new THREE.BufferAttribute(more, 3));
  g.setIndex(new THREE.BufferAttribute(bedIndex(b), 1));
  g.computeVertexNormals();
  const fine = quality() !== "low";
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    shader.uniforms.uNoise = { value: noiseTexture() };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aMore;\nvarying vec3 vMore, vAt, vUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMore = aMore;\nvAt = position;\nvUp = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uNoise;\nvarying vec3 vMore, vAt, vUp;\nfloat relief = 0.0;")
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FLOOR}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${fine ? RELIEF : ""}`);
  };
  m.customProgramCacheKey = () => `forest floor ${fine}`;
  const mesh = new THREE.Mesh(g, m);
  mesh.name = "forest floor";
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// Dead leaves, moss, trodden earth on the paths; rock where it's steep; and
// where it begins, the last of the lawn.
const FLOOR = /* glsl */ `
{
  vec2 at = vAt.xz;
  vec4 broad = texture2D(uNoise, at * 0.017);
  vec4 mid = texture2D(uNoise, at * 0.083 + 0.31);
  vec4 leafy = texture2D(uNoise, at * 0.47 + 0.13);
  vec4 grain = texture2D(uNoise, at.yx * 1.7);
  float scrap = smoothstep(0.35, 0.65, leafy.g) * 0.6 + 0.4 * grain.g; // one leaf over another
  vec3 litter = mix(vec3(0.040, 0.026, 0.014), mix(vec3(0.170, 0.092, 0.036), vec3(0.120, 0.090, 0.044), mid.r), scrap);
  float mossy = smoothstep(0.42, 0.60, broad.g * 0.55 + mid.g * 0.45 + 0.06 * (grain.g - 0.5));
  vec3 moss = mix(vec3(0.030, 0.062, 0.018), vec3(0.105, 0.170, 0.045), grain.g * 0.6 + leafy.r * 0.4);
  vec3 tone = mix(litter, moss, mossy * 0.85);
  float way = 1.0 - smoothstep(0.75, 1.75, vMore.x + 1.1 * (mid.g - 0.5) + 0.5 * (leafy.g - 0.5));
  vec3 earth = mix(vec3(0.115, 0.080, 0.050), vec3(0.235, 0.175, 0.115), 0.55 * leafy.g + 0.45 * grain.g);
  tone = mix(tone, earth, way * (0.92 - 0.4 * smoothstep(0.55, 0.75, leafy.r)));
  float steep = 1.0 - smoothstep(0.70, 0.86, vUp.y + 0.16 * (leafy.g - 0.5));
  tone = mix(tone, mix(vec3(0.10, 0.095, 0.10), vec3(0.27, 0.26, 0.27), grain.g * 0.5 + leafy.g * 0.5), steep * 0.85);
  float lawn = 1.0 - smoothstep(1.5, 9.0, vMore.z + 7.0 * (mid.g - 0.5));
  tone = mix(tone, vec3(0.150, 0.275, 0.085) * (0.62 + 0.5 * grain.g + 0.4 * (mid.g - 0.5)), lawn * (1.0 - 0.8 * way));
  diffuseColor.rgb = tone * (0.75 + 0.5 * broad.r);
  relief = 0.05 * scrap * (1.0 - 0.7 * way) + 0.035 * mossy * grain.g + 0.05 * steep * leafy.g;
}`;
const RELIEF = /* glsl */ `
{
  float keep = 1.0 - smoothstep(0.02, 0.10, length(fwidth(vAt)));
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 slope = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) / max(abs(det), 1e-9);
  normal = normalize(normal - keep * slope / (1.0 + 0.8 * dot(slope, slope)));
}`;
