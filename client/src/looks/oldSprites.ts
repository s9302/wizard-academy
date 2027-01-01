// The old look's effects: flat pictures that face you, a few big ones, and a
// round dark spot under everyone for a shadow.

import * as THREE from "three";
import type { Vec3 } from "../../../shared/src/protocol.ts";

const MAX = 120;
// (Pictures: 4 x 4 in one. 0-7: an explosion, one after the other.)
const SMOKE = 8;
const STAR = 10;
const DUST = 12;
const BLOB = 14;
type Sprite = { p: THREE.Vector3; v: THREE.Vector3; born: number; life: number; size: number; grow: number; tile: number; frames: number; alpha: number; turn: number; light: number };

let now: OldSprites | null = null;
export const oldSprites = (): OldSprites | null => now;

export class OldSprites {
  private list: Sprite[] = [];
  private mesh: THREE.Mesh;
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private how = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private clock = 0;

  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry();
    const flat = new THREE.PlaneGeometry(1, 1);
    g.index = flat.index;
    g.setAttribute("position", flat.getAttribute("position"));
    g.setAttribute("uv", flat.getAttribute("uv"));
    g.setAttribute("aAt", this.at); // where, how large
    g.setAttribute("aHow", this.how); // picture (negative: flat on the ground), how solid, turned, how bright
    g.instanceCount = 0;
    const map = new THREE.TextureLoader().load("/textures/old/old-sprites.webp");
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false;
    const m = new THREE.ShaderMaterial({
      name: "old sprites",
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: map } },
      vertexShader: /* glsl */ `
        attribute vec4 aAt, aHow;
        varying vec2 vUv;
        varying vec2 vHow;
        void main() {
          float tile = abs(aHow.x) - 1.0;
          vUv = (vec2(mod(tile, 4.0), floor(tile / 4.0)) + vec2(uv.x, 1.0 - uv.y)) * 0.25;
          vHow = aHow.yw;
          float c = cos(aHow.z), s = sin(aHow.z);
          vec2 p = mat2(c, s, -s, c) * position.xy * aAt.w;
          vec4 at = viewMatrix * vec4(aAt.xyz + (aHow.x < 0.0 ? vec3(p.x, 0.0, -p.y) : vec3(0.0)), 1.0);
          if (aHow.x > 0.0) at.xy += p;
          gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        varying vec2 vUv;
        varying vec2 vHow;
        void main() {
          vec4 c = texture2D(map, vUv);
          if (c.a < 0.01) discard;
          gl_FragColor = vec4(c.rgb * vHow.y, c.a * vHow.x);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.name = "old sprites";
    scene.add(this.mesh);
    now = this;
  }

  private add(s: Partial<Sprite> & { p: THREE.Vector3 }): void {
    if (this.list.length > MAX - 34) this.list.shift();
    this.list.push({ v: new THREE.Vector3(), born: this.clock, life: 0.6, size: 1, grow: 1, tile: SMOKE, frames: 1, alpha: 1, turn: Math.random() * 6.28, light: 1, ...s });
  }

  puff(at: Vec3, n: Vec3, size: number): void {
    this.add({ p: new THREE.Vector3(...at).addScaledVector(new THREE.Vector3(...n), size * 0.35), v: new THREE.Vector3(n[0] * 0.5, n[1] * 0.5 + 0.2, n[2] * 0.5), tile: DUST, size, grow: 1.7, life: 0.45, alpha: 0.75 });
  }
  smoke(at: THREE.Vector3, size: number, life: number, alpha: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const r = (k: number): number => (Math.random() - 0.5) * k;
      this.add({ p: at.clone().add(new THREE.Vector3(r(size), Math.random() * size * 0.5, r(size))), v: new THREE.Vector3(r(0.5), 0.5, r(0.5)), tile: SMOKE + (i % 2), size: size * 1.5, grow: 1.9, life, alpha: Math.min(1, alpha) });
    }
  }
  star(at: Vec3, size: number): void {
    this.add({ p: new THREE.Vector3(...at), tile: STAR + (Math.random() < 0.5 ? 1 : 0), size, life: 0.05, light: 1.4 });
  }
  blast(at: Vec3, r: number): void {
    const p = new THREE.Vector3(...at);
    p.y += r * 0.45;
    this.smoke(p, r * 0.95, 1.9, 0.8, 4);
    this.add({ p, tile: 0, frames: 8, size: r * 2.3, grow: 1.25, life: 0.62, turn: (Math.random() - 0.5) * 0.5, light: 1.5 });
  }

  // feet: everyone who's standing about, for the spots under them.
  update(dt: number, daylight: number, feet: [x: number, y: number, z: number, size: number, alpha: number][]): void {
    this.clock += dt;
    this.list = this.list.filter((s) => this.clock - s.born < s.life);
    let i = 0;
    const put = (x: number, y: number, z: number, size: number, tile: number, alpha: number, turn: number, light: number): void => {
      if (i >= MAX) return;
      this.at.setXYZW(i, x, y, z, size);
      this.how.setXYZW(i++, tile, alpha, turn, light);
    };
    for (const [x, y, z, size, alpha] of feet.slice(0, 32)) put(x, y + 0.03, z, size, -(BLOB + 1), alpha, 0, 1);
    for (const s of this.list) {
      const k = (this.clock - s.born) / s.life;
      s.p.addScaledVector(s.v, dt);
      const tile = s.tile + Math.min(s.frames - 1, Math.floor(k * s.frames));
      const fades = s.tile >= SMOKE && s.tile < STAR || s.tile === DUST;
      put(s.p.x, s.p.y, s.p.z, s.size * (1 + (s.grow - 1) * k), tile + 1, s.alpha * (fades ? 1 - k : 1), s.turn, fades ? 0.3 + 0.6 * daylight : s.light);
    }
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = i;
    this.at.needsUpdate = this.how.needsUpdate = true;
  }

  dispose(): void {
    if (now === this) now = null;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    const m = this.mesh.material as THREE.ShaderMaterial;
    (m.uniforms.map.value as THREE.Texture).dispose();
    m.dispose();
  }
}
