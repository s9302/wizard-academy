// The Sorting Hat on its stool: it dozes, looks round at whoever comes near,
// talks through the tear above its brim, and shouts.
//
// It's two still models (models/sorting.py). The upper one swings on a hinge at
// the back of the tear, and that's all there is to its mouth.

import * as THREE from "three";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import type { Sorting } from "../../../shared/src/sorting.ts";

export type HatParts = { top: THREE.Object3D; brim: THREE.Object3D };

const HINGE = new THREE.Vector3(0, 0.07, -0.17); // the back of the tear
const BIG = 1.3; // it was made for a big head
const WAKES = 5; // m: it notices you
const TURNS = 0.7; // how far it looks aside (radians)
const SHOUT = 1500; // ms
const PER_LETTER = 48; // ms of talking
const LONGEST = 5000;

export class SortingHat {
  readonly root = new THREE.Group();
  readonly at: Vec3; // its mouth
  readonly box: THREE.Box3;
  private body = new THREE.Group();
  private jaw = new THREE.Group();
  private yaw: number;
  private talks = { from: 0, until: 0 };
  private shouts = -Infinity;
  private open = 0;
  private awake = 0;
  private aside = 0;

  constructor(def: Sorting, parts: HatParts | null) {
    const [x, y, z] = def.pos;
    this.yaw = def.yaw;
    this.at = [x, y + def.seat + 0.15 * BIG, z];
    this.root.position.set(x, y + def.seat, z);
    this.box = new THREE.Box3(new THREE.Vector3(x - 0.5, y + def.seat, z - 0.5), new THREE.Vector3(x + 0.5, y + def.seat + 1.1, z + 0.5));
    this.root.scale.setScalar(BIG);
    this.root.add(this.body);
    this.jaw.position.copy(HINGE);
    this.body.add(this.jaw);
    if (!parts) return;
    parts.top.position.copy(HINGE).negate();
    this.jaw.add(parts.top);
    this.body.add(parts.brim);
  }

  // now: ms, as in update. ms: how long it takes (none: a guess).
  say(text: string, now: number, ms = Math.min(LONGEST, text.length * PER_LETTER)): void {
    this.talks = { from: now, until: now + ms };
  }
  shout(now: number): void {
    this.shouts = now;
    this.talks.until = 0;
  }

  update(now: number, dt: number, player: Vec3): void {
    const ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-dt * speed));
    const [dx, dz] = [player[0] - this.root.position.x, player[2] - this.root.position.z];
    const near = Math.hypot(dx, dz) < WAKES && Math.abs(player[1] - this.root.position.y) < 2;
    const talking = now < this.talks.until;
    const t = (now - this.shouts) / SHOUT; // 0..1: in the middle of a shout
    const loud = t >= 0 && t < 1 ? Math.sin(Math.min(1, t * 6) * (Math.PI / 2)) * (1 - Math.max(0, t - 0.6) / 0.4) : 0;
    this.awake = ease(this.awake, near || talking || loud ? 1 : 0, 3);
    // It turns to you, as far as it can.
    const to = Math.atan2(dx, dz) - this.yaw;
    const side = Math.atan2(Math.sin(to), Math.cos(to));
    this.aside = ease(this.aside, near ? Math.max(-TURNS, Math.min(TURNS, side)) : 0, 2.5);
    // Its mouth: syllables, with a breath now and then.
    const s = (now - this.talks.from) / 1000;
    const word = talking ? Math.max(0, Math.sin(s * 17) * 0.6 + Math.sin(s * 10.7 + 1) * 0.5) * (Math.sin(s * 2.6) > -0.85 ? 1 : 0) : 0;
    this.open = ease(this.open, Math.max(word * 0.24, loud * (0.5 + 0.05 * Math.sin(now * 0.05))), 26);
    this.jaw.rotation.x = -this.open;
    // Asleep it sags and breathes; awake it sits up; a shout lifts it off its stool.
    const breath = Math.sin(now * 0.0016) * 0.012;
    const tall = 0.95 + 0.05 * this.awake + breath + loud * 0.1;
    this.body.scale.set(1 + (1 - tall) * 0.5, tall, 1 + (1 - tall) * 0.5);
    this.body.position.y = loud * 0.05;
    this.body.rotation.set(0.05 * (1 - this.awake), this.yaw + this.aside, talking ? Math.sin(s * 2.1) * 0.05 : Math.sin(now * 0.0007) * 0.015);
  }
}
