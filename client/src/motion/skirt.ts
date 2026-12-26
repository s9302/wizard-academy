// Robes and skirts that move with the legs under them.
//
// Game-dev note: real cloth is a simulation, and too much work for a crowd.
// This only answers one question for each point of the cloth, many times a
// second: where do the legs push it to? Legs count as rows of balls. At each
// height, the cloth is a rubber band around the balls there (and around the
// waist-shaped cone it hangs in by itself): for each of 14 directions, the
// ball that sticks out furthest that way holds the band. It's pushed out at
// once and falls back slowly, which is most of what cloth looks like.
//
// What you see is a model with real folds (models/lib/clothes.py). Each of its
// corners hangs from the four nearest of these points, the way an arm's
// corners hang from the shoulder and the elbow (see figure.ts).

import * as THREE from "three";
import { HIPS_Y } from "./rig.ts";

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

export const SKIRT_POINTS = AROUND * DOWN; // (the ring at the waist goes with the hips)
const SIN = Array.from({ length: AROUND }, (_, i) => Math.sin((i / AROUND) * Math.PI * 2));
const COS = Array.from({ length: AROUND }, (_, i) => Math.cos((i / AROUND) * Math.PI * 2));
// On an oval (FLAT times as deep as it's wide), the point that sticks out
// furthest in each direction: how far out, and how far along.
const OVAL = SIN.map((s, i) => Math.hypot(s, COS[i] * FLAT));
const SLIDE = SIN.map((s, i) => ((1 - FLAT * FLAT) * s * COS[i]) / OVAL[i]);
const balls = new Float32Array(BALLS * 2 * 3);
const near = new Float32Array(BALLS * 2 * 4); // those at one height: x, z, how far they stick out, how high cloth lies on it

const POINTS = AROUND * (DOWN + 1);
const GIVE = 1.06; // cloth stretches this much and no more
const spots = new Float32Array(POINTS * 3); // where they are, below the waist's middle
const path = new Float32Array((DOWN + 1) * 3);
const steps = new Float32Array(DOWN + 1);
const frame = new Float32Array(9);

export class Skirt {
  readonly points = SKIRT_POINTS;
  private readonly top: number;
  private readonly length: number;
  private readonly flare: number;
  private readonly wide: number;
  private fits = 1;
  // Each point: how far out it is in its own direction, how far along (to its right), and how much lifted.
  private readonly out = new Float32Array(POINTS);
  private readonly along = new Float32Array(POINTS);
  private readonly lift = new Float32Array(POINTS);
  // Hanging still: where each one is, and which way its cloth faces (three directions).
  private readonly still = new Float32Array(POINTS * 3);
  private readonly faces = new Float32Array(POINTS * 9);

  // wide: how much wider it hangs by itself, on a body of another build.
  constructor(top: number, length: number, flare: number, wide = 1) {
    this.top = top;
    this.length = length;
    this.flare = flare;
    this.wide = wide;
    for (let row = 0; row <= DOWN; row++) {
      for (let i = 0; i < AROUND; i++) {
        const base = this.rest(row / DOWN);
        this.out[row * AROUND + i] = base * OVAL[i];
        this.along[row * AROUND + i] = base * SLIDE[i];
      }
    }
    this.lay();
    this.still.set(spots);
    for (let at = AROUND; at < POINTS; at++) {
      face(at);
      this.faces.set(frame, at * 9);
    }
  }

  private rest(t: number): number {
    return (WAIST + this.flare * t) * this.wide;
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
        const at = row * AROUND + i;
        const s = SIN[i];
        const c = COS[i];
        let want = base * OVAL[i] + (blowX * s + blowZ * c) * wind;
        let beside = base * SLIDE[i];
        let raised = 0;
        const above = this.out[at - AROUND] - HANG * drop;
        if (above > want) {
          want = above;
          beside = this.along[at - AROUND];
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
    this.fits = fits;
  }

  private lay(): void {
    for (let row = 0, at = 0; row <= DOWN; row++) {
      const y = -this.length * (row / DOWN) * this.fits;
      for (let i = 0; i < AROUND; i++, at++) {
        const r = this.out[at];
        const b = this.along[at];
        spots[at * 3] = SIN[i] * r + COS[i] * b;
        spots[at * 3 + 1] = y + this.lift[at];
        spots[at * 3 + 2] = COS[i] * r - SIN[i] * b;
      }
    }
    // That's the way the cloth takes, over the legs and down. It only gets as
    // far as it's long: a tunic stops halfway along a bent leg, and the hem of
    // a robe rises in a long stride.
    const long = Math.hypot(this.length, this.flare) * GIVE;
    for (let i = 0; i < AROUND; i++) {
      let total = 0;
      for (let row = 0; row <= DOWN; row++) {
        const at = (row * AROUND + i) * 3;
        for (let k = 0; k < 3; k++) path[row * 3 + k] = spots[at + k];
        if (row) total += (steps[row] = Math.hypot(path[row * 3] - path[row * 3 - 3], path[row * 3 + 1] - path[row * 3 - 2], path[row * 3 + 2] - path[row * 3 - 1]));
      }
      const far = Math.min(total, long);
      for (let row = 1, on = 1, before = 0; row <= DOWN; row++) {
        const want = (far * row) / DOWN;
        while (on < DOWN && before + steps[on] < want) before += steps[on++];
        const t = Math.min(1, (want - before) / (steps[on] || 1));
        const at = (row * AROUND + i) * 3;
        for (let k = 0; k < 3; k++) spots[at + k] = path[on * 3 - 3 + k] + (path[on * 3 + k] - path[on * 3 - 3 + k]) * t;
      }
    }
  }

  // How each point moves the cloth around it, as SKIRT_POINTS matrices. hips:
  // where the hips are in the world.
  write(hips: THREE.Matrix4, to: Float32Array, from: number): void {
    this.lay();
    const h = hips.elements;
    const { still, faces, top } = this;
    for (let at = AROUND, o = from; at < POINTS; at++, o += 16) {
      face(at);
      // Turned from the way it faced to the way it faces...
      const f = at * 9;
      const [x, y, z] = [still[at * 3], still[at * 3 + 1] + top + HIPS_Y, still[at * 3 + 2]];
      let [px, py, pz] = [spots[at * 3], spots[at * 3 + 1] + top, spots[at * 3 + 2]];
      for (let c = 0; c < 3; c++) {
        const a = faces[f + c];
        const b = faces[f + 3 + c];
        const n = faces[f + 6 + c];
        const m0 = frame[0] * a + frame[3] * b + frame[6] * n;
        const m1 = frame[1] * a + frame[4] * b + frame[7] * n;
        const m2 = frame[2] * a + frame[5] * b + frame[8] * n;
        const k = c === 0 ? x : c === 1 ? y : z;
        px -= m0 * k;
        py -= m1 * k;
        pz -= m2 * k;
        to[o + c * 4] = h[0] * m0 + h[4] * m1 + h[8] * m2;
        to[o + c * 4 + 1] = h[1] * m0 + h[5] * m1 + h[9] * m2;
        to[o + c * 4 + 2] = h[2] * m0 + h[6] * m1 + h[10] * m2;
        to[o + c * 4 + 3] = 0;
      }
      // ...and moved from where it was to where it is.
      to[o + 12] = h[0] * px + h[4] * py + h[8] * pz + h[12];
      to[o + 13] = h[1] * px + h[5] * py + h[9] * pz + h[13];
      to[o + 14] = h[2] * px + h[6] * py + h[10] * pz + h[14];
      to[o + 15] = 1;
    }
  }
}

// Which way the cloth faces at a point, from the points around it: along it to
// the right, up, and out.
function face(at: number): void {
  const row = Math.floor(at / AROUND) * AROUND;
  const i = at - row;
  const right = (row + ((i + 1) % AROUND)) * 3;
  const left = (row + ((i + AROUND - 1) % AROUND)) * 3;
  const above = (at - AROUND) * 3;
  const below = (at + AROUND < POINTS ? at + AROUND : at) * 3;
  const [ax, ay, az] = [spots[right] - spots[left], spots[right + 1] - spots[left + 1], spots[right + 2] - spots[left + 2]];
  let [ux, uy, uz] = [spots[above] - spots[below], spots[above + 1] - spots[below + 1], spots[above + 2] - spots[below + 2]];
  let k = 1 / (Math.hypot(ux, uy, uz) || 1);
  ux *= k;
  uy *= k;
  uz *= k;
  let [nx, ny, nz] = [ay * uz - az * uy, az * ux - ax * uz, ax * uy - ay * ux];
  k = 1 / (Math.hypot(nx, ny, nz) || 1);
  nx *= k;
  ny *= k;
  nz *= k;
  frame[0] = uy * nz - uz * ny;
  frame[1] = uz * nx - ux * nz;
  frame[2] = ux * ny - uy * nx;
  frame[3] = ux;
  frame[4] = uy;
  frame[5] = uz;
  frame[6] = nx;
  frame[7] = ny;
  frame[8] = nz;
}
