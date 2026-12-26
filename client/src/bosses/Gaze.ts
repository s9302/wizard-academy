// The Basilisk's gaze, on your screen: the edges turn yellow while you're
// looking its way as its eyes start to glow, so you know to turn round.
// (Whether it hurts you is up to the server: Boss.ts.)

import * as THREE from "three";
import { BASILISK } from "../../../shared/src/bosses.ts";
import { sound } from "../audio/Sound.ts";
import { easing } from "../motion/ease.ts";

const ahead = new THREE.Vector3();
const to = new THREE.Vector3();

export class Gaze {
  private readonly el = document.createElement("div");
  private k = 0;
  private warned = false;

  constructor(hud: HTMLElement) {
    this.el.id = "gaze";
    this.el.textContent = "Look away!";
    hud.appendChild(this.el);
  }

  // open: its eyes, 0..1. eyes: where they are.
  update(open: number, staring: boolean, eyes: THREE.Vector3, camera: THREE.Camera, now: number, dt: number): void {
    camera.getWorldDirection(ahead).setY(0).normalize();
    to.subVectors(eyes, camera.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
    const facing = ahead.dot(to) > BASILISK.gazeCos;
    const want = facing ? Math.min(1, open * (staring ? 1 : 1.6)) : 0;
    this.k += (want - this.k) * easing(want > this.k ? 12 : 7, dt);
    if (open > 0.1 && !this.warned) sound.fx("sting", { rate: 1.5, volume: 0.6 });
    this.warned = open > 0.1;
    this.el.style.opacity = this.k < 0.01 ? "0" : String(this.k * (0.88 + 0.12 * Math.sin(now / 60)));
    this.el.classList.toggle("open", staring);
  }

  dispose(): void {
    this.el.remove();
  }
}
