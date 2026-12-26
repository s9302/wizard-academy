// Eyes that look around and blink. It's a small thing, but nothing makes a
// face look more like a doll's than eyes that never move.

import * as THREE from "three";
import { clamp, easing, smooth } from "./ease.ts";

const BLINK_MS = 170;

export class Eyes {
  private readonly lidR: THREE.Object3D;
  private readonly lidL: THREE.Object3D;
  private readonly gaze: THREE.Vector2; // where the shader draws the irises
  private readonly rest: readonly [number, number]; // how far each lid is down in the expression they have just now (1: shut)
  private readonly shut: number; // how far one turns to shut (radians)
  private blinkAt = 0;
  private lookAt = 0;
  private readonly to = new THREE.Vector2();
  private last = 0;
  private closed = 0;

  constructor(lidR: THREE.Object3D, lidL: THREE.Object3D, gaze: THREE.Vector2, rest: readonly [number, number], shut: number) {
    this.lidR = lidR;
    this.lidL = lidL;
    this.gaze = gaze;
    this.rest = rest;
    this.shut = shut;
    this.close(0);
  }

  // glance: how far the head is turned to look at something (the eyes go further).
  update(now: number, glance: number, dead: boolean): void {
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    if (now > this.blinkAt + BLINK_MS) this.blinkAt = now + (Math.random() < 0.15 ? 90 : 1500 + Math.random() * 4200); // (now and then twice)
    const k = (now - this.blinkAt) / BLINK_MS;
    const blink = k > 0 && k < 1 ? smooth(Math.min(k / 0.35, (1 - k) / 0.65)) : 0;
    this.closed += ((dead ? 1 : 0) - this.closed) * easing(6, dt);
    this.close(Math.max(blink, this.closed));
    // Eyes jump from one thing to the next.
    if (now > this.lookAt) {
      this.lookAt = now + 700 + Math.random() * 2600;
      const away = Math.random() < 0.55 ? 0.03 : 0.16;
      this.to.set((Math.random() * 2 - 1) * away, (Math.random() * 2 - 1) * away * 0.5);
    }
    // (+x is their own right.)
    const x = clamp(this.to.x - glance * 0.18, -0.24, 0.24);
    this.gaze.x += (x - this.gaze.x) * easing(38, dt);
    this.gaze.y += (this.to.y - this.gaze.y) * easing(38, dt);
  }

  private close(k: number): void {
    this.lidR.rotation.x = -(this.rest[0] + (1 - this.rest[0]) * k) * this.shut;
    this.lidL.rotation.x = -(this.rest[1] + (1 - this.rest[1]) * k) * this.shut;
  }
}
