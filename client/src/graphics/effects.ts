// Recipes for effects: explosions, impacts, shockwaves, healing light. Each is
// a few layers of particles (Particles.ts) and a flash of real light.
//
// Game-dev note: one burst of dots never looks like an explosion. What reads
// as one is several things at different speeds: a flash gone in a tenth of a
// second, a blast ring, fire that turns into smoke, sparks flying farther
// than the fire, stones falling, and a black mark that stays behind.

import { isNade } from "../../../shared/src/guns.ts";
import * as THREE from "three";
import type { SpellId } from "../../../shared/src/combat.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { fancy } from "../quality.ts";
import { lights } from "./lightPool.ts";
import { type Emit, particles } from "./Particles.ts";
import { spellHits } from "../looks/impacts.ts";
import { oldSprites } from "../looks/oldSprites.ts";

// How much larger than usual the effect being set off is, and how high the
// ground is there, if it's near any.
let scale = 1;
let ground: number | undefined;
const emit = (e: Emit): void => {
  const grown = scale === 1 ? e : { ...e, size: (e.size ?? 0.2) * scale, speed: (e.speed ?? 0) * scale, up: (e.up ?? 0) * scale, spread: (e.spread ?? 0) * scale, dir: e.dir?.clone().multiplyScalar(scale) };
  particles.emit(ground === undefined || e.lies || e.to ? grown : { floor: ground, ...grown });
};
const NONE = new THREE.Vector3();
const UP: Vec3 = [0, 1, 0];
const lift = (p: Vec3, y: number): Vec3 => [p[0], p[1] + y, p[2]];
const along = (n: Vec3, k: number) => new THREE.Vector3(...n).multiplyScalar(k);

// Colors of each spell, hot to cool.
export const SPARKS: Record<SpellId, [core: string, edge: string]> = {
  bolt: ["#d9c2ff", "#7a35ff"],
  frost: ["#eefcff", "#52b8ff"],
  spark: ["#fff9c8", "#ffc81a"],
  fireball: ["#ffc65a", "#ff5a14"],
  arrow: ["#fff3d6", "#c9a36b"],
  holy: ["#fff6d8", "#ffbf3a"],
  thorn: ["#d8ffb0", "#4fae3a"],
  ember: ["#ffc65a", "#ff5a14"],
  hex: ["#eab8ff", "#8a1fff"],
  flame: ["#ffcc62", "#ff4a10"],
  knife: ["#ffffff", "#9aa3b8"],
  rocket: ["#ffc65a", "#ff5a14"],
  shell: ["#ffe0a0", "#c98a4a"],
  frag: ["#cfd8a8", "#6f7f4a"],
  flashbang: ["#ffffff", "#b8c4dc"],
  smokenade: ["#dfe4ee", "#8a93a6"],
  molotov: ["#ffc65a", "#ff5a14"],
};

// ---- Building blocks ----

// A flash: gone before you can look at it.
export function flash(at: Vec3, color: string, size: number, light = 20, ms = 220): void {
  emit({ at, count: 1, even: true, color, size, grow: 1.7, life: 0.13 });
  lights.flash(at, color, light, 4 + size * 3, ms);
}

// Glowing splinters that fly off and fall.
export function sparks(at: Vec3, color: string, color2: string, o: Partial<Emit> = {}): void {
  emit({ at, kind: "spark", count: 16, color, color2, speed: 6, size: 0.05, stretch: 0.045, life: 0.55, gravity: 9, drag: 1.4, grow: 0.7, ...o });
}

export function smoke(at: Vec3, color: string, color2: string, o: Partial<Emit> = {}): void {
  const flat = oldSprites(); // (the old look: a few large flat pictures)
  if (flat) return flat.smoke(new THREE.Vector3(...at).addScaledVector(o.dir ?? NONE, 0.3), (o.size ?? 0.5) * 1.5, o.life ?? 1.4, (o.alpha ?? 0.75) * 0.8, Math.ceil((o.count ?? 8) / 5));
  emit({ at, kind: "smoke", count: 8, color, color2, solid: 1, lit: 1, alpha: 0.75, speed: 0.9, up: 0.5, drag: 2, gravity: -0.35, size: 0.5, grow: 2.3, spin: 0.5, wander: 0.2, life: 1.4, ...o });
}

// Tongues of flame licking upward.
export function flames(at: Vec3, color: string, color2: string, o: Partial<Emit> = {}): void {
  emit({ at, kind: "flame", count: 10, color, color2, solid: 0.6, burns: 0.5, speed: 1, up: 1.2, drag: 2.5, gravity: -1.5, size: 0.5, grow: 0.8, life: 0.45, stretch: 0.02, ...o });
}

// Rolling, billowing fire, that cools to a dark red as it spreads.
export function fireball(at: Vec3, color: string, color2: string, o: Partial<Emit> = {}): void {
  emit({ at, kind: "fire", count: 10, color, color2, solid: 0.9, burns: 0.8, speed: 3, up: 0.8, drag: 4.4, gravity: -0.8, size: 0.7, grow: 1.7, spin: 0.9, life: 0.6, ...o });
}

export function debris(at: Vec3, color: string, color2: string, o: Partial<Emit> = {}): void {
  emit({ at, kind: "chip", count: 8, color, color2, solid: 1, lit: 1, speed: 3.5, up: 2.2, gravity: 13, drag: 0.4, size: 0.09, grow: 0.9, spin: 9, life: 1.1, ...o });
}

// A mark on the floor or wall that was hit.
export function mark(at: Vec3, normal: Vec3 | null, kind: "scorch" | "frost" | "crack", color: string, size: number, life: number, o: Partial<Emit> = {}): void {
  if (normal) emit({ at, kind, lies: normal, count: 1, even: true, color, size, grow: 1, life, solid: kind === "crack" ? 0 : 0.85, lit: kind === "crack" ? 0 : 1, ...o });
}

// Dust thrown up off the ground in a widening circle.
export function dustRing(feet: Vec3, radius: number, seconds: number, color = "#b3a690", o: Partial<Emit> = {}): void {
  const drag = 2.2;
  // (How fast it must start to have gone `radius` by the time drag has stopped it.)
  smoke(lift(feet, 0.25), color, color, { count: 14 + radius * 4, ring: 0.4, out: radius * drag * 0.85, speed: 0.3, up: 0.35, drag, size: 0.35 + radius * 0.07, grow: 2.4, alpha: 0.5, life: seconds, ...o });
}

// A blast front racing outward along the ground.
export function shockwave(feet: Vec3, radius: number, color: string, color2: string, seconds = 0.45, dust = true): void {
  const at = lift(feet, 0.06);
  const size = 0.7;
  const wide = (radius * 2) / 0.86 / size; // (the ring is drawn at 0.86 of its picture)
  emit({ at, kind: "shock", lies: UP, count: 1, even: true, color, size, grow: wide, life: seconds });
  emit({ at, kind: "ring", lies: UP, count: 1, even: true, color: color2, size, grow: wide * 0.92, life: seconds * 1.25, delay: 0.04 });
  sparks(lift(feet, 0.2), color, color2, { count: 16 + radius * 3, ring: 0.5, out: (radius / seconds) * 0.8, speed: 1, up: 1.2, gravity: 5, drag: 1.5, life: seconds * 1.4 });
  if (dust) dustRing(feet, radius, 0.9 + radius * 0.06);
  lights.flash(lift(feet, 0.8), color, 16 + radius * 3, radius * 2.2, seconds * 1000);
}

// Fire, smoke, sparks and stones. r: how far the blast reaches, meters.
export function explosion(at: Vec3, r: number, normal: Vec3 | null, colors: [core: string, edge: string] = SPARKS.fireball): void {
  const [core, edge] = colors;
  const usual = colors === SPARKS.fireball;
  const flat = usual ? oldSprites() : null;
  if (flat) {
    mark(at, normal, "scorch", "#0d0a08", r * 1.15, 9);
    lights.flash(at, core, 24 + r * 9, 4 + r * 4, 400);
    flat.blast(at, r);
    return debris(at, "#6d6258", "#3a3430", { count: 4 + r * 2, speed: r * 1.6, up: 3.2 });
  }
  if (normal && normal[1] > 0.5) ground = at[1] - 0.02;
  mark(at, normal, "scorch", "#0d0a08", r * 1.15, 9);
  mark(at, normal, "crack", edge, r * 0.85, 1.7);
  flash(at, core, r * 1.5, 30 + r * 14, 480);
  emit({ at, kind: "shock", count: 1, even: true, color: edge, size: r * 0.35, grow: 5.6, life: 0.28, alpha: 0.5 });
  smoke(at, "#3b3430", "#191513", { count: 6 + r * 4, hot: usual ? 1.3 : 0, speed: r * 1.15, up: 1.4, drag: 2.7, gravity: -0.6, size: r * 0.46, grow: 2.1, alpha: 0.9, life: 1.8, delay: 0.09 });
  fireball(at, core, edge, { count: 9 + r * 5, speed: r * 2.5, up: 1, size: r * 0.46, life: 0.62 });
  sparks(at, usual ? "#fff0b8" : core, edge, { count: 14 + r * 8, speed: r * 3.6, up: 1.5, life: 0.85, size: 0.055, drag: 1.1 });
  emit({ at, count: 8 + r * 4, color: usual ? "#ffb45a" : core, color2: edge, speed: r * 0.8, up: 1.4, drag: 1.6, gravity: -0.7, wander: 0.5, spread: r * 0.5, size: 0.055, life: 2, grow: 0.4 });
  debris(at, "#6d6258", "#3a3430", { count: 4 + r * 3, speed: r * 1.6, up: 3.2 });
  ground = undefined;
}

// ---- Spells landing ----

// at: where; normal: which way the wall or floor it hit faces (null: it hit
// someone, or nothing). colors: for fire of another color.
export function impact(spell: SpellId, at: Vec3, normal: Vec3 | null, colors?: [core: string, edge: string]): void {
  if (spell === "rocket" || spell === "shell" || isNade(spell)) return; // (Gunfight.ts draws what they do)
  const [core, edge] = colors ?? SPARKS[spell];
  const away = normal ? along(normal, 1) : undefined;
  if (normal) spellHits(at, normal);
  const kick = (k: number) => away?.clone().multiplyScalar(k);
  // (Spells are mostly seen from across an arena.)
  scale = spell === "fireball" ? 1 : 1.5;
  if (normal && normal[1] > 0.5) ground = at[1] - 0.02;
  switch (spell) {
    case "fireball":
      explosion(at, 2.4, normal);
      break;
    case "flame":
    case "ember": {
      const r = spell === "flame" ? 0.9 : 0.55;
      flash(at, core, r * 1.7, 22);
      fireball(at, core, edge, { count: 9, speed: r * 2.6, dir: kick(1), size: r * 0.6, life: 0.48 });
      smoke(at, "#3b3430", "#1b1715", { count: 5, hot: colors ? 0 : 0.9, speed: r, dir: kick(0.5), size: r * 0.6, life: 1.1 });
      sparks(at, colors ? core : "#fff0b8", edge, { count: 14, dir: kick(2) });
      mark(at, normal, "scorch", "#0f0c0a", r * 1.3, 6);
      break;
    }
    case "bolt":
      flash(at, core, 0.95, 24);
      emit({ at, kind: "star", count: 1, even: true, color: core, size: 1, grow: 1.5, life: 0.2 });
      emit({ at, kind: "shock", count: 1, even: true, color: edge, size: 0.25, grow: 5, life: 0.28, alpha: 0.8 });
      sparks(at, core, edge, { count: 18, speed: 5, dir: kick(1.6), gravity: 4 });
      emit({ at, kind: "wisp", count: 9, color: core, color2: edge, speed: 1.7, dir: kick(0.7), drag: 3, size: 0.38, grow: 1.5, spin: 3, life: 0.6 });
      emit({ at, kind: "rune", count: 5, color: core, color2: edge, speed: 1.3, dir: kick(0.8), up: 0.4, drag: 2.4, wander: 0.15, size: 0.17, grow: 0.9, spin: 0.4, life: 1 });
      mark(at, normal, "scorch", "#130c1c", 0.8, 6);
      mark(at, normal, "crack", edge, 0.75, 1.2);
      break;
    case "frost":
      flash(at, core, 0.9, 20);
      emit({ at, kind: "shard", count: 13, color: "#f2fdff", color2: "#9fdcff", solid: 1, lit: 0.6, speed: 4.2, dir: kick(1.6), up: 1, gravity: 11, drag: 0.5, size: 0.2, grow: 0.8, spin: 7, life: 0.9 });
      smoke(at, "#eefaff", "#c4e8ff", { count: 6, alpha: 0.42, lit: 0.8, speed: 1.3, dir: kick(0.6), up: 0, gravity: 0.25, size: 0.45, grow: 2.6, life: 1.2 });
      emit({ at, kind: "flake", count: 9, color: "#ffffff", color2: core, speed: 1.6, dir: kick(0.6), drag: 2.6, gravity: 0.7, wander: 0.35, size: 0.13, grow: 0.9, spin: 1.5, life: 1.3 });
      mark(at, normal, "frost", "#dff5ff", 1.35, 8);
      break;
    case "spark": {
      flash(at, core, 0.8, 26, 140);
      emit({ at, kind: "star", count: 1, even: true, color: core, size: 0.8, grow: 1.5, life: 0.14 });
      for (let i = 0; i < (fancy() ? 6 : 3); i++) {
        const v = new THREE.Vector3().randomDirection();
        if (away) v.addScaledVector(away, -v.dot(away) + 0.2); // crawling over the surface
        v.normalize().multiplyScalar(0.7 + Math.random() * 0.7);
        lightning(at, [at[0] + v.x, at[1] + v.y, at[2] + v.z], core, edge, 0.03, 0.2 + Math.random() * 0.25, 5);
      }
      sparks(at, "#ffffff", edge, { count: 16, speed: 7, dir: kick(1.5), life: 0.5 });
      mark(at, normal, "scorch", "#15120c", 0.5, 5);
      break;
    }
    case "holy":
      flash(at, core, 0.85, 24);
      emit({ at, kind: "star", count: 1, even: true, color: core, size: 1.5, grow: 1.4, life: 0.32 });
      emit({ at, kind: "ring", count: 1, even: true, color: edge, size: 0.3, grow: 5, life: 0.35 });
      emit({ at, kind: "star", count: 20, color: core, color2: edge, speed: 1.8, dir: kick(0.8), up: 0.6, drag: 2.2, gravity: -0.9, wander: 0.25, size: 0.2, life: 1.25 });
      sparks(at, "#ffffff", edge, { count: 8, speed: 4, dir: kick(1), gravity: 2 });
      break;
    case "hex":
      flash(at, edge, 0.8, 16);
      smoke(at, "#2a1040", "#0d0416", { count: 8, hot: 0, lit: 0.5, speed: 1.3, dir: kick(0.6), size: 0.42, grow: 2, life: 1 });
      emit({ at, kind: "wisp", count: 10, color: core, color2: edge, speed: 1.6, drag: 2.4, swirl: 3, size: 0.42, grow: 1.4, spin: 2.5, life: 0.75 });
      emit({ at, kind: "rune", count: 4, color: core, color2: edge, speed: 0.9, up: 0.5, drag: 2, size: 0.18, grow: 0.9, spin: 0.4, life: 1.1 });
      mark(at, normal, "scorch", "#0c0512", 0.9, 6);
      break;
    case "thorn":
      emit({ at, kind: "leaf", count: 9, color: "#7cc25a", color2: "#3f7a2c", solid: 1, lit: 1, speed: 2.4, dir: kick(1), up: 0.8, gravity: 3, drag: 2, wander: 0.3, size: 0.13, grow: 0.9, spin: 5, life: 1.1 });
      debris(at, "#6a5230", "#8fae5a", { count: 5, size: 0.05, speed: 3, up: 1, dir: kick(1), life: 0.7 });
      smoke(at, "#8fae6a", "#b8c88a", { count: 3, alpha: 0.35, size: 0.3, speed: 0.7, life: 0.8 });
      break;
    case "arrow":
      debris(at, "#c9a36b", "#8a6a40", { count: 6, size: 0.05, speed: 3, up: 0.8, dir: kick(1.4), life: 0.7 });
      smoke(at, "#b8ab98", "#8f8474", { count: 3, alpha: 0.4, size: 0.2, speed: 0.6, dir: kick(0.5), life: 0.7 });
      break;
    case "knife":
      sparks(at, "#fff7dc", "#ffc46a", { count: 11, speed: 5, dir: kick(1.6), life: 0.35 });
      flash(at, "#ffe9c0", 0.3, 6, 90);
      break;
  }
  scale = 1;
  ground = undefined;
}

// ---- Lightning ----

// A jagged line of light from one place to another, with a few branches.
export function lightning(from: Vec3, to: Vec3, core: string, edge: string, width = 0.12, life = 0.35, pieces = 12, branches = 0): void {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const long = a.distanceTo(b);
  const side = new THREE.Vector3();
  let last = a.clone();
  const step = (p: THREE.Vector3) => {
    emit({ at: last, to: p, kind: "beam", count: 1, even: true, color: core, end: edge, size: width, life, stretch: 1 });
    emit({ at: last, to: p, kind: "beam", count: 1, even: true, color: edge, size: width * 4, life: life * 0.7, alpha: 0.3, stretch: 1 });
  };
  for (let i = 1; i <= pieces; i++) {
    const p = a.clone().lerp(b, i / pieces);
    if (i < pieces) p.addScaledVector(side.randomDirection(), (long / pieces) * 0.75);
    step(p);
    last = p;
    if (branches && i < pieces - 1 && Math.random() < branches / pieces) {
      const tip = p.clone().lerp(b, 0.25 + Math.random() * 0.2).addScaledVector(side.randomDirection(), long * 0.16);
      lightning(p.toArray(), tip.toArray(), core, edge, width * 0.5, life * 0.8, Math.max(3, Math.round(pieces * 0.35)));
    }
  }
}

// ---- People ----

// Vanishing, or stepping out of nowhere. at: the middle of the body.
export function blink(at: Vec3, core = "#c9a2ff", edge = "#5a2ad0", dark = "#1c1230"): void {
  smoke(at, dark, "#0f0a1a", { count: 10, lit: 0.6, speed: 1.4, up: 0.4, spread: 0.7, size: 0.5, grow: 1.9, life: 0.95 });
  emit({ at, kind: "wisp", count: 12, color: core, color2: edge, ring: 0.45, out: 0.7, spread: 0.9, up: 1.1, swirl: 4, drag: 1.5, size: 0.5, grow: 1.2, spin: 2, life: 0.75 });
  emit({ at, kind: "rune", count: 5, color: core, color2: edge, ring: 0.5, out: 0.5, spread: 1.1, up: 0.5, size: 0.16, grow: 1, life: 0.9 });
  sparks(at, core, edge, { count: 10, speed: 3, spread: 0.6, gravity: 1, life: 0.6 });
  lights.flash(at, core, 14, 6, 260);
}

// A column of light motes winding upward around someone. at: the middle of the body.
export function blessing(at: Vec3, core: string, edge: string, o: { strong?: number; crosses?: boolean } = {}): void {
  const k = o.strong ?? 1;
  const feet = lift(at, -0.85);
  emit({ at: lift(feet, 0.05), kind: "ring", lies: UP, count: 1, even: true, color: edge, size: 0.5, grow: 4.4, life: 0.7 });
  emit({ at: feet, kind: "star", count: 18 * k, color: core, color2: edge, ring: 0.55, spread: 0.3, up: 1.7, swirl: 2.6, drag: 0.5, gravity: -0.4, size: 0.17, life: 1.15 });
  emit({ at: feet, count: 14 * k, color: core, color2: edge, ring: 0.6, spread: 0.5, up: 1.1, speed: 0.2, swirl: 1.6, gravity: -0.6, size: 0.08, life: 1.3 });
  // Shafts of light, going up.
  emit({ at: lift(feet, 0.5), kind: "spark", count: 12 * k, color: core, color2: edge, ring: 0.5, spread: 0.3, up: 1.5, gravity: -1, stretch: 0.62, size: 0.075, grow: 0.6, alpha: 0.75, life: 0.75 });
  emit({ at: lift(feet, 0.9), count: 1, even: true, color: edge, alpha: 0.35, size: 2.3, grow: 0.9, life: 0.6 });
  lights.flash(at, core, 13, 5, 520);
}

// Frozen solid: ice bursting out all round.
export function freeze(at: Vec3): void {
  smoke(at, "#eefaff", "#c4e8ff", { count: 9, alpha: 0.45, lit: 0.8, speed: 0.9, up: 0, gravity: 0.35, spread: 0.6, size: 0.5, grow: 2.2, life: 1.3 });
  emit({ at, kind: "shard", count: 12, color: "#f2fdff", color2: "#9fdcff", solid: 1, lit: 0.6, speed: 2.6, up: 1, spread: 0.6, gravity: 9, size: 0.18, spin: 6, life: 0.9 });
  emit({ at, kind: "flake", count: 14, color: "#ffffff", color2: "#a8e4ff", speed: 1, spread: 1.1, drag: 1.5, gravity: 0.5, wander: 0.4, size: 0.12, grow: 0.9, spin: 1.5, life: 1.6 });
  lights.flash(at, "#bfeaff", 12, 6, 350);
}

// On fire.
export function burn(at: Vec3, k = 1): void {
  flames(at, SPARKS.fireball[0], SPARKS.fireball[1], { count: 14 * k, spread: 0.8, speed: 0.6, up: 2, size: 0.45, life: 0.55 });
  smoke(at, "#3b3430", "#1b1715", { count: 4 * k, hot: 0.8, spread: 0.6, up: 1.6, size: 0.4, life: 1.1 });
  sparks(at, "#fff0b8", "#ff7a1a", { count: 10 * k, spread: 0.6, speed: 2.2, up: 2.4, gravity: 1 });
  lights.flash(at, "#ff8a2a", 14, 6, 400);
}

// The fallen: their light leaves them.
export function soul(at: Vec3): void {
  emit({ at, kind: "wisp", count: 12, color: "#efe4ff", color2: "#8f6ae0", ring: 0.35, spread: 0.7, up: 1.5, swirl: 1.8, gravity: -0.5, size: 0.55, grow: 1.3, spin: 0.8, life: 1.7 });
  emit({ at, count: 22, color: "#e6d4ff", color2: "#7a4fd0", ring: 0.4, spread: 0.8, up: 1.7, speed: 0.3, swirl: 1.2, gravity: -0.8, wander: 0.3, size: 0.09, life: 2 });
  emit({ at, kind: "star", count: 7, color: "#ffffff", color2: "#c9a8ff", spread: 0.8, up: 1.4, gravity: -0.6, size: 0.16, life: 1.6 });
  lights.flash(at, "#b48cff", 12, 6, 900);
}

// A cheerful burst (a point scored, a treasure found). at: anywhere.
export function celebrate(at: Vec3, color: string, color2 = "#ffffff", k = 1): void {
  flash(at, color, 0.9 * Math.sqrt(k), 16 * k, 300);
  emit({ at, kind: "star", count: 22 * k, color, color2, speed: 4.2 * Math.sqrt(k), up: 1.2, drag: 2.2, gravity: 1.2, size: 0.27, life: 1.25 });
  sparks(at, color2, color, { count: 34 * k, speed: 7.5 * Math.sqrt(k), up: 1.5, drag: 2.4, gravity: 4, size: 0.065, stretch: 0.07, life: 1.05 });
  emit({ at, kind: "ring", count: 1, even: true, color, size: 0.35, grow: 5 * Math.sqrt(k), life: 0.4 });
}

// Flung into the air by a jump pad.
export function launch(feet: Vec3, color: string): void {
  emit({ at: lift(feet, 0.06), kind: "ring", lies: UP, count: 1, even: true, color, size: 0.6, grow: 4.2, life: 0.45 });
  emit({ at: feet, kind: "spark", count: 20, color: "#ffffff", color2: color, ring: 0.55, spread: 0.3, up: 5, speed: 0.6, gravity: 9, stretch: 0.1, size: 0.055, life: 0.6 });
  lights.flash(lift(feet, 0.4), color, 8, 5, 260);
}

// A burst of cold air and ice, out along the ground. from: the middle of the body.
export function frostNova(from: Vec3, radius: number, floor: Vec3 | null): void {
  const feet = lift(from, -0.85);
  flash(from, "#dff6ff", 1.3, 40, 420);
  shockwave(feet, radius, "#f2fdff", "#52b8ff", 0.4, false);
  dustRing(feet, radius, 1.3, "#d6efff", { count: 30, lit: 0.8, alpha: 0.4, size: 0.9 });
  emit({ at: from, kind: "shard", count: 46, color: "#f2fdff", color2: "#8fd6ff", solid: 1, lit: 0.6, out: radius * 1.6, ring: 0.5, spread: 0.6, speed: 1.5, up: 2.4, gravity: 10, drag: 0.8, size: 0.24, spin: 6, life: 0.95 });
  emit({ at: from, kind: "flake", count: 34, color: "#ffffff", color2: "#a8e4ff", speed: 4.5, spread: 1, drag: 1.8, gravity: 0.6, wander: 0.4, size: 0.16, grow: 0.9, spin: 1.5, life: 1.7 });
  if (floor) {
    mark(feet, floor, "frost", "#e2f6ff", radius * 1.9, 4);
    mark(feet, floor, "crack", "#8fdcff", radius * 1.5, 0.9);
  }
}

// Holy light bursting out along the ground.
export function holyNova(from: Vec3, radius: number): void {
  const feet = lift(from, -0.85);
  flash(from, "#fff3cc", 1.6, 60, 480);
  shockwave(feet, radius, "#fff6d8", "#ffbf3a", 0.42, false);
  emit({ at: lift(feet, 0.8), kind: "spark", count: 44, color: "#ffffff", color2: "#ffcf5a", ring: 0.6, out: radius * 1.3, up: 1.6, drag: 2, gravity: -0.5, stretch: 0.3, size: 0.07, life: 0.75 });
  emit({ at: from, kind: "star", count: 34, color: "#fff6d8", color2: "#ffc83a", speed: 5, up: 1.6, drag: 2.4, gravity: -0.7, wander: 0.3, size: 0.24, life: 1.3 });
  emit({ at: from, kind: "ring", count: 1, even: true, color: "#ffe08a", size: 0.6, grow: 5, life: 0.35 });
}

// Blades swung all the way round, or a whirl of wind.
export function whirl(from: Vec3, radius: number, color: string, windy: boolean): void {
  const feet = lift(from, -0.85);
  for (const y of [-0.15, 0.25]) emit({ at: lift(from, y), kind: "ring", lies: UP, count: 1, even: true, color, alpha: 0.7, size: radius * 0.9, grow: 2.5, life: 0.26, delay: windy ? y * 0.2 + 0.03 : 0 });
  emit({ at: from, kind: "spark", count: 46, color: "#ffffff", color2: color, ring: radius * 0.72, spread: 0.55, swirl: windy ? 9 : 15, stretch: 0.045, size: 0.05, drag: 0.5, life: windy ? 0.55 : 0.32 });
  if (windy) emit({ at: from, kind: "wisp", count: 16, color, solid: 0.2, alpha: 0.5, ring: radius * 0.6, spread: 0.8, swirl: 7, up: 0.6, size: 1, grow: 1.4, spin: -3, life: 0.6 });
  dustRing(feet, radius * 0.9, 0.8, "#b3a690", { count: 18, alpha: 0.35 });
}

// A flurry of punches landing.
export function flurry(at: Vec3): void {
  for (let i = 0; i < 5; i++) {
    const p: Vec3 = [at[0] + (Math.random() - 0.5) * 1.1, at[1] + (Math.random() - 0.5) * 1.1, at[2] + (Math.random() - 0.5) * 1.1];
    const delay = i * 0.065;
    emit({ at: p, count: 1, even: true, color: "#fff2c8", size: 0.5, grow: 1.6, life: 0.12, delay });
    emit({ at: p, kind: "shock", count: 1, even: true, color: "#ffcf8a", size: 0.3, grow: 3.2, life: 0.22, delay });
    sparks(p, "#ffffff", "#ffb347", { count: 7, speed: 5, life: 0.3, delay });
  }
  lights.flash(at, "#ffcf8a", 14, 5, 380);
}

// A shield closing around someone.
export function ward(at: Vec3): void {
  blessing(at, "#e6f7ff", "#4aa8ff");
  emit({ at, kind: "ring", count: 1, even: true, color: "#8fd6ff", size: 2.6, grow: 0.75, life: 0.45 });
  emit({ at, kind: "shock", count: 1, even: true, color: "#4aa8ff", size: 1.1, grow: 2, life: 0.35 });
}

// Someone becomes something else, in a cloud of dust and stones.
export function rubble(at: Vec3): void {
  const feet = lift(at, -0.85);
  dustRing(feet, 1.7, 0.9, "#a8a3ad", { count: 14, size: 0.55 });
  smoke(at, "#a8a3ad", "#827d8a", { count: 8, spread: 0.7, size: 0.6, life: 0.8 });
  debris(at, "#a8a3b5", "#6b6577", { count: 18, spread: 0.7, speed: 2.6, up: 2.4, size: 0.12 });
}
