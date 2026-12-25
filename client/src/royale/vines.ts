// Entangle's thorny vines: they burst out of the ground, curl, and sway.
// A few shapes are grown once by code; every vine is one of them, turned and
// stretched, and all of them are drawn in a few calls.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const VARIANTS = 4;
let shapes: THREE.BufferGeometry[] | null = null;

function grow(seed: number): THREE.BufferGeometry {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // The way it takes: up and out, then curling over.
  const points: THREE.Vector3[] = [];
  const tall = 0.6 + rnd() * 0.75;
  const curl = 1.9 + rnd() * 2;
  const lean = 0.5 + rnd() * 0.75;
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const a = t * t * curl * 2;
    const r = lean * t + 0.24 * Math.sin(a) * t;
    points.push(new THREE.Vector3(Math.cos(a * 0.8) * r, -0.12 + tall * Math.sin(t * 2.75) * (1 - 0.1 * t) + 0.08 * Math.sin(t * 17 + seed), Math.sin(a) * r));
  }
  const path = new THREE.CatmullRomCurve3(points);
  const SIDES = 7;
  const N = 26;
  const frames = path.computeFrenetFrames(N, false);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const low = new THREE.Color("#2f3d1a");
  const high = new THREE.Color("#7a9a3c");
  const c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = path.getPointAt(t);
    const r = 0.062 * (1 - t) ** 0.8 + 0.006;
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      const wobble = 1 + 0.18 * Math.sin(a * 2 + i * 0.9);
      const v = p.clone().addScaledVector(frames.normals[i], Math.cos(a) * r * wobble).addScaledVector(frames.binormals[i], Math.sin(a) * r * wobble);
      pos.push(v.x, v.y, v.z);
      c.copy(low).lerp(high, t * 0.9 + 0.1 * rnd());
      col.push(c.r, c.g, c.b);
      if (i < N) {
        const a0 = i * SIDES + k;
        const a1 = i * SIDES + ((k + 1) % SIDES);
        idx.push(a0, a1, a0 + SIDES, a1, a1 + SIDES, a0 + SIDES);
      }
    }
  }
  const stem = new THREE.BufferGeometry();
  stem.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  stem.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  stem.setIndex(idx);
  stem.computeVertexNormals();
  const parts = [stem.toNonIndexed()];
  const place = (g: THREE.BufferGeometry, t: number, a: number, tilt: number, color: string, tip: string) => {
    const flat = g.toNonIndexed();
    flat.computeBoundingBox();
    const { min, max } = flat.boundingBox!;
    const n = flat.getAttribute("position");
    const cs = new Float32Array(n.count * 3);
    const c1 = new THREE.Color(color);
    const c2 = new THREE.Color(tip);
    for (let i = 0; i < n.count; i++) c.copy(c1).lerp(c2, (n.getY(i) - min.y) / (max.y - min.y || 1)).toArray(cs, i * 3);
    flat.setAttribute("color", new THREE.BufferAttribute(cs, 3));
    flat.deleteAttribute("uv");
    const i = Math.min(N, Math.round(t * N));
    const out = frames.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a));
    const dir = out.clone().addScaledVector(frames.tangents[i], tilt).normalize();
    flat.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const at = path.getPointAt(t).addScaledVector(out, 0.045 * (1 - t));
    flat.translate(at.x, at.y, at.z);
    parts.push(flat);
  };
  for (let i = 0; i < 13; i++) place(new THREE.ConeGeometry(0.017, 0.11, 5).translate(0, 0.05, 0), 0.06 + (i / 13) * 0.82, rnd() * 6.28, 0.35, "#5a5a2c", "#d9cf9a");
  for (let i = 0; i < 7; i++) {
    // A leaf: a pointed oval folded along its middle.
    const leaf = new THREE.PlaneGeometry(0.13, 0.22, 2, 4).translate(0, 0.11, 0);
    const p = leaf.getAttribute("position");
    for (let k = 0; k < p.count; k++) {
      const h = p.getY(k) / 0.22;
      p.setX(k, p.getX(k) * Math.sin(Math.PI * (0.08 + 0.92 * h)) ** 0.8);
      p.setZ(k, Math.abs(p.getX(k)) * 0.5 - h * h * 0.06);
    }
    leaf.computeVertexNormals();
    place(leaf.scale(0.8, 0.8, 0.8), 0.16 + (i / 7) * 0.8, rnd() * 6.28, 0.5, "#2f5a1e", "#7fb84a");
  }
  const g = mergeGeometries(parts);
  g.userData.shared = true; // (screen.ts)
  return g;
}

export class Vines {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private vines: { at: THREE.Vector3; turn: number; size: number; after: number; mesh: number; slot: number }[] = [];
  private material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();

  constructor(radius: number, count = 20) {
    shapes ??= Array.from({ length: VARIANTS }, (_, i) => grow(337 + i * 101));
    const each = Array(VARIANTS).fill(0);
    for (let i = 0; i < count; i++) {
      const a = i * 2.4; // (the golden angle: evenly spread, but not in rows)
      const d = Math.sqrt((i + 0.6) / count) * (radius - 0.35);
      const mesh = i % VARIANTS;
      this.vines.push({ at: new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d), turn: Math.random() * 6.28, size: 0.75 + Math.random() * 0.55, after: d * 0.09 + Math.random() * 0.08, mesh, slot: each[mesh]++ });
    }
    shapes.forEach((g, i) => {
      const mesh = new THREE.InstancedMesh(g, this.material, Math.max(1, each[i]));
      mesh.count = each[i];
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
    });
    this.update(0);
  }

  // age: seconds since they broke through.
  update(age: number): void {
    for (const v of this.vines) {
      const t = Math.min(1, Math.max(0.001, (age - v.after) / 0.32));
      const up = t < 1 ? 1 - (1 - t) ** 3 * (1 + 2.2 * t) : 1; // shoots up a little too far, then settles
      const sway = Math.sin(age * 2.3 + v.turn * 3) * 0.05;
      this.q.setFromEuler(this.e.set(sway, v.turn + (1 - t) * 1.4, sway * 0.7));
      this.m.compose(v.at, this.q, this.s.set(v.size * (0.4 + 0.6 * up), v.size * up, v.size * (0.4 + 0.6 * up)));
      this.meshes[v.mesh].setMatrixAt(v.slot, this.m);
    }
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose();
    this.material.dispose();
  }
}
