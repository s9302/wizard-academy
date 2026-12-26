// A burning rock falling out of the sky: a Wizard's Meteor, and the ones the
// bosses call down.

import * as THREE from "three";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { ultra } from "../quality.ts";
import { debris, explosion, flames, mark, shockwave, smoke, SPARKS, sparks } from "./effects.ts";
import { type Glow, lights } from "./lightPool.ts";

let shape: THREE.BufferGeometry | null = null;
// Lumpy and dark, with fire in its cracks, and white-hot in front (below).
function meteorite(): THREE.BufferGeometry {
  if (shape) return shape;
  shape = new THREE.IcosahedronGeometry(1, 5);
  const p = shape.getAttribute("position");
  const colors = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  const lump = (x: number, y: number, z: number, f: number) => Math.sin(x * f + 1.3) * Math.sin(y * f * 1.1 + 2.1) * Math.sin(z * f * 0.9 + 0.4);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = lump(v.x, v.y, v.z, 3.1) * 0.6 + lump(v.y, v.z, v.x, 6.7) * 0.35 + lump(v.z, v.x, v.y, 13) * 0.18;
    const crack = Math.max(0, 1 - Math.abs(n) * 9); // where the lumps meet
    const front = Math.max(0, -v.y * 0.8 + 0.1);
    v.multiplyScalar(1 + n * 0.28 - crack * 0.05);
    p.setXYZ(i, v.x, v.y, v.z);
    c.set("#1c1512").lerp(new THREE.Color("#ff6a14"), Math.min(1, crack * 0.9 + front * 0.75)).lerp(new THREE.Color("#ffe6a0"), Math.max(0, front - 0.35) + crack * front);
    c.toArray(colors, i * 3);
  }
  shape.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  shape.userData.shared = true;
  return shape;
}

export class Meteor {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly to: THREE.Vector3;
  private readonly way: THREE.Vector3; // from where it lands back to where it comes into sight
  private readonly back: THREE.Vector3; // its flames stream off this way (m/s)
  private glow: Glow | null = null;
  private next = 0;

  // to: where it lands. way: how far off it comes into sight, and where.
  constructor(scene: THREE.Object3D, to: Vec3, way: Vec3, size = 1.25) {
    this.to = new THREE.Vector3(to[0], to[1] + size * 0.5, to[2]);
    this.way = new THREE.Vector3(...way);
    this.back = this.way.clone().normalize().multiplyScalar(9);
    this.mesh = new THREE.Mesh(meteorite(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    if (ultra()) this.mesh.material.color.setScalar(1.8);
    this.mesh.scale.setScalar(size);
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  // left: 1 when it comes into sight .. 0 when it lands.
  update(left: number, dt: number): void {
    const { mesh } = this;
    mesh.visible = left < 1;
    if (!mesh.visible) return;
    mesh.position.copy(this.to).addScaledVector(this.way, left);
    mesh.rotation.y += dt * 3;
    this.glow ??= lights.add({ pos: mesh.position, color: "#ff8a3a", intensity: 60, distance: 26, flicker: 0.5 });
    const now = performance.now();
    if (now < this.next) return;
    this.next = now + 50;
    const p = mesh.position.toArray();
    const k = mesh.scale.x / 1.25;
    flames(p, SPARKS.fireball[0], SPARKS.fireball[1], { count: 9, spread: 1.6 * k, speed: 1.5, dir: this.back, drag: 1, gravity: 0, size: 1.5 * k, life: 0.4 });
    smoke(p, "#4a4340", "#26211f", { count: 4, hot: 1.2, spread: 1.4 * k, speed: 0.8, dir: this.back.clone().multiplyScalar(0.4), size: 1.4 * k, life: 1.3 });
    sparks(p, "#fff0b8", "#ff7a1a", { count: 6, spread: 1.2 * k, speed: 3, dir: this.back, life: 0.7 });
  }

  dispose(): void {
    lights.remove(this.glow);
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}

// It's on its way down, and heard until it lands (in s).
export function fallNoise(at: Vec3, s: number): void {
  if (s > 0.25) sound.fx("falling", { at, reach: 70, rate: Math.max(1, 1 / s), delay: Math.max(0, s - 1) });
}

// It lands. feet: the ground there; r: how far the blast reaches.
export function crash(feet: Vec3, r: number): void {
  const at: Vec3 = [feet[0], feet[1] + 0.4, feet[2]];
  explosion(at, r * 0.9, [0, 1, 0]);
  shockwave(feet, r * 1.5, "#ffb35a", "#ff5a14", 0.5);
  debris(at, "#4a3a32", "#241c18", { count: 26, speed: 6, up: 6, size: 0.2 });
  mark(at, [0, 1, 0], "crack", "#ff6a1a", r * 2, 3);
}
