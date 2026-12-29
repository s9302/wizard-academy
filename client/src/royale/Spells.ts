// Draws spells in flight and what happens where they land. The server decides
// what a spell hits; this only shows it.
//
// Game-dev note ("client-side prediction"): when you cast, waiting for the
// server's reply before drawing anything would feel sluggish, so your own
// spell appears the moment you click. When the server's copy arrives (same
// seq number), we keep the one we're already drawing. Everyone's spells are
// drawn at the server's clock, so what you see flying at you is where the
// server thinks it is.

import * as THREE from "three";
import { drownsAt, isFire, projectileAt, type SpellId, SPELLS } from "../../../shared/src/combat.ts";
import { segmentHitsLevel } from "../../../shared/src/levels/geometry.ts";
import { type Box, type Mere, submerged } from "../../../shared/src/levels/types.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import type { ServerClock } from "../ServerClock.ts";
import { type Comet, Comets, type StuffName } from "../graphics/Comets.ts";
import { blink, flash, impact, SPARKS, sparks } from "../graphics/effects.ts";
import { type Glow, lights } from "../graphics/lightPool.ts";
import { particles } from "../graphics/Particles.ts";
import { bubbles, plop } from "../levels/waterFx.ts";
import { type DartKind, Darts } from "./darts.ts";

// How each one looks on its way.
type FlightLook = {
  stuff: StuffName;
  ball: number; // size of the glowing ball, compared to what it hits with
  tail: number; // seconds of flight
  dart?: DartKind; // and something solid in it
  size?: number;
  shed: number; // meters between the bits it sheds
  light?: number;
};
const LOOKS: Record<SpellId, FlightLook> = {
  bolt: { stuff: "arcane", ball: 1, tail: 0.1, shed: 0.55, light: 9 },
  frost: { stuff: "frost", ball: 1.1, tail: 0.13, dart: "shard", shed: 0.32, light: 7 },
  spark: { stuff: "lightning", ball: 0.95, tail: 0.09, shed: 0.8, light: 7 },
  fireball: { stuff: "fire", ball: 1.15, tail: 0.17, shed: 0.3, light: 22 },
  arrow: { stuff: "streak", ball: 0.22, tail: 0.045, dart: "arrow", shed: 0 },
  holy: { stuff: "holy", ball: 0.95, tail: 0.13, shed: 0.55, light: 9 },
  thorn: { stuff: "nature", ball: 0.7, tail: 0.07, dart: "thorn", shed: 1.1 },
  ember: { stuff: "fire", ball: 0.85, tail: 0.13, shed: 0.45, light: 10 },
  hex: { stuff: "hex", ball: 1.05, tail: 0.17, shed: 0.4, light: 8 },
  flame: { stuff: "fire", ball: 1.05, tail: 0.17, shed: 0.35, light: 18 },
  knife: { stuff: "streak", ball: 0.3, tail: 0.05, dart: "knife", shed: 0 },
  // The gun arena's.
  rocket: { stuff: "fire", ball: 1.1, tail: 0.07, dart: "rocket", shed: 0.45, light: 14 },
  shell: { stuff: "streak", ball: 0.35, tail: 0.05, dart: "nade", shed: 0 },
  frag: { stuff: "streak", ball: 0.2, tail: 0.03, dart: "nade", shed: 0 },
  flashbang: { stuff: "streak", ball: 0.2, tail: 0.03, dart: "nade", shed: 0 },
  smokenade: { stuff: "streak", ball: 0.2, tail: 0.03, dart: "nade", shed: 0 },
  molotov: { stuff: "fire", ball: 0.7, tail: 0.06, dart: "nade", shed: 0.5, light: 6 },
};

type Flying = {
  spell: SpellId;
  o: Vec3;
  d: Vec3;
  start: number; // server time
  maxT: number; // seconds until it meets a wall (or runs out of range)
  comet: Comet;
  hand: THREE.Vector3; // from the eyes to the wand's tip
  shed: number; // how far along it last shed something, meters
  odd: number;
  glow: Glow | null;
  shows: boolean;
  wet: boolean; // under water
};

// How long a projectile flies before it hits a wall, walking its path (which
// curves, for arrows) in short straight pieces. Water stops some of them.
function flightTime(spell: SpellId, o: Vec3, d: Vec3, boxes: Box[], mere?: Mere): number {
  const def = SPELLS[spell];
  const end = Math.min(def.range / def.speed, drownsAt(spell, o, d, mere) ?? Infinity);
  const dt = def.gravity ? 0.05 : end;
  for (let t = 0; t < end; t += dt) {
    const a = projectileAt(spell, o, d, t);
    const b = projectileAt(spell, o, d, Math.min(end, t + dt));
    const hit = segmentHitsLevel(a, b, boxes, 0.05);
    if (hit !== null) return t + hit * (Math.min(end, t + dt) - t);
  }
  return end;
}

const q = new THREE.Quaternion();
const local = new THREE.Vector3();

// Which way the wall or floor at p faces, or null if there's none there.
export function surfaceAt(p: Vec3, boxes: Box[], reach = 0.4): Vec3 | null {
  let best: Vec3 | null = null;
  let closest = reach;
  for (const b of boxes) {
    const far = (b.size[0] + b.size[1] + b.size[2]) / 2 + reach;
    if (Math.abs(p[0] - b.pos[0]) > far || Math.abs(p[1] - b.pos[1]) > far || Math.abs(p[2] - b.pos[2]) > far) continue;
    local.set(p[0] - b.pos[0], p[1] - b.pos[1], p[2] - b.pos[2]);
    if (b.rot) local.applyQuaternion(q.setFromEuler(new THREE.Euler(...b.rot)).invert());
    const l = local.toArray();
    // How far outside (or, if negative, inside) each pair of faces it is.
    const out = l.map((v, i) => Math.abs(v) - b.size[i] / 2);
    const axis = out.indexOf(Math.max(...out));
    if (out[axis] > reach || Math.abs(out[axis]) >= closest) continue;
    closest = Math.abs(out[axis]);
    local.set(0, 0, 0).setComponent(axis, Math.sign(l[axis]) || 1);
    if (b.rot) local.applyQuaternion(q.invert());
    best = local.toArray();
  }
  return best;
}

// What a spell in flight leaves behind it at one spot. size: its ball's (m);
// n: counts up along the way.
export function shed(stuff: StuffName, at: Vec3, size: number, core: string, edge: string, n: number, cold = false): void {
  switch (stuff) {
    case "fire":
      particles.emit({ at, kind: "fire", count: 1, color: core, color2: edge, burns: 0.7, solid: 0.6, speed: 0.5, spread: size * 0.6, up: 0.4, gravity: -1.5, size: size * 1.5, grow: 0.6, spin: 1.5, life: 0.38 });
      if (n % 2 === 0) particles.emit({ at, kind: "smoke", count: 1, color: "#4a4340", color2: "#26211f", solid: 1, lit: 1, hot: cold ? 0 : 0.8, alpha: 0.5, speed: 0.3, spread: size * 0.5, gravity: -0.5, size: size * 1.3, grow: 2.4, spin: 0.6, life: 0.95 });
      if (n % 3 === 0) sparks(at, cold ? core : "#fff0b8", edge, { count: 1, speed: 1.6, size: 0.035, life: 0.6, gravity: 4 });
      break;
    case "arcane":
      particles.emit({ at, count: 1, color: core, color2: edge, speed: 0.25, spread: 0.14, wander: 0.15, size: 0.09, life: 0.5, grow: 0.3 });
      if (n % 3 === 0) particles.emit({ at, kind: "wisp", count: 1, color: edge, speed: 0.4, spread: 0.1, size: 0.32, grow: 1.3, spin: 2, life: 0.5, alpha: 0.7 });
      break;
    case "frost":
      particles.emit({ at, kind: "wisp", count: 1, color: "#bfe6ff", color2: "#7fbdf0", solid: 0.25, alpha: 0.3, speed: 0.3, spread: 0.14, gravity: 0.3, size: 0.3 + Math.random() * 0.25, grow: 2.2, spin: 1, life: 0.75 });
      if (n % 3 === 0) particles.emit({ at, kind: "flake", count: 1, color: "#ffffff", color2: core, speed: 0.4, spread: 0.2, gravity: 0.8, wander: 0.2, size: 0.09, grow: 0.8, spin: 2, life: 0.8 });
      break;
    case "lightning":
      sparks(at, "#ffffff", edge, { count: 1, speed: 2.2, size: 0.03, life: 0.25, gravity: 1 });
      break;
    case "holy":
      particles.emit({ at, kind: "star", count: 1, color: core, color2: edge, speed: 0.3, spread: 0.22, gravity: -0.4, size: 0.14, grow: 0.4, life: 0.6 });
      break;
    case "hex":
      particles.emit({ at, kind: "smoke", count: 1, color: "#3a1458", color2: "#150622", solid: 1, lit: 0.4, alpha: 0.6, speed: 0.3, spread: 0.14, size: 0.26, grow: 1.9, spin: 1, life: 0.65 });
      if (n % 2 === 0) particles.emit({ at, count: 1, color: core, color2: edge, speed: 0.4, spread: 0.25, wander: 0.2, size: 0.08, life: 0.5 });
      break;
    case "nature":
      particles.emit({ at, kind: "leaf", count: 1, color: "#8fd06a", color2: "#4a8a34", solid: 1, lit: 1, speed: 0.5, spread: 0.1, gravity: 1.6, drag: 1, wander: 0.2, size: 0.085, grow: 0.8, spin: 5, life: 0.7 });
      break;
  }
}

export class Spells {
  private clock: ServerClock;
  private boxes: Box[];
  mere: Mere | undefined; // the arena's water
  private byId = new Map<number, Flying>();
  private mine = new Map<string, Flying>(); // my casts by "seq:k", until the server confirms
  private comets: Comets;
  private darts: Darts;

  constructor(scene: THREE.Scene, clock: ServerClock, boxes: Box[]) {
    this.clock = clock;
    this.boxes = boxes;
    this.comets = new Comets(scene);
    this.darts = new Darts(scene);
    this.darts.warmUp();
  }

  private create(spell: SpellId, o: Vec3, d: Vec3, start: number): Flying {
    const look = LOOKS[spell];
    const [core, edge] = SPARKS[spell];
    const right = new THREE.Vector3(-d[2], 0, d[0]).normalize();
    // An arrow leaves from in front of the face; everything else from a wand
    // held out to the right.
    const hand = right.multiplyScalar(look.stuff === "streak" ? 0.05 : 0.24).add(new THREE.Vector3(0, look.stuff === "streak" ? -0.06 : -0.2, 0));
    const comet: Comet = {
      at: new THREE.Vector3(...o),
      going: new THREE.Vector3(...d).multiplyScalar(SPELLS[spell].speed),
      gravity: SPELLS[spell].gravity ?? 0,
      radius: SPELLS[spell].radius * look.ball,
      tail: look.tail,
      age: 0,
      core: new THREE.Color(core),
      edge: new THREE.Color(edge),
      stuff: look.stuff,
      seed: Math.random(),
    };
    const flying: Flying = { spell, o, d, start, maxT: flightTime(spell, o, d, this.boxes, this.mere), comet, hand, shed: 1, odd: 0, glow: null, shows: true, wet: submerged(this.mere, o) };
    if (look.light) flying.glow = lights.add({ pos: comet.at, color: edge, intensity: look.light, distance: 5 + look.light * 0.25, flicker: look.stuff === "fire" ? 1.4 : 0.4 });
    // A flash at the wand's tip.
    if (look.stuff !== "streak") {
      const tip = new THREE.Vector3(...o).add(hand).addScaledVector(new THREE.Vector3(...d), 0.8);
      const at: Vec3 = [tip.x, tip.y, tip.z];
      flash(at, core, 0.35, 5, 130);
      sparks(at, core, edge, { count: 5, speed: 1.4, dir: new THREE.Vector3(...d).multiplyScalar(3), size: 0.03, life: 0.3, gravity: 2 });
    }
    return flying;
  }

  // I just cast this (drawn right away). Spark Volley is several projectiles,
  // numbered k like the server's.
  castLocal(seq: number, spell: SpellId, o: Vec3, dirs: Vec3[]): void {
    const now = this.clock.now();
    dirs.forEach((d, k) => this.mine.set(`${seq}:${k}`, this.create(spell, o, d, now)));
  }

  // The server says a spell is flying. mineKey: "seq:k" if it's my cast.
  started(id: number, spell: SpellId, o: Vec3, d: Vec3, time: number, mineKey: string | null): void {
    const local = mineKey !== null ? this.mine.get(mineKey) : undefined;
    if (local) {
      this.mine.delete(mineKey!);
      this.byId.set(id, local);
      return;
    }
    this.byId.set(id, this.create(spell, o, d, time));
  }

  // It hit something at p.
  ended(id: number, p: Vec3): void {
    const flying = this.byId.get(id);
    if (flying) this.remove(flying);
    this.byId.delete(id);
    const spell = flying?.spell ?? "bolt";
    const normal = surfaceAt(p, this.boxes);
    if (this.mere && submerged(this.mere, [p[0], p[1] - 0.4, p[2]]) && !normal) {
      // Fire goes out on the water (a fireball still bursts); the rest is spent.
      if (isFire(spell)) plop(p[0], this.mere.y, p[2], spell === "fireball" ? 1 : 0.5, true);
      else bubbles(p, 6);
      if (spell !== "fireball" && flying && drownsAt(spell, flying.o, flying.d, this.mere) !== null) return;
    }
    impact(spell, p, normal);
    const dart = LOOKS[spell].dart;
    if (dart && dart !== "shard" && dart !== "rocket" && dart !== "nade" && normal && flying) this.darts.stick(dart, new THREE.Vector3(...p), flying.comet.going);
  }

  // Someone vanishes, or steps out of nowhere (a Shadow Step's start and end).
  puff(p: Vec3): void {
    blink(p);
  }

  private remove(flying: Flying): void {
    lights.remove(flying.glow);
  }

  // Where it is at server time `now`. False: it's gone.
  private place(flying: Flying, now: number): boolean {
    const def = SPELLS[flying.spell];
    const t = Math.max(0, (now - flying.start) / 1000);
    const { comet } = flying;
    flying.shows = t <= flying.maxT;
    const flown = Math.min(t, flying.maxT);
    comet.at.set(...projectileAt(flying.spell, flying.o, flying.d, flown)).addScaledVector(flying.hand, Math.exp((-flown * def.speed) / 3.5));
    comet.going.y = flying.d[1] * def.speed - (def.gravity ?? 0) * flown;
    comet.age = t;
    const wet = submerged(this.mere, [comet.at.x, comet.at.y, comet.at.z]);
    if (wet !== flying.wet) {
      flying.wet = wet;
      if (flying.shows && !isFire(flying.spell)) plop(comet.at.x, this.mere!.y, comet.at.z, 0.35);
    }
    if (flying.glow && !flying.shows) {
      lights.remove(flying.glow);
      flying.glow = null;
    }
    return t <= def.range / def.speed + 0.5; // keep briefly for the server's verdict
  }

  // Which way the wall or floor here faces, or null if there's none.
  surface(p: Vec3): Vec3 | null {
    return surfaceAt(p, this.boxes, 0.5);
  }

  setBoxes(boxes: Box[]): void {
    this.clear();
    this.boxes = boxes;
  }

  // Walls came or went: new spells stop at them (ones in flight carry on).
  setBoxesKeepFlying(boxes: Box[]): void {
    this.boxes = boxes;
  }

  // Bits shed along the way: by distance, not by time, so a trail looks the
  // same at any frame rate.
  private trail(f: Flying): void {
    const look = LOOKS[f.spell];
    if (!look.shed || !f.shows) return;
    const def = SPELLS[f.spell];
    const flown = f.comet.age * def.speed;
    const gap = look.shed / Math.max(0.2, particles.density);
    const [core, edge] = SPARKS[f.spell];
    for (let i = 0; i < 6 && f.shed + gap < flown; i++) {
      f.shed += gap;
      f.odd++;
      // (Not at even distances: that would look like beads on a string.)
      const p = projectileAt(f.spell, f.o, f.d, Math.max(0, f.shed - Math.random() * gap) / def.speed);
      const near = Math.exp(-f.shed / 3.5);
      const at: Vec3 = [p[0] + f.hand.x * near, p[1] + f.hand.y * near, p[2] + f.hand.z * near];
      shed(look.stuff, at, def.radius, core, edge, f.odd);
    }
  }

  update(): void {
    const now = this.clock.now();
    this.comets.begin(performance.now() / 1000);
    this.darts.begin();
    for (const [id, flying] of this.byId) {
      if (!this.place(flying, now)) {
        this.remove(flying);
        this.byId.delete(id);
      } else this.draw(flying);
    }
    for (const [seq, flying] of this.mine) {
      // Never confirmed (the server refused it, e.g. on cooldown): drop it.
      if (!this.place(flying, now) || now - flying.start > 1500) {
        this.remove(flying);
        this.mine.delete(seq);
      } else this.draw(flying);
    }
    this.comets.end();
    this.darts.end();
  }

  private draw(f: Flying): void {
    if (!f.shows) return;
    this.trail(f);
    const look = LOOKS[f.spell];
    if (look.stuff !== "streak" || f.comet.age > 0.03) this.comets.add(f.comet);
    if (look.dart) this.darts.add(look.dart, f.comet.at, f.comet.going, f.comet.age * (look.dart === "knife" ? 22 : 9) + f.comet.seed * 6, look.size);
  }

  clear(): void {
    for (const f of [...this.byId.values(), ...this.mine.values()]) this.remove(f);
    this.byId.clear();
    this.mine.clear();
    this.darts.clear();
  }

  dispose(): void {
    this.clear();
    this.comets.dispose();
    this.darts.dispose();
  }
}
