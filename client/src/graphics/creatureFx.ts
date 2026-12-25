// What monsters and bosses have in common to look at (besides how they move).

import * as THREE from "three";
import { sound } from "../audio/Sound.ts";
import { clamp } from "../motion/ease.ts";
import { particles } from "./Particles.ts";

// Red while it draws back, and brighter for a moment when it's hit.
const WINDUP = new THREE.Color("#5a1010");
const HURT = new THREE.Color("#ff3030");
const tint = new THREE.Color();
export function redden(mats: THREE.MeshLambertMaterial[], windup: number, sinceHurt: number): void {
  tint.copy(WINDUP).multiplyScalar(windup).lerp(HURT, clamp((190 - sinceHurt) / 100, 0, 1));
  for (const m of mats) m.emissive.copy(tint);
}

// A heavy foot (or fist) comes down: dust, and a thud. x, z: from its middle;
// height: of its middle above the floor; hard: 0..1.
export function stomp(root: THREE.Object3D, height: number, x: number, z: number, hard: number, big = 1): void {
  const [sin, cos] = [Math.sin(root.rotation.y), Math.cos(root.rotation.y)];
  const at: [number, number, number] = [root.position.x + x * cos + z * sin, root.position.y - height + 0.1, root.position.z - x * sin + z * cos];
  particles.emit({ at, count: Math.round(3 + 24 * hard * hard * big), color: "#a8a3b5", color2: "#6b6577", speed: 0.7 + 3 * hard, up: 0.5 + 1.2 * hard, spread: 0.5 * big, life: 0.6, size: 0.2 * big, gravity: 5 });
  sound.play("softHeavy", { at, rate: 0.62, volume: 0.1 + 0.45 * hard * hard });
}
