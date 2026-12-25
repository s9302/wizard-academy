// Robes and skirts that move with the legs under them.
//
// Game-dev note: real cloth is a simulation, and too much work for a crowd.
// This only answers one question for each point of the cloth, many times a
// second: where do the legs push it to? Legs count as rows of balls. At each
// height, the cloth is a rubber band around the balls there (and around the
// waist-shaped cone it hangs in by itself): for each of 14 directions, the
// ball that sticks out furthest that way holds the band. It's pushed out at
// once and falls back slowly, which is most of what cloth looks like.

import * as THREE from "three";

export type Leg = { hip: THREE.Vector3; knee: THREE.Vector3; ankle: THREE.Vector3; toes: THREE.Vector3 };

const AROUND = 14;
const DOWN = 6; // rings of points from the waist to the hem
const WAIST = 0.178;
const FLAT = 0.82; // narrower front to back, like a body
const BALLS = 10; // along each leg: 5 on the thigh (with the knee), 4 on the shin, 1 at the toes
const THIGH_BALLS = 5;
const THICK = [0.088, 0.098, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.09]; // how big each is, with a bit of room
const HANG = 0.45; // cloth pushed out hangs from there, coming back in at most this steeply
const LAP = 0.085; // cloth lies this far above the middle of a raised thigh
const LAP_ROWS = 2;

const COLS = AROUND + 1; // (the last point of a ring is the first one again)
const SIN = Array.from({ length: COLS }, (_, i) => Math.sin(((i % AROUND) / AROUND) * Math.PI * 2));
const COS = Array.from({ length: COLS }, (_, i) => Math.cos(((i % AROUND) / AROUND) * Math.PI * 2));
// On an oval (FLAT times as deep as it's wide), the point that sticks out
// furthest in each direction: how far out, and how far along.
const OVAL = SIN.map((s, i) => Math.hypot(s, COS[i] * FLAT));
const SLIDE = SIN.map((s, i) => ((1 - FLAT * FLAT) * s * COS[i]) / OVAL[i]);
const balls = new Float32Array(BALLS * 2 * 3);
const near = new Float32Array(BALLS * 2 * 4); // those at one height: x, z, how far they stick out, how high cloth lies on it

export class Skirt {
  readonly mesh: THREE.Mesh;
  private readonly top: number;
  private readonly length: number;
  private readonly flare: number;
  // Each point: how far out it is in its own direction, how far along (to its right), and how much lifted.
  private readonly out = new Float32Array(COLS * (DOWN + 1));
  private readonly along = new Float32Array(COLS * (DOWN + 1));
  private readonly lift = new Float32Array(COLS * (DOWN + 1));
  private readonly pinned: { o: THREE.Object3D; index: number }[] = [];

  constructor(material: THREE.Material, top: number, length: number, flare: number) {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(WAIST, WAIST + flare, length, AROUND, DOWN, true), material);
    this.mesh.castShadow = true;
    this.mesh.userData.apart = true; // (fuse.ts)
    this.mesh.position.y = top;
    this.mesh.frustumCulled = false; // (its shape changes; the check would use the old one)
    this.top = top;
    this.length = length;
    this.flare = flare;
    for (let row = 0; row <= DOWN; row++) {
      for (let i = 0; i < COLS; i++) {
        const base = this.rest(row / DOWN);
        this.out[row * COLS + i] = base * OVAL[i];
        this.along[row * COLS + i] = base * SLIDE[i];
      }
    }
    this.lay(1);
  }

  // Something sewn on (a leaf at the hem) goes along with it. down: 0 the waist, 1 the hem.
  pin(what: THREE.Object3D, angle: number, down: number): void {
    const i = Math.round((((angle / (Math.PI * 2)) % 1) + 1) * AROUND) % AROUND;
    const o = new THREE.Group().add(what);
    this.pinned.push({ o, index: Math.round(down * DOWN) * COLS + i });
    this.mesh.add(o);
    this.lay(1);
  }

  // What moves with it (each holds one thing that was pinned).
  get pins(): THREE.Object3D[] {
    return this.pinned.map((p) => p.o);
  }

  private rest(t: number): number {
    return WAIST + this.flare * t;
  }

  // ground: how far down the ground is from the hips (cloth lies on it, not in
  // it). blowZ/blowX: the hem is blown this way (m). riding: gathered on a broom.
  drape(legs: Leg[], ground: number, blowZ: number, blowX: number, dt: number, riding: number): void {
    for (let i = 0; i < 2; i++) {
      const l = legs[i];
      for (let b = 0; b < BALLS; b++) {
        const from = b < 5 ? l.hip : b < 9 ? l.knee : l.toes;
        const to = b < 5 ? l.knee : b < 9 ? l.ankle : l.toes;
        const at = b < 5 ? b / 4 : (b - 4) / 4;
        const o = (i * BALLS + b) * 3;
        balls[o] = from.x + (to.x - from.x) * at;
        balls[o + 1] = from.y + (to.y - from.y) * at;
        balls[o + 2] = from.z + (to.z - from.z) * at;
      }
    }
    const room = this.top - ground - 0.03;
    const fits = Math.min(1, room / this.length); // sitting down: it bunches up
    const drop = (this.length * fits) / DOWN;
    const slow = 1 - Math.exp(-dt * 9);
    const quick = 1 - Math.exp(-dt * 26);
    for (let row = 1; row <= DOWN; row++) {
      const t = row / DOWN;
      const y = this.top - this.length * t * fits;
      const base = this.rest(t) + (1 - fits) * 0.12 * t - riding * 0.06 * t;
      // Which balls are at this height (the cloth goes straight from ring to
      // ring, so anything within reach of one counts), and how wide they are here.
      let n = 0;
      for (let b = 0; b < balls.length; b += 3) {
        const no = (b / 3) % BALLS;
        const r = THICK[no];
        const up = Math.max(0, Math.abs(balls[b + 1] - y) - drop * 0.5);
        const lap = row <= LAP_ROWS && no < THIGH_BALLS ? Math.max(0, Math.min(balls[b + 1] + LAP, no < 2 ? this.top - 0.045 : 1) - y) : 0;
        if (up >= r && !(lap > 0 && lap < 0.4)) continue;
        near[n] = balls[b];
        near[n + 1] = balls[b + 2];
        near[n + 2] = up >= r ? r * 0.7 : Math.sqrt(r * r - up * up);
        near[n + 3] = lap;
        n += 4;
      }
      const wind = t * t;
      for (let i = 0; i < AROUND; i++) {
        const at = row * COLS + i;
        const s = SIN[i];
        const c = COS[i];
        let want = base * OVAL[i] + (blowX * s + blowZ * c) * wind;
        let beside = base * SLIDE[i];
        let raised = 0;
        const above = this.out[at - COLS] - HANG * drop;
        if (above > want) {
          want = above;
          beside = this.along[at - COLS];
        }
        for (let b = 0; b < n; b += 4) {
          const far = near[b] * s + near[b + 1] * c + near[b + 2];
          if (far <= want) continue;
          want = far;
          beside = near[b] * c - near[b + 1] * s;
          raised = near[b + 3];
        }
        this.out[at] = want > this.out[at] ? want : this.out[at] + (want - this.out[at]) * slow;
        this.along[at] += (beside - this.along[at]) * quick;
        this.lift[at] += (raised - this.lift[at]) * quick;
      }
    }
    this.lay(fits);
  }

  private lay(fits: number): void {
    const p = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const xyz = p.array;
    for (let row = 0; row <= DOWN; row++) {
      const y = -this.length * (row / DOWN) * fits;
      for (let i = 0; i < COLS; i++) {
        const at = row * COLS + (i % AROUND);
        const to = (row * COLS + i) * 3;
        const r = this.out[at];
        const b = this.along[at];
        xyz[to] = SIN[i] * r + COS[i] * b;
        xyz[to + 1] = y + this.lift[at];
        xyz[to + 2] = COS[i] * r - SIN[i] * b;
      }
    }
    p.needsUpdate = true;
    for (const { o, index } of this.pinned) o.position.set(p.getX(index) * 1.03, p.getY(index), p.getZ(index) * 1.03);
  }
}
