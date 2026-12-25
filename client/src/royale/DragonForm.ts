// Someone in Dragon Form: a young dragon where their body was, flying the way
// they fly.

import * as THREE from "three";
import { clamp, easing } from "../motion/ease.ts";
import { type Dragon, youngDragon } from "../motion/fliers.ts";
import { buildMonster } from "./monsterModels.ts";

export class DragonForm {
  readonly model = new THREE.Group(); // hang it on whoever it is
  readonly until: number; // performance.now()
  private mover: Dragon;
  private at: THREE.Vector3 | null = null;
  private speed = new THREE.Vector3(); // m/s
  private last = performance.now();

  constructor(ms: number) {
    this.until = performance.now() + ms;
    const { body, joints } = buildMonster("dragon");
    this.model.add(body);
    this.model.scale.setScalar(0.85);
    this.mover = youngDragon(joints);
  }

  // A blast of fire.
  breathe(): void {
    this.mover.act.strike("breath", performance.now());
  }

  update(): void {
    const who = this.model.parent;
    if (!who) return;
    const now = performance.now();
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    if (dt <= 0) return;
    const p = who.position;
    const moved = this.at ? p.clone().sub(this.at) : new THREE.Vector3();
    this.at = p.clone();
    if (moved.length() < Math.max(1.5, 45 * dt)) this.speed.lerp(moved.divideScalar(dt), easing(14, dt)); // (else it's a teleport)
    this.mover.update({ now, dt, x: p.x, y: p.y, z: p.z, yaw: who.rotation.y, vx: this.speed.x, vy: this.speed.y, vz: this.speed.z });
  }
}
