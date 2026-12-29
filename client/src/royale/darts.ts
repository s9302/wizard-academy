// Things that fly and aren't made of light: arrows, knives, thorns and
// splinters of ice. All of one kind are drawn in one call, and those that hit
// a wall stay stuck in it for a while.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { crystalShape } from "../graphics/crystal.ts";

export type DartKind = "arrow" | "knife" | "thorn" | "shard" | "rocket" | "nade";
const MOST = 64; // of each kind

// Everything points along -z, its tip at about the origin.
const paint = (g: THREE.BufferGeometry, color: string, tip?: string): THREE.BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color);
  const c2 = new THREE.Color(tip ?? color);
  const pos = flat.getAttribute("position");
  flat.computeBoundingBox();
  const { min, max } = flat.boundingBox!;
  const colors = new Float32Array(pos.count * 3);
  const mix = new THREE.Color();
  for (let i = 0; i < pos.count; i++) mix.copy(c2).lerp(c, (pos.getZ(i) - min.z) / Math.max(1e-6, max.z - min.z)).toArray(colors, i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  flat.deleteAttribute("uv");
  return flat;
};
const rod = (r1: number, r2: number, length: number, z: number, sides = 8) => new THREE.CylinderGeometry(r1, r2, length, sides).rotateX(-Math.PI / 2).translate(0, 0, z);
// A flat shape drawn in (along, up), with a little thickness.
const plate = (points: [number, number][], thick: number): THREE.BufferGeometry => {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2).scale(1, 1, -1);
};
// (Mirrored, so its faces point inward: turn them round.)
const flip = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i += 3) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    pos.setXYZ(i, pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1));
    pos.setXYZ(i + 1, x, y, z);
  }
  g.computeVertexNormals();
  return g;
};

function arrow(): THREE.BufferGeometry {
  const head = new THREE.ConeGeometry(0.034, 0.15, 4).rotateX(-Math.PI / 2).scale(1, 0.42, 1).translate(0, 0, -0.02);
  const vanes = [0, 1, 2].map((i) => flip(plate([[0.6, 0], [0.62, 0.05], [0.78, 0.055], [0.82, 0]], 0.004)).rotateZ((i / 3) * Math.PI * 2 + 0.5));
  return mergeGeometries([
    paint(rod(0.0115, 0.0115, 0.82, 0.44), "#b08a56", "#d8b98a"),
    paint(head.toNonIndexed(), "#8b93a3", "#e8edf5"),
    paint(rod(0.015, 0.012, 0.05, 0.055, 8), "#4a3a28"),
    paint(rod(0.015, 0.015, 0.035, 0.835, 8), "#7a2f2a"),
    ...vanes.map((v, i) => paint(v, i ? "#e9e2d2" : "#b6382f")),
  ]);
}

function knife(): THREE.BufferGeometry {
  const blade = new THREE.CylinderGeometry(0.001, 0.034, 0.3, 4).rotateX(-Math.PI / 2).scale(1, 0.28, 1).translate(0, 0, 0.13);
  return mergeGeometries([
    paint(blade, "#aab3c2", "#f4f7fb"),
    paint(new THREE.CylinderGeometry(0.014, 0.014, 0.11, 8).rotateZ(Math.PI / 2).translate(0, 0, 0.29), "#c9a34e"),
    paint(rod(0.014, 0.016, 0.13, 0.36), "#3a2a22"),
    paint(new THREE.SphereGeometry(0.02, 10, 8).translate(0, 0, 0.435), "#c9a34e"),
  ]);
}

function thorn(): THREE.BufferGeometry {
  const spike = new THREE.ConeGeometry(0.036, 0.42, 7, 5).rotateX(-Math.PI / 2).translate(0, 0, 0.18);
  const pos = spike.getAttribute("position");
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + (pos.getZ(i) - 0.1) ** 2 * 0.7); // a little hooked
  spike.computeVertexNormals();
  const barb = (z: number, a: number) => new THREE.ConeGeometry(0.012, 0.07, 5).rotateX(-0.9).translate(0, 0.03, z).rotateZ(a);
  return mergeGeometries([paint(spike, "#3f5a24", "#c8d89a"), paint(barb(0.24, 0.4), "#7a8f4a"), paint(barb(0.3, 2.5), "#7a8f4a"), paint(barb(0.2, 4.4), "#7a8f4a")]);
}

const shard = (): THREE.BufferGeometry =>
  mergeGeometries([
    paint(crystalShape().clone().rotateX(-Math.PI / 2).scale(0.12, 0.12, 0.26).translate(0, 0, 0.12), "#7fc8f2", "#f4fdff"),
    paint(crystalShape().clone().rotateX(-Math.PI / 2 + 0.5).scale(0.05, 0.05, 0.13).translate(0.04, 0.05, 0.28), "#9ad8f8", "#f4fdff"),
    paint(crystalShape().clone().rotateX(-Math.PI / 2 - 0.45).scale(0.045, 0.045, 0.11).translate(-0.04, -0.045, 0.3), "#9ad8f8", "#f4fdff"),
  ]);

const rocket = (): THREE.BufferGeometry =>
  mergeGeometries([
    paint(rod(0.05, 0.012, 0.16, -0.06, 10), "#5a6440"),
    paint(rod(0.03, 0.05, 0.1, 0.07, 10), "#5a6440"),
    paint(rod(0.017, 0.017, 0.4, 0.3), "#7d7a6a"),
    ...[0, 1].map((i) => paint(new THREE.BoxGeometry(0.2, 0.006, 0.1).translate(0, 0, 0.46).rotateZ((i * Math.PI) / 2), "#3a3d36")),
  ]);
const nade = (): THREE.BufferGeometry =>
  mergeGeometries([paint(new THREE.SphereGeometry(0.06, 12, 9).scale(1, 1, 1.25), "#5f6e42"), paint(rod(0.022, 0.026, 0.05, 0.085), "#34373c")]);

const SHAPES: Record<DartKind, () => THREE.BufferGeometry> = { arrow, knife, thorn, shard, rocket, nade };
const made = new Map<DartKind, THREE.BufferGeometry>();
export function dartShape(kind: DartKind): THREE.BufferGeometry {
  let g = made.get(kind);
  if (!g) {
    g = SHAPES[kind]();
    g.userData.shared = true; // (screen.ts)
    made.set(kind, g);
  }
  return g;
}

type Stuck = { kind: DartKind; matrix: THREE.Matrix4; until: number };

export class Darts {
  private meshes = new Map<DartKind, THREE.InstancedMesh>();
  private counts = new Map<DartKind, number>();
  private stuck: Stuck[] = [];
  private parent: THREE.Object3D;
  private at = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private spinning = new THREE.Matrix4();

  constructor(parent: THREE.Object3D) {
    this.parent = parent;
  }

  private mesh(kind: DartKind): THREE.InstancedMesh {
    let mesh = this.meshes.get(kind);
    if (!mesh) {
      const ice = kind === "shard";
      const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...(ice ? { emissive: "#3f9fd8", emissiveIntensity: 0.55 } : {}) });
      mesh = new THREE.InstancedMesh(dartShape(kind), material, MOST);
      mesh.name = `darts ${kind}`;
      mesh.frustumCulled = false;
      mesh.castShadow = !ice;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.set(kind, mesh);
      this.parent.add(mesh);
    }
    return mesh;
  }

  // Pointing the way it's going; spin turns it round that line (or, for a
  // knife, head over heels).
  private pose(kind: DartKind, at: THREE.Vector3, going: THREE.Vector3, spin: number, size: number): THREE.Matrix4 {
    this.m.lookAt(this.ahead.set(0, 0, 0), going, Math.abs(going.y) > 0.99 * going.length() ? this.at.set(1, 0, 0) : this.at.set(0, 1, 0));
    this.m.multiply(kind === "knife" || kind === "nade" ? this.spinning.makeRotationX(-spin) : this.spinning.makeRotationZ(spin));
    if (kind === "knife") this.m.multiply(this.spinning.makeTranslation(0, 0, -0.2));
    this.m.scale(this.at.setScalar(size)).setPosition(at);
    return this.m;
  }

  begin(): void {
    this.counts.clear();
  }

  private put(kind: DartKind, matrix: THREE.Matrix4): void {
    const n = this.counts.get(kind) ?? 0;
    if (n >= MOST) return;
    this.mesh(kind).setMatrixAt(n, matrix);
    this.counts.set(kind, n + 1);
  }

  add(kind: DartKind, at: THREE.Vector3, going: THREE.Vector3, spin: number, size = 1): void {
    this.put(kind, this.pose(kind, at, going, spin, size));
  }

  // It hit a wall and stays there.
  stick(kind: DartKind, at: THREE.Vector3, going: THREE.Vector3, size = 1, ms = 7000): void {
    const deep = at.clone().addScaledVector(going.clone().normalize(), kind === "arrow" ? 0.07 : 0.05);
    this.stuck.push({ kind, matrix: this.pose(kind, deep, going, 0.6, size).clone(), until: performance.now() + ms });
    if (this.stuck.length > MOST / 2) this.stuck.shift();
  }

  end(): void {
    const now = performance.now();
    this.stuck = this.stuck.filter((s) => s.until > now);
    for (const s of this.stuck) this.put(s.kind, s.matrix);
    for (const [kind, mesh] of this.meshes) {
      mesh.count = this.counts.get(kind) ?? 0;
      mesh.visible = mesh.count > 0;
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear(): void {
    this.stuck = [];
  }

  // Get their shaders ready ahead of time.
  warmUp(): void {
    for (const kind of Object.keys(SHAPES) as DartKind[]) this.mesh(kind).visible = false;
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      mesh.removeFromParent();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.meshes.clear();
  }
}
