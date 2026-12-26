// What monsters and bosses have in common to look at (besides how they move).

import * as THREE from "three";
import { sound } from "../audio/Sound.ts";
import { clamp } from "../motion/ease.ts";
import type { MonsterKind } from "../../../shared/src/monsters.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { debris, flames, smoke, sparks } from "./effects.ts";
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
  const k = hard * hard * big;
  smoke(at, "#b3a690", "#948873", { count: 1 + 5 * k, ring: 0.2 * big, out: (0.8 + 2 * hard) * big, speed: 0.2, up: 0.3, alpha: 0.2 + 0.3 * hard, size: (0.22 + 0.2 * hard) * big, grow: 2.2, life: 0.7 + 0.3 * big });
  if (k > 0.25) debris(at, "#a8a3b5", "#6b6577", { count: 7 * k, spread: 0.4 * big, speed: 1.2 + 1.4 * hard, up: 1.4 + 1.6 * hard, size: 0.06 * big, life: 0.7 });
  sound.play("softHeavy", { at, rate: 0.62, volume: 0.1 + 0.45 * hard * hard });
}

const IVORY: [string, string] = ["#efe6cf", "#a89a7c"];

// A monster's knocked out: a cloud of whatever it was made of.
const MADE_OF: Record<MonsterKind, [light: string, dark: string]> = {
  slime: ["#8fe89a", "#2f9a4a"],
  wolf: ["#8a7fa8", "#3f3858"],
  imp: ["#7a3a2a", "#2a1512"],
  golem: ["#b5b0c2", "#6b6577"],
  skeleton: ["#efe9d6", "#a89f86"],
  zombie: ["#8fa77c", "#4d5a44"],
  witch: ["#5a3a78", "#1e1430"],
  dragon: ["#8a3a2a", "#2a1512"],
  pawn: IVORY,
  knight: IVORY,
  bishop: IVORY,
  rook: IVORY,
  queen: IVORY,
  king: IVORY,
  briar: ["#6f8f4a", "#2c4a26"],
};
export function knockedOut(kind: MonsterKind, at: Vec3, height: number): void {
  const [light, dark] = MADE_OF[kind];
  const big = Math.max(0.7, height);
  smoke(at, light, dark, { count: 9, spread: 0.8 * big, speed: 1.2 * big, size: 0.5 * big, life: 1.1, alpha: 0.6 });
  debris(at, light, dark, { count: kind === "wolf" || kind === "witch" ? 6 : 16, spread: 0.7 * big, speed: 2.8, up: 2.4, size: (kind === "golem" ? 0.14 : 0.09) * big });
  if (kind === "imp" || kind === "dragon") {
    flames(at, "#ffcc62", "#ff4a10", { count: 10 * big, spread: 0.7 * big, speed: 1.6 * big, size: 0.45 * big });
    sparks(at, "#fff0b8", "#ff5a14", { count: 18 * big, speed: 4.5 * big });
  } else if (kind === "witch") particles.emit({ at, kind: "wisp", count: 14, color: "#e2ccff", color2: "#8a3fe0", spread: 0.8, speed: 1, up: 1.2, swirl: 3, drag: 1.2, size: 0.55, grow: 1.4, spin: 2, life: 1.1 });
}

// A chessman breaks: big splinters of ivory, and its dust.
export function shatter(at: Vec3, height: number): void {
  debris(at, "#f4ecd6", "#b9ab8a", { count: 26, spread: height * 0.8, speed: 4, up: 3.6, size: 0.17 });
  smoke(at, "#efe6cf", "#a89a7c", { count: 10, spread: height, speed: 1.6, size: 0.7, grow: 2.4, life: 1.3, alpha: 0.5 });
}
