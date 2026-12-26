// What the houses' own charms look like (shared/src/charms.ts, HOUSE_CHARMS):
// a mane of fire, eagle's wings, a flock of paper birds, flowers that grow
// where someone walks, and the snake they turn into. Charms.ts says when.
// Everything here is made of a few triangles in code: there's nothing to load.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const UP = new THREE.Vector3(0, 1, 0);

// Every corner of a shape in a color of its own, from where it is.
function tint(g: THREE.BufferGeometry, color: (p: THREE.Vector3, out: THREE.Color) => void): THREE.BufferGeometry {
  const p = g.getAttribute("position");
  const colors = new Float32Array(p.count * 3);
  const at = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    color(at.fromBufferAttribute(p, i), c);
    c.toArray(colors, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

// ---- Gryffindor: a mane ----

// Tongues of fire all round a face, in three rows. Its middle is the head's.
export function mane(): THREE.Group {
  const group = new THREE.Group();
  const [deep, bright, tip] = ["#b3200c", "#ff7a16", "#ffd75a"].map((c) => new THREE.Color(c));
  for (const [row, { n, from, long, wide, back }] of [
    { n: 17, from: 0.17, long: 0.2, wide: 0.05, back: 0.02 },
    { n: 15, from: 0.16, long: 0.27, wide: 0.062, back: 0.09 },
    { n: 13, from: 0.13, long: 0.3, wide: 0.07, back: 0.16 },
  ].entries()) {
    const tongues: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const turn = ((i + row * 0.5) / n) * Math.PI * 2;
      const l = long * (0.85 + 0.3 * Math.abs(Math.sin(i * 2.7 + row)));
      const g = new THREE.ConeGeometry(wide, l, 5, 4).translate(0, l / 2, 0);
      tint(g, (p, c) => {
        const k = p.y / l;
        if (k < 0.5) c.lerpColors(deep, bright, k * 2);
        else c.lerpColors(bright, tip, k * 2 - 1);
      });
      const p = g.getAttribute("position");
      for (let v = 0; v < p.count; v++) p.setX(v, p.getX(v) + 0.05 * Math.sin((p.getY(v) / l) * 2.6)); // (they curl)
      const out = new THREE.Vector3(Math.sin(turn), Math.cos(turn), 0.28 + row * 0.3).normalize();
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, out));
      g.translate(Math.sin(turn) * from, Math.cos(turn) * from * 1.1, back);
      tongues.push(g);
    }
    group.add(new THREE.Mesh(mergeGeometries(tongues), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, side: THREE.DoubleSide, toneMapped: false })));
    for (const g of tongues) g.dispose();
  }
  return group;
}
// It flickers. k: 0 none .. 1 all of it.
export function flicker(m: THREE.Group, now: number, k: number): void {
  for (const [i, row] of m.children.entries()) {
    row.scale.setScalar(k * (1 + 0.07 * Math.sin(now * 0.017 + i * 2.1) + 0.05 * Math.sin(now * 0.031 + i)));
    row.rotation.z = 0.09 * Math.sin(now * 0.006 + i * 2.4);
  }
}

// ---- Ravenclaw: wings ----

// Two eagle's wings of blue light. The middle is between the shoulder blades.
export function wings(): THREE.Group {
  const group = new THREE.Group();
  const [root, edge] = [new THREE.Color("#f4faff"), new THREE.Color("#2f6fe8")];
  const feathers: THREE.BufferGeometry[] = [];
  // From the shoulder out: rows of long feathers, and shorter ones over them.
  for (const [row, { n, long, wide }] of [{ n: 12, long: 0.95, wide: 0.1 }, { n: 10, long: 0.5, wide: 0.1 }, { n: 8, long: 0.26, wide: 0.1 }].entries()) {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const l = long * (0.55 + 0.6 * k);
      const g = new THREE.CircleGeometry(1, 9).scale(wide * (0.8 + 0.4 * k), l / 2, 1).translate(0, -l / 2, 0);
      tint(g, (p, c) => c.lerpColors(root, edge, Math.min(1, (-p.y / l) * 0.8 + row * 0.02)));
      // Along the arm of the wing: up and out, then level. The last ones point outward.
      g.rotateZ(0.08 + 1.35 * k * k);
      g.translate(0.08 + 1.05 * k, 0.45 * Math.sin(k * 2.1), 0.012 * row + 0.03 * k);
      feathers.push(g);
    }
  }
  const right = mergeGeometries(feathers);
  for (const g of feathers) g.dispose();
  for (const side of [1, -1]) {
    const wing = new THREE.Mesh(right, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, toneMapped: false }));
    wing.scale.x = side;
    const hinge = new THREE.Group();
    hinge.userData.side = side;
    hinge.add(wing);
    group.add(hinge);
  }
  return group;
}
// k: 0 folded away .. 1 spread. beat: how hard they beat (0: gliding).
export function flap(w: THREE.Group, now: number, k: number, beat: number): void {
  w.scale.setScalar(Math.max(0.01, k));
  const up = 0.12 + 0.1 * Math.sin(now * 0.004) + beat * 0.6 * Math.sin(now * 0.016);
  for (const hinge of w.children) {
    const side = hinge.userData.side as number;
    hinge.rotation.set(0, -side * 0.3 * (1.6 - k), side * (up - (1 - k)));
  }
}

// ---- Ravenclaw: paper birds ----

const FLOCK = 9;
let paper: THREE.BufferGeometry[] | null = null; // body, right wing, left wing
function bird(): THREE.BufferGeometry[] {
  if (paper) return paper;
  const fold = (...corners: number[][]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(corners.flat()), 3));
    g.computeVertexNormals();
    g.userData.shared = true; // (screen.ts)
    return g;
  };
  // It flies toward -z.
  const [nose, neck, back, tail, belly] = [[0, 0.05, -0.17], [0, 0.03, -0.07], [0, 0.02, 0.06], [0, 0.1, 0.17], [0, -0.05, 0]];
  paper = [
    fold(nose, neck, belly, neck, back, belly, back, tail, belly),
    fold([0, 0.03, -0.07], [0.19, 0.03, 0.03], [0, 0.02, 0.06]),
    fold([0, 0.03, -0.07], [0, 0.02, 0.06], [-0.19, 0.03, 0.03]),
  ];
  return paper;
}
export class Flock {
  readonly group = new THREE.Group();
  private parts: THREE.InstancedMesh[];
  private at = new THREE.Matrix4();
  private wing = new THREE.Matrix4();
  private turn = new THREE.Quaternion();
  private lean = new THREE.Euler(0, 0, 0, "YXZ");
  private spot = new THREE.Vector3();
  private big = new THREE.Vector3();

  constructor() {
    const sheet = new THREE.MeshStandardMaterial({ color: "#fbfaf4", emissive: "#5f7fc0", emissiveIntensity: 0.35, roughness: 0.9, side: THREE.DoubleSide, flatShading: true });
    this.parts = bird().map((g) => {
      const m = new THREE.InstancedMesh(g, sheet, FLOCK);
      m.frustumCulled = false; // (they fly about)
      this.group.add(m);
      return m;
    });
  }

  // Round whoever has their middle at the group's own.
  fly(now: number, size: number, k: number): void {
    for (let i = 0; i < FLOCK; i++) {
      const way = i % 3 === 0 ? -1 : 1;
      const t = way * now * (0.0011 + 0.00013 * i) + i * 2.4;
      const r = (0.8 + 0.12 * (i % 4) + 0.1 * Math.sin(now * 0.0013 + i)) * size;
      this.spot.set(Math.cos(t) * r, (0.15 + 0.13 * i - 0.25 * Math.sin(t + i) * (0.5 + 0.1 * i)) * size, Math.sin(t) * r);
      // (Nose along the circle, leaning into it.)
      this.lean.set(0.2 * Math.cos(t + i), -t + (way > 0 ? Math.PI : 0), way * 0.45);
      this.at.compose(this.spot, this.turn.setFromEuler(this.lean), this.big.setScalar(k * (0.85 + 0.05 * (i % 5)) * Math.sqrt(size)));
      this.parts[0].setMatrixAt(i, this.at);
      const beat = 0.25 + 0.65 * Math.sin(now * 0.018 + i * 1.7);
      this.parts[1].setMatrixAt(i, this.wing.makeRotationZ(beat).premultiply(this.at));
      this.parts[2].setMatrixAt(i, this.wing.makeRotationZ(-beat).premultiply(this.at));
    }
    for (const m of this.parts) m.instanceMatrix.needsUpdate = true;
  }
}

// ---- Hufflepuff: flowers ----

const BED = 80; // at most, for one person
const BLOOM_MS = 9000;
const PETALS = ["#ffd23e", "#ff9ac0", "#ffffff", "#b98cff", "#ff7f5a", "#8fc4ff"].map((c) => new THREE.Color(c));
let flower: { green: THREE.BufferGeometry; petals: THREE.BufferGeometry; heart: THREE.BufferGeometry } | null = null;
function flowerShapes() {
  if (flower) return flower;
  const stem = new THREE.CylinderGeometry(0.006, 0.009, 0.2, 5).translate(0, 0.1, 0);
  const leaf = (turn: number, y: number) => new THREE.SphereGeometry(1, 6, 4).scale(0.045, 0.006, 0.017).translate(0.045, 0, 0).rotateZ(0.6).translate(0, y, 0).rotateY(turn);
  const petal = (i: number) => new THREE.SphereGeometry(1, 7, 5).scale(0.034, 0.008, 0.021).translate(0.038, 0, 0).rotateZ(0.35).rotateY((i / 6) * Math.PI * 2).translate(0, 0.2, 0);
  flower = {
    green: mergeGeometries([stem, leaf(0, 0.05), leaf(2.6, 0.09)]),
    petals: mergeGeometries([0, 1, 2, 3, 4, 5].map(petal)),
    heart: new THREE.SphereGeometry(0.018, 8, 6).scale(1, 0.7, 1).translate(0, 0.208, 0),
  };
  for (const g of Object.values(flower)) g.userData.shared = true; // (screen.ts)
  return flower;
}
export class FlowerBed {
  readonly group = new THREE.Group();
  private parts: THREE.InstancedMesh[];
  private grown: { at: THREE.Vector3; turn: THREE.Quaternion; size: number; born: number }[] = [];
  private next = 0;
  private last = new THREE.Vector3(Infinity, 0, 0);
  private lastAt = 0;
  private m = new THREE.Matrix4();
  private big = new THREE.Vector3();

  constructor() {
    const { green, petals, heart } = flowerShapes();
    const paint = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    this.parts = [new THREE.InstancedMesh(green, paint("#4f9a3c"), BED), new THREE.InstancedMesh(petals, paint("#ffffff"), BED), new THREE.InstancedMesh(heart, paint("#f2b51d"), BED)];
    this.m.makeScale(0, 0, 0);
    for (const p of this.parts) {
      p.frustumCulled = false;
      for (let i = 0; i < BED; i++) p.setMatrixAt(i, this.m);
      this.group.add(p);
    }
    for (let i = 0; i < BED; i++) this.parts[1].setColorAt(i, PETALS[(i * 5 + (i >> 3)) % PETALS.length]);
  }

  // Do some grow here? floor: how high the ground is under a place near it
  // (null: none, they're in the air).
  walk(at: THREE.Vector3, size: number, now: number, floor: (p: THREE.Vector3) => number | null): void {
    const moved = Math.hypot(at.x - this.last.x, at.z - this.last.z);
    if (moved < 0.45 * size && now - this.lastAt < 900) return;
    this.last.copy(at);
    this.lastAt = now;
    for (let i = 0; i < 4; i++) {
      const turn = Math.random() * Math.PI * 2;
      const r = (0.22 + 0.5 * Math.random()) * size;
      const p = new THREE.Vector3(at.x + Math.cos(turn) * r, at.y, at.z + Math.sin(turn) * r);
      const y = floor(p);
      if (y === null) continue;
      p.y = y;
      const lean = new THREE.Euler((Math.random() - 0.5) * 0.5, Math.random() * 6.3, (Math.random() - 0.5) * 0.5);
      this.grown[this.next] = { at: p, turn: new THREE.Quaternion().setFromEuler(lean), size: (0.8 + 0.8 * Math.random()) * Math.sqrt(size), born: now + i * 70 };
      this.next = (this.next + 1) % BED;
    }
  }

  // k: 1, or down to 0 when it's nearly over.
  grow(now: number, k: number): void {
    for (const [i, f] of this.grown.entries()) {
      const t = now - f.born;
      const up = THREE.MathUtils.clamp(t / 450, 0, 1);
      const spring = up * (1 + 0.35 * Math.sin(up * Math.PI)); // (a little too far, and back)
      const left = THREE.MathUtils.clamp((BLOOM_MS - t) / 800, 0, 1);
      this.m.compose(f.at, f.turn, this.big.setScalar(f.size * spring * left * k));
      for (const p of this.parts) p.setMatrixAt(i, this.m);
    }
    for (const p of this.parts) p.instanceMatrix.needsUpdate = true;
  }
}

// ---- Slytherin: a snake ----

// A cobra, coiled up with its head raised, in place of whoever it was. It
// looks toward -z, like they did; its foot is where feet were.
export function serpent(): THREE.Group {
  const group = new THREE.Group();
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    // The coils: the tail outside on the ground, winding in and up.
    const k = i / 40;
    const turn = k * Math.PI * 5 + Math.PI * 0.5;
    const r = 0.56 - 0.26 * k;
    points.push(new THREE.Vector3(Math.cos(turn) * r, 0.05 + 0.3 * k * k + 0.05 * k, Math.sin(turn) * r));
  }
  for (const [y, z] of [[0.5, 0.2], [0.72, 0.13], [0.95, 0.1], [1.15, 0.04], [1.3, -0.06], [1.36, -0.16]]) points.push(new THREE.Vector3(0, y, z));
  const path = new THREE.CatmullRomCurve3(points);
  const [ALONG, ROUND] = [190, 12];
  const body = new THREE.TubeGeometry(path, ALONG, 1, ROUND);
  // Thin at the tail, thick in the coils, and flat and wide at the hood.
  const p = body.getAttribute("position");
  const v = new THREE.Vector3();
  const colors = new Float32Array(p.count * 3);
  const [dark, light, belly] = ["#17572f", "#3f9a4c", "#d9d79a"].map((c) => new THREE.Color(c));
  const color = new THREE.Color();
  for (let i = 0; i <= ALONG; i++) {
    const k = i / ALONG;
    const mid = path.getPointAt(k);
    const thick = 0.015 + 0.075 * Math.min(1, k * 3.2) * (1 - 0.35 * THREE.MathUtils.smoothstep(k, 0.86, 1));
    const hood = Math.exp(-(((k - 0.945) / 0.026) ** 2));
    for (let j = 0; j <= ROUND; j++) {
      const n = i * (ROUND + 1) + j;
      v.fromBufferAttribute(p, n).sub(mid);
      const front = k > 0.85 && v.z < -0.35;
      const under = k <= 0.85 && v.y < -0.5;
      const stripe = Math.sin(k * 210) > 0.2;
      if (front || under) color.copy(belly).multiplyScalar(stripe ? 1 : 0.86);
      else color.copy(stripe ? light : dark);
      color.toArray(colors, n * 3);
      v.multiplyScalar(thick);
      v.x *= 1 + 2.1 * hood;
      v.z *= 1 - 0.45 * hood;
      v.add(mid);
      p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  body.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  body.computeVertexNormals();
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  group.add(new THREE.Mesh(body, skin));
  const head = new THREE.Group();
  head.position.set(0, 1.37, -0.2);
  const skull = tint(new THREE.SphereGeometry(1, 18, 12).scale(0.095, 0.062, 0.145), (q, c) => c.copy(q.y < -0.02 ? belly : light));
  head.add(new THREE.Mesh(skull, skin));
  const eye = new THREE.MeshStandardMaterial({ color: "#ffd02e", emissive: "#ff9a00", emissiveIntensity: 0.5, roughness: 0.2 });
  const slit = new THREE.MeshBasicMaterial({ color: "#120a04" });
  const red = new THREE.MeshStandardMaterial({ color: "#c8213a", roughness: 0.5 });
  for (const side of [1, -1]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 8), eye);
    ball.position.set(side * 0.066, 0.026, -0.075);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), slit);
    pupil.scale.set(0.006, 0.017, 0.006);
    pupil.position.set(side * 0.082, 0.029, -0.086);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.004, 0.05), red);
    fork.position.set(side * 0.01, -0.02, -0.24);
    fork.rotation.y = -side * 0.4;
    head.add(ball, pupil, fork);
  }
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.004, 0.1), red);
  tongue.position.set(0, -0.02, -0.17);
  head.add(tongue);
  group.add(head);
  group.traverse((o) => (o.castShadow = o.receiveShadow = true));
  group.position.y = -0.9;
  return group;
}
