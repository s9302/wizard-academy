// What people do to the lake: splashes, the rings their strokes leave, bubbles.

import type { Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { particles } from "../graphics/Particles.ts";

const UP: Vec3 = [0, 1, 0];
const FOAM = "#e8f6fb";
const SPRAY = "#9fc9d8";

const rings = (at: Vec3, size: number, grow: number, life: number, alpha: number, delay = 0): void =>
  particles.emit({ at, kind: "ring", lies: UP, count: 1, even: true, color: FOAM, solid: 0.5, lit: 1, size, grow, life, alpha, delay });

// Into the water at (x, z), at this many m/s; y: its surface.
export function splash(x: number, y: number, z: number, speed: number): void {
  const k = Math.min(1, speed / 14);
  const at: Vec3 = [x, y + 0.04, z];
  sound.fx("splash", { at, volume: 0.35 + 0.65 * k, rate: 1.35 - 0.5 * k });
  particles.emit({ at, kind: "chip", count: 14 + 34 * k, color: FOAM, color2: SPRAY, solid: 0.9, lit: 1, ring: 0.35, out: 1 + 1.6 * k, speed: 0.9, up: 2.2 + 4.6 * k, gravity: 12, size: 0.05 + 0.03 * k, grow: 0.6, spin: 6, life: 0.7 + 0.5 * k });
  particles.emit({ at, kind: "smoke", count: 6 + 8 * k, color: FOAM, color2: SPRAY, solid: 0.6, lit: 1, alpha: 0.5, ring: 0.3, out: 0.8, up: 1 + 2 * k, gravity: 6, drag: 1, size: 0.35, grow: 2, life: 0.6 });
  rings(at, 0.5, 4 + 3 * k, 1.1, 0.6);
  rings(at, 0.35, 4 + 3 * k, 1.5, 0.4, 0.25);
  if (k > 0.25) bubbles([x, y - 1.1, z], 10 + 20 * k);
}

// Something small and quick through the surface at (x, z); k: how big, 0..1.
// hot: it was on fire (steam).
export function plop(x: number, y: number, z: number, k: number, hot = false): void {
  const at: Vec3 = [x, y + 0.04, z];
  sound.fx(hot ? "fizzle" : "splash", { at, volume: 0.25 + 0.4 * k, rate: hot ? 0.8 : 1.7 });
  particles.emit({ at, kind: "chip", count: 5 + 14 * k, color: FOAM, color2: SPRAY, solid: 0.9, lit: 1, ring: 0.1, out: 0.5 + k, speed: 0.5, up: 1.6 + 3 * k, gravity: 12, size: 0.04, grow: 0.6, spin: 6, life: 0.6 });
  rings(at, 0.25, 4, 0.9, 0.5);
  if (hot) particles.emit({ at, kind: "smoke", count: 6 + 12 * k, color: "#ffffff", color2: "#cfdbe0", solid: 0.5, lit: 1, alpha: 0.5, ring: 0.2, out: 0.7, up: 1.2, gravity: -0.8, drag: 1, size: 0.45, grow: 2.6, life: 1.3 });
}

// One stroke, at p: rings on the surface, or a few bubbles under it.
export function stroke(p: Vec3, depth: number): void {
  const at: Vec3 = [p[0], p[1] + depth + 0.03, p[2]];
  if (depth < 0.8) {
    sound.fx("stroke", { at, volume: 0.35 });
    rings(at, 0.45, 3.4, 1.3, 0.3);
    particles.emit({ at, kind: "chip", count: 5, color: FOAM, color2: SPRAY, solid: 0.9, lit: 1, spread: 0.5, speed: 0.5, up: 1.1, gravity: 9, size: 0.035, life: 0.45 });
  } else {
    sound.fx("stroke", { at: p, volume: 0.16, rate: 0.5 });
    bubbles([p[0], p[1] + 0.4, p[2]], 4);
  }
}

export function bubbles(at: Vec3, count: number): void {
  particles.emit({ at, count, color: "#bfeee8", color2: "#7fc4c0", spread: 0.35, speed: 0.25, up: 0.5, gravity: -0.9, drag: 1.2, wander: 0.12, size: 0.045, grow: 1.4, alpha: 0.7, life: 1.4 });
}
