// Everything in a level that shines on its own and stands still (lit
// windows, runes, lanterns), merged into one unlit mesh. Ultra draws it
// brighter than white, so the bloom makes it glow (k: how strongly).
//
// Windows are glass: the shader draws the lead between their panes, and the
// colors of stained glass, from where each spot is in the window (meters).

import * as THREE from "three";
import { ultra } from "../quality.ts";
import { CLEAR } from "./clearGlass.ts";
import type { Model } from "./models.ts";

const GLASS_SHADER = /* glsl */ `
varying vec3 vGlass; // meters across and up the window; kind + half its width / 4
float gHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 gJewel(float h) {
  h = fract(h) * 6.0;
  if (h < 1.6) return vec3(0.04, 0.11, 0.62);
  if (h < 2.7) return vec3(0.62, 0.03, 0.06);
  if (h < 3.7) return vec3(0.9, 0.5, 0.08);
  if (h < 4.5) return vec3(0.24, 0.07, 0.56);
  if (h < 5.3) return vec3(0.04, 0.38, 0.17);
  return vec3(0.72, 0.6, 0.42);
}
vec3 gRose(float ring, float side, float h) {
  vec3 blue = vec3(0.02, 0.08, 0.6);
  vec3 red = vec3(0.62, 0.015, 0.035);
  vec3 violet = vec3(0.24, 0.05, 0.56);
  vec3 gold = vec3(1.0, 0.5, 0.06);
  vec3 c = ring < 1.5 ? mix(red, blue, side) : ring < 3.5 ? mix(blue, violet, side) : mix(violet, red, side);
  return h > 0.86 ? gold : c;
}
vec3 glassShade(vec3 warm) {
  vec2 p = vGlass.xy;
  int kind = int(vGlass.z);
  float px = max(fwidth(p.x), fwidth(p.y));
  float lead = 1.0; // 0 on a lead line
  vec3 c = warm;
  if (kind == 3) {
    // A rose window: rings of petals round the middle.
    float r = length(p);
    float ring = floor(r / 0.52);
    float n = ring < 1.0 ? 8.0 : ring < 3.0 ? 12.0 : 24.0;
    float a = atan(p.y, p.x) / 6.2831853 * n + 0.5 * mod(ring, 2.0);
    float side = min(fract(a), 1.0 - fract(a)) * 6.2831853 * r / n;
    float edge = min(side, min(fract(r / 0.52), 1.0 - fract(r / 0.52)) * 0.52);
    lead = smoothstep(0.012, 0.012 + px * 1.5, edge);
    float cell = gHash(vec2(ring, mod(floor(a), n)));
    c = gRose(ring, mod(floor(a), 2.0), gHash(vec2(ring + 5.0, floor(mod(floor(a), n) / 2.0)))) * (0.7 + 0.7 * cell) * mix(1.5, 0.9, smoothstep(0.0, 3.0, r));
    c = mix(c, vec3(1.0, 0.62, 0.16), 1.0 - smoothstep(0.2, 0.2 + px, r));
  } else {
    // Diamond panes.
    vec2 q = vec2(p.x / 0.2 + p.y / 0.3, p.x / 0.2 - p.y / 0.3);
    vec2 f = abs(fract(q) - 0.5);
    float edge = (0.5 - max(f.x, f.y)) / 6.0;
    vec2 id = floor(q);
    float pane = gHash(id);
    if (kind == 2) {
      float hw = fract(vGlass.z) * 4.0;
      c = mix(vec3(0.035, 0.08, 0.5), vec3(0.15, 0.05, 0.46), step(0.62, pane)) * (0.6 + 0.7 * gHash(id + 7.0));
      // A string of medallions up the middle.
      float rad = min(hw * 0.74, 0.42);
      float step_ = rad * 2.5;
      float k = floor(p.y / step_);
      vec2 m = vec2(p.x, p.y - (k + 0.5) * step_);
      float r = length(m);
      if (r < rad) {
        float a = atan(m.y, m.x) / 6.2831853 * 8.0 + 0.5;
        float side = min(fract(a), 1.0 - fract(a)) * 6.2831853 * r / 8.0;
        float inner = step(r, rad * 0.62);
        float star = step(r, rad * 0.26);
        edge = min(min(abs(r - rad * 0.62), abs(r - rad * 0.26)), min(rad - r, mix(side, 1.0, star)));
        vec3 petal = gJewel(k * 0.37 + inner * 0.23 + 0.5 * mod(floor(a), 2.0));
        c = mix(petal * (0.8 + 0.5 * gHash(vec2(floor(a), k + inner * 9.0))), vec3(1.0, 0.62, 0.16), star);
      } else edge = min(edge, r - rad);
      // A border of small bright squares.
      float in_ = hw - abs(p.x);
      if (in_ < 0.09) {
        float b = p.y / 0.13;
        c = gJewel(gHash(vec2(floor(b), 3.0))) * 0.95;
        edge = min(min(fract(b), 1.0 - fract(b)) * 0.13, 0.09 - in_);
      }
    } else {
      // Clear old glass with a warm room behind it.
      c *= (0.7 + 0.45 * pane) * (1.25 - 0.13 * min(p.y, 5.0));
      c = mix(c, c * vec3(1.05, 0.8, 0.5), gHash(id + 3.0) * 0.6);
    }
    lead = smoothstep(0.007, 0.007 + px * 1.5, edge);
    // Iron bars across, every 70 cm.
    float bar = abs(fract(p.y / 0.7) - 0.5) * 0.7;
    lead *= smoothstep(0.012, 0.012 + px * 1.5, 0.35 - bar);
  }
  // Far off, the lines blur into a slightly darker pane.
  lead = mix(lead, 0.84, smoothstep(0.02, 0.09, px));
  return mix(vec3(0.03, 0.025, 0.04), c, lead);
}
`;

export function glowMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aGlass;\nvarying vec3 vGlass;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlass = aGlass;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + GLASS_SHADER)
      .replace("#include <color_fragment>", "#include <color_fragment>\nif (vGlass.z > 0.5) diffuseColor.rgb = glassShade(vec3(1.0, 0.63, 0.24)) * max(vColor.r, max(vColor.g, vColor.b));");
  };
  m.customProgramCacheKey = () => "glow1";
  return m;
}

export class GlowBatch {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private glass: number[] = [];
  private idx: number[] = [];
  private c = new THREE.Color();

  private strength = (k: number): number => (ultra() ? 1 + (k - 1) * 0.4 : 1);

  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation, k = 1): void {
    const start = this.pos.length / 3;
    const p = g.getAttribute("position");
    const q = g.getAttribute("normal"); // for Ultra's ambient occlusion
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    this.c.set(color).multiplyScalar(this.strength(k));
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.glass.push(0, 0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(start + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(start + i);
    g.dispose();
  }

  // The shining parts of a Blender model.
  model(m: Model, matrix: THREE.Matrix4, colors: Record<string, string>, k = 2.2): void {
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    const seen = new Map<number, number>();
    const flip = matrix.determinant() < 0;
    for (let i = 0; i < m.idx.length; i += 3) {
      const part = m.parts[m.sur[m.idx[i] * 3 + 2]];
      if (!part.glow || part.glass === CLEAR) continue;
      const tri: number[] = [];
      for (let c = 0; c < 3; c++) {
        const a = m.idx[i + c];
        let id = seen.get(a);
        if (id === undefined) {
          id = this.pos.length / 3;
          seen.set(a, id);
          v.fromArray(m.pos, a * 3).applyMatrix4(matrix);
          this.pos.push(v.x, v.y, v.z);
          v.set(m.nor[a * 3], m.nor[a * 3 + 1], m.nor[a * 3 + 2]).applyMatrix3(nm).normalize();
          this.nor.push(v.x, v.y, v.z);
          this.c.set(colors[part.color] ?? part.color).multiplyScalar(this.strength(k) * (part.glass ? 1 : m.sur[a * 3 + 1] / 127.5));
          this.col.push(this.c.r, this.c.g, this.c.b);
          this.glass.push(m.uv[a * 2], m.uv[a * 2 + 1], part.glass ? part.glass + (m.sur[a * 3 + 1] / 127.5 - 1) * 0.999 : 0);
        }
        tri.push(id);
      }
      if (flip) this.idx.push(tri[0], tri[2], tri[1]);
      else this.idx.push(...tri);
    }
  }

  build(parent: THREE.Object3D): void {
    if (!this.idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aGlass", new THREE.Float32BufferAttribute(this.glass, 3));
    g.setIndex(this.idx);
    const mesh = new THREE.Mesh(g, glowMaterial());
    mesh.name = "glow";
    mesh.matrixAutoUpdate = false;
    parent.add(mesh);
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.glass = [];
    this.idx = [];
  }
}
