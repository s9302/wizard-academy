// What bosses throw, call down from the sky, and send running along the
// ground. The server says when and where, and who gets hurt; this shows it.
//
// Every attack you have to get away from is announced: a circle on the ground
// with a ring closing in on its middle (it strikes when the ring gets there).

import * as THREE from "three";
import { type BossKind, type BossShot, bossShotAt, SHOT_RANGE, type StrikeKind, STRIKE_DELAY_MS, STRIKE_RADIUS, TYRANT, WAVE_RANGE, WAVE_SPEED } from "../../../shared/src/bosses.ts";
import type { SpellId } from "../../../shared/src/combat.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { ICE, RUBBLE, THUNDER } from "../audio/recorded.ts";
import { sound } from "../audio/Sound.ts";
import { type Beast, beast, thing } from "../graphics/beast.ts";
import { type Comet, Comets, type StuffName } from "../graphics/Comets.ts";
import { debris, dustRing, flash, impact, lightning, mark, shockwave, smoke, SPARKS, sparks } from "../graphics/effects.ts";
import { type Glow, lights } from "../graphics/lightPool.ts";
import { magic, type MagicMesh, place, warmUp } from "../graphics/magic.ts";
import { crash, fallNoise, Meteor } from "../graphics/meteor.ts";
import { particles } from "../graphics/Particles.ts";
import { discard } from "../graphics/screen.ts";
import { clamp, smooth } from "../motion/ease.ts";
import { Darts } from "../royale/darts.ts";
import { shed } from "../royale/Spells.ts";
import { COLD } from "./Mask.ts";

type Shot = {
  shot: BossShot;
  spell: SpellId; // what an orb is like
  rock: THREE.Group | null;
  axis: THREE.Vector3; // it tumbles round this
  comet: Comet | null;
  glow: Glow | null;
  shed: number; // how far along it last left something behind (m)
  n: number;
};
type Wave = { mesh: MagicMesh; o: Vec3; start: number; next: number };
type Strike = { circle: MagicMesh; bright: number; at: number; p: Vec3; r: number; kind: StrikeKind; born: number; struck: boolean; heard: boolean; meteor: Meteor | null };
type Ice = { spikes: Beast; born: number; p: Vec3; r: number; broken: boolean };

const STONE = { stone: "#a5a0b3", stoneDark: "#5c5768" };
const STONES: [string, string] = ["#a8a3b5", "#6b6577"];
const UP: Vec3 = [0, 1, 0];

// The spell its orbs are like.
const ORB: Record<BossKind, SpellId> = { golem: "bolt", wraith: "bolt", tyrant: "spark", wyrm: "frost", lich: "hex", basilisk: "thorn", magister: "ember" };
const STUFF: Partial<Record<SpellId, StuffName>> = { bolt: "arcane", spark: "lightning", frost: "frost", hex: "hex", thorn: "arcane", ember: "fire", flame: "fire" };

const WAVE_COLOR: Record<BossKind, string> = { wraith: "#8fe3ff", tyrant: "#ffcf5a", golem: "#ffb347", wyrm: "#bff4ff", lich: "#9a7bff", basilisk: "#9fe07a", magister: "#4dff86" };
const WAVE_TALL = 0.95; // (you clear it with your feet at 0.6 m: only wisps go higher)

const STRIKE_COLOR: Record<StrikeKind, string> = { lightning: "#ff4a3d", leap: "#ff8a2a", meteor: "#ff7a2a", ice: "#7fdcff", venom: "#8fe03a" };
const STRIKE_DELAY: Record<StrikeKind, number> = { lightning: STRIKE_DELAY_MS, leap: TYRANT.leapDelayMs, meteor: TYRANT.meteorDelayMs, ice: 1200, venom: STRIKE_DELAY_MS };
const FALL_MS = 600; // a meteor is in sight for this long

// The ice (models/things.py): so many crystals, in a circle this wide.
const SPIKES = 11;
const SPIKES_R = 2.4;
const DEEP = 3.8; // where they come from (m)
const ICE_MS = 850; // how long they stand

export class BossAttacks {
  private readonly scene: THREE.Scene;
  private readonly kind: BossKind;
  private readonly cold: typeof COLD | undefined; // the Magister's: all he does is this green
  private readonly comets: Comets;
  private readonly darts: Darts;
  private readonly shots = new Map<number, Shot>();
  private waves: Wave[] = [];
  private strikes: Strike[] = [];
  private ice: Ice[] = [];
  private flashed = 0; // when something was last thrown
  private breath: { comet: Comet; glow: Glow | null; next: number } | null = null;
  private spare: THREE.Group | null; // one of each, hidden, until the room's shaders are ready

  constructor(scene: THREE.Scene, kind: BossKind) {
    this.scene = scene;
    this.kind = kind;
    this.cold = kind === "magister" ? COLD : undefined;
    this.comets = new Comets(scene);
    this.darts = new Darts(scene);
    this.darts.warmUp();
    this.spare = warmUp(["wave", "circle"]);
    this.spare.add(thing("boulder", STONE), beast("spikes").body);
    scene.add(this.spare);
  }

  // ---- Boulders and orbs ----

  shoot(shot: BossShot): void {
    const { o, d, kind, radius } = shot;
    const going = new THREE.Vector3(...d).multiplyScalar(shot.speed);
    const spell = kind === "frost" ? "frost" : kind === "lance" ? "flame" : ORB[this.kind];
    const s: Shot = { shot, spell, rock: null, axis: new THREE.Vector3(d[2], Math.random() - 0.5, -d[0]).normalize(), comet: null, glow: null, shed: 0, n: 0 };
    if (kind === "rock") {
      s.rock = thing("boulder", STONE);
      s.rock.scale.setScalar(radius * 1.05);
      s.rock.quaternion.random();
      s.rock.position.set(...o);
      this.scene.add(s.rock);
      smoke(o, ...STONES, { count: 5, speed: 0.8, size: 0.4, life: 0.6, alpha: 0.5 });
    } else {
      const [core, edge] = this.cold ?? SPARKS[spell];
      s.comet = {
        at: new THREE.Vector3(...o),
        going,
        gravity: 0,
        radius: radius * 0.95,
        tail: kind === "lance" ? 0.14 : 0.2,
        age: 0,
        core: new THREE.Color(core),
        edge: new THREE.Color(edge),
        stuff: STUFF[spell]!,
        seed: Math.random(),
      };
      s.glow = lights.add({ pos: s.comet.at, color: edge, intensity: 12, distance: 8, flicker: 0.4 });
      // (Several at once are one flash: added up, they'd be a white disc.)
      const now = performance.now();
      if (now - this.flashed > 60) flash(o, core, 0.8, 10, 160);
      this.flashed = now;
    }
    this.shots.set(shot.id, s);
    sound.fx(kind === "rock" ? "heavySwing" : "bolt", { at: o, rate: kind === "rock" ? 0.6 : 0.7 });
  }

  land(id: number, p: Vec3): void {
    const s = this.shots.get(id);
    if (!s) return;
    this.drop(s);
    this.shots.delete(id);
    if (s.shot.kind === "rock") {
      debris(p, ...STONES, { count: 16, speed: 4.5, up: 2.6, size: 0.15 });
      smoke(p, "#a8a3ad", "#827d8a", { count: 9, speed: 1.6, size: 0.6, grow: 2.2, life: 0.9 });
      sound.play(RUBBLE, { at: p });
    } else {
      impact(s.spell, p, null, this.cold);
      if (s.spell === "frost") sound.play(ICE, { at: p });
      else sound.play("burst0", { at: p, volume: 0.8 });
    }
  }

  private drop(s: Shot): void {
    lights.remove(s.glow);
    if (!s.rock) return;
    this.scene.remove(s.rock);
    discard(s.rock);
  }

  // Where a shot is by now. False: it's gone.
  private fly(s: Shot, serverNow: number, dt: number): boolean {
    const t = Math.max(0, (serverNow - s.shot.time) / 1000);
    const flown = t * s.shot.speed;
    if (flown > SHOT_RANGE + 2) return false;
    const at = bossShotAt(s.shot, t);
    if (s.comet) {
      s.comet.at.set(...at);
      s.comet.age = t;
      this.comets.add(s.comet);
      if (s.spell === "frost") this.darts.add("shard", s.comet.at, s.comet.going, t * 9 + s.comet.seed * 6, 1.8); // (it's mist around a splinter of ice)
    } else if (s.rock) {
      s.rock.position.set(...at);
      s.rock.rotateOnWorldAxis(s.axis, dt * 6);
    }
    const gap = (s.rock ? 0.8 : 0.34) / Math.max(0.2, particles.density);
    for (let i = 0; i < 5 && s.shed + gap < flown; i++) {
      s.shed += gap;
      s.n++;
      const k = Math.max(0, s.shed - Math.random() * gap) / s.shot.speed;
      const p = bossShotAt(s.shot, k);
      if (s.comet) shed(s.comet.stuff, p, s.shot.radius, ...(this.cold ?? SPARKS[s.spell]), s.n, !!this.cold);
      else {
        smoke(p, "#a8a3ad", "#827d8a", { count: 1, spread: 0.5, speed: 0.3, size: 0.45, alpha: 0.35, life: 0.8 });
        if (s.n % 2) debris(p, ...STONES, { count: 1, spread: 0.5, speed: 0.8, up: 0.5, size: 0.06, life: 0.8 });
      }
    }
    return true;
  }

  // Frost gathers in the wyrm's jaws before it breathes. ahead: the way it
  // faces. big: how much there is by now (m).
  gather(at: THREE.Vector3, ahead: THREE.Vector3, big: number, now: number): void {
    if (big < 0.05) {
      lights.remove(this.breath?.glow);
      this.breath = null;
      return;
    }
    let b = this.breath;
    if (!b) {
      const [core, edge] = SPARKS.frost;
      const pos = at.clone();
      b = this.breath = {
        comet: { at: pos, going: ahead.clone(), gravity: 0, radius: 0, tail: 0, age: 1, core: new THREE.Color(core), edge: new THREE.Color(edge), stuff: "frost", seed: Math.random() },
        glow: lights.add({ pos, color: edge, intensity: 14, distance: 9, flicker: 0.5 }),
        next: 0,
      };
    }
    const { comet } = b;
    const pos = comet.at;
    pos.copy(at);
    comet.going.copy(ahead);
    comet.radius = big;
    if (now < b.next) return;
    b.next = now + 45;
    // Cold air and snow are drawn into it.
    const far = 1 + big * 2.4;
    particles.emit({ at: pos, kind: "flake", count: 2, color: "#ffffff", color2: "#a8e4ff", spread: far * 1.3, ring: far * 0.6, out: -far * 1.5, life: 0.42, size: 0.09, grow: 0.5, spin: 4 });
    smoke(pos.toArray(), "#eefaff", "#bfe6ff", { count: 1, alpha: 0.22, lit: 0.7, ring: far * 0.7, out: -far * 1.4, spread: far * 0.8, up: 0, size: 0.4, grow: 0.5, life: 0.5 });
  }

  // ---- Waves along the ground ----

  // o: on the ground, in the middle.
  wave(o: Vec3, time: number): void {
    const color = WAVE_COLOR[this.kind];
    const mesh = magic("wave", { color, size: 0.1, height: WAVE_TALL, strength: 1.1 });
    mesh.position.set(...o);
    this.scene.add(mesh);
    place(mesh);
    this.waves.push({ mesh, o, start: time, next: 0 });
    const at: Vec3 = [o[0], o[1] + 0.15, o[2]];
    flash([o[0], o[1] + 0.6, o[2]], color, 2, 45, 420);
    mark(at, UP, "scorch", "#15120f", 4.6, 7);
    mark(at, UP, "crack", color, 6.5, 2.4);
    dustRing(o, 3.6, 1.2);
    debris(at, ...STONES, { count: 24, ring: 0.9, out: 3.5, speed: 2, up: 5, size: 0.17 });
    sound.fx("rumble", { at: o });
    sound.play("shock", { at: o, reach: 80 });
  }

  private roll(w: Wave, serverNow: number, now: number): boolean {
    const r = ((serverNow - w.start) / 1000) * WAVE_SPEED;
    if (r > WAVE_RANGE) {
      w.mesh.removeFromParent();
      w.mesh.material.dispose();
      return false;
    }
    const wide = Math.max(0.1, r);
    w.mesh.scale.set(wide, WAVE_TALL * smooth(r / 1.5), wide);
    w.mesh.material.uniforms.fade.value = clamp((WAVE_RANGE - r) / 2.5, 0.15, 1);
    if (now < w.next || r < 0.5) return true;
    w.next = now + 45;
    const at: Vec3 = [w.o[0], w.o[1] + 0.12, w.o[2]];
    const color = WAVE_COLOR[this.kind];
    particles.emit({ at, kind: "spark", count: 4 + r * 0.7, color: "#ffffff", color2: color, ring: r, out: WAVE_SPEED * 0.75, speed: 0.8, up: 2.4, gravity: 9, stretch: 0.045, size: 0.05, life: 0.42 });
    smoke(at, "#b3a690", "#948873", { count: 2 + r * 0.6, ring: r * 0.97, out: WAVE_SPEED * 0.3, speed: 0.4, up: 0.6, alpha: 0.32, size: 0.5, grow: 2.2, life: 0.8 });
    debris(at, ...STONES, { count: 1 + r * 0.2, ring: r, out: 2, speed: 0.8, up: 2.6, size: 0.08, life: 0.7 });
    return true;
  }

  // ---- Out of the sky, or the ground ----

  // at: when it strikes (the server's clock).
  warn(p: Vec3, at: number, r = STRIKE_RADIUS, kind: StrikeKind = "lightning"): void {
    // (The picture's outer ring is at 0.965 of its size: exactly as far as it reaches.)
    const circle = magic("circle", { color: this.cold ? this.cold[1] : STRIKE_COLOR[kind], size: r / 0.965, strength: 1.3 });
    circle.position.set(p[0], p[1] + 0.05, p[2]);
    this.scene.add(circle);
    place(circle);
    const meteor = kind === "meteor" ? new Meteor(this.scene, p, [8, 30, -4], 1.1, this.cold) : null;
    this.strikes.push({ circle, bright: circle.material.uniforms.boost.value, at, p, r, kind, born: performance.now(), struck: false, heard: false, meteor });
  }

  private fall(s: Strike, serverNow: number, now: number, dt: number): boolean {
    const left = s.at - serverNow;
    const u = s.circle.material.uniforms;
    u.age.value = (now - s.born) / 1000;
    u.done.value = clamp(1 - left / STRIKE_DELAY[s.kind], 0.001, 1);
    u.boost.value = s.bright * (1 + 0.3 * Math.sin(now / 90));
    s.meteor?.update(Math.max(0, left / FALL_MS), dt);
    if (s.meteor && !s.heard && left < 1050) {
      s.heard = true;
      fallNoise(s.p, left / 1000);
    }
    if (left > 0) return true;
    if (!s.struck) {
      s.struck = true;
      s.meteor?.dispose();
      s.meteor = null;
      this.strike(s);
    }
    u.fade.value = clamp(1 + left / 250, 0, 1);
    if (left > -250) return true;
    s.circle.removeFromParent();
    s.circle.material.dispose();
    return false;
  }

  private strike({ kind, p, r }: Strike): void {
    const at: Vec3 = [p[0], p[1] + 0.3, p[2]];
    if (kind === "meteor") {
      crash(p, r, this.cold);
      sound.boom("blast", { at: p, volume: 0.8 });
    } else if (kind === "lightning") {
      const [pale, blue] = this.cold ?? ["#e6f7ff", "#7fcfff"];
      const from = (): Vec3 => [p[0] + (Math.random() - 0.5) * 12, p[1] + 36, p[2] + (Math.random() - 0.5) * 12];
      lightning(from(), at, "#ffffff", blue, 0.3, 0.34, 20, 5);
      lightning(from(), at, pale, blue, 0.12, 0.2, 16, 2);
      flash(at, pale, r * 1.7, 120, 340);
      shockwave(p, r, pale, blue, 0.3);
      sparks(at, "#ffffff", blue, { count: 34, speed: 8, up: 4 });
      debris(at, ...STONES, { count: 10, speed: 4, up: 5 });
      mark(at, UP, "scorch", "#0e0d10", r * 1.5, 8);
      mark(at, UP, "crack", blue, r * 1.7, 1.6);
      sound.play(THUNDER, { at: p, reach: 110 });
      sound.boom("boom", { at: p, volume: 0.6 });
    } else if (kind === "ice") {
      const spikes = beast("spikes");
      spikes.body.position.set(...p);
      spikes.body.rotation.y = Math.random() * 6.28;
      const wide = r / SPIKES_R;
      spikes.body.scale.set(wide, 0.85 + 0.25 * Math.random(), wide);
      for (let i = 0; i < SPIKES; i++) spikes.joints[`spike${i}`].position.y = -DEEP;
      this.scene.add(spikes.body);
      this.ice.push({ spikes, born: performance.now(), p, r, broken: false });
      mark(at, UP, "frost", "#dff5ff", r * 2.6, 7);
      mark(at, UP, "crack", "#8fdcff", r * 1.8, 1.2);
      flash(at, "#cfeeff", 1.4, 30, 300);
      smoke(at, "#eefaff", "#c4e8ff", { count: 12, alpha: 0.4, lit: 0.8, ring: r * 0.5, out: 1.8, up: 0.5, size: 0.7, grow: 2.4, life: 1.3 });
      particles.emit({ at, kind: "shard", count: 22, color: "#f2fdff", color2: "#9fdcff", solid: 1, lit: 0.6, ring: r * 0.4, out: 2.5, speed: 2, up: 5.5, gravity: 11, size: 0.2, spin: 7, life: 1 });
      sound.play(ICE, { at: p, rate: 0.85 });
    } else if (kind === "venom") {
      // A burst of it, up through the floor.
      flash(at, "#d8ff8a", r * 0.9, 45, 360);
      mark(at, UP, "scorch", "#12200a", r * 1.8, 8);
      mark(at, UP, "crack", "#9dff3a", r * 1.9, 2.6);
      particles.emit({ at, kind: "wisp", count: 26, color: "#e4ff9a", color2: "#4fae1a", solid: 0.5, alpha: 0.8, ring: r * 0.3, out: 1.2, speed: 1, up: 9, gravity: 13, size: 0.7, grow: 1.5, spin: 2, life: 1 });
      sparks(at, "#f0ffc0", "#7fd82a", { count: 30, speed: 3.5, up: 8.5, gravity: 14, life: 1.1 });
      smoke(at, "#86a84a", "#3c5420", { count: 12, ring: r * 0.5, out: 1.8, up: 1.4, alpha: 0.45, size: 0.8, grow: 2.4, life: 1.5 });
      sound.fx("hiss", { at: p, rate: 0.7 });
      sound.play("glass", { at: p, volume: 0.35, rate: 0.6 });
    } else {
      // A boss, coming down.
      dustRing(p, r * 1.2, 1.5);
      smoke(at, "#b3a690", "#948873", { count: 16, ring: r * 0.4, out: 3, up: 1.2, size: 0.9, life: 1.4, alpha: 0.6 });
      debris(at, ...STONES, { count: 30, ring: r * 0.3, out: 4, speed: 2.5, up: 6, size: 0.2 });
      mark(at, UP, "crack", "#ffb35a", r * 2, 2.6);
      mark(at, UP, "scorch", "#15120f", r * 1.6, 7);
      flash(at, "#ffe0a8", 1.6, 40, 300);
      sound.boom("blast", { at: p });
    }
  }

  // Up they come, one after another; then they crack and are gone.
  private grow(ice: Ice, now: number): boolean {
    const ms = now - ice.born;
    for (let i = 0; i < SPIKES; i++) {
      const k = clamp((ms - i * 14) / 130, 0, 1);
      const up = 1 - (1 - k) ** 3 + 0.07 * Math.sin(k * Math.PI);
      ice.spikes.joints[`spike${i}`].position.y = -DEEP * (1 - up) - DEEP * smooth((ms - ICE_MS - i * 12) / 300);
    }
    if (ms > ICE_MS && !ice.broken) {
      ice.broken = true;
      const at: Vec3 = [ice.p[0], ice.p[1] + 0.9, ice.p[2]];
      particles.emit({ at, kind: "shard", count: 34, color: "#f2fdff", color2: "#8fd6ff", solid: 1, lit: 0.6, spread: ice.r * 1.1, speed: 2.4, up: 1.6, gravity: 11, size: 0.24, spin: 7, life: 1 });
      smoke(at, "#eefaff", "#c4e8ff", { count: 7, alpha: 0.3, lit: 0.8, spread: ice.r, up: 0, gravity: 0.4, size: 0.8, grow: 2, life: 1.1 });
      sound.play(ICE, { at: ice.p, volume: 0.6, rate: 1.15 });
    }
    if (ms < ICE_MS + 480) return true;
    this.scene.remove(ice.spikes.body);
    discard(ice.spikes.body);
    return false;
  }

  // ---- All of it, every frame ----

  update(serverNow: number, now: number, dt: number): void {
    if (this.spare) {
      this.scene.remove(this.spare);
      discard(this.spare);
      this.spare = null;
    }
    this.comets.begin(now / 1000);
    this.darts.begin();
    for (const [id, s] of this.shots) {
      if (this.fly(s, serverNow, dt)) continue;
      this.drop(s);
      this.shots.delete(id);
    }
    if (this.breath) this.comets.add(this.breath.comet);
    this.comets.end();
    this.darts.end();
    this.waves = this.waves.filter((w) => this.roll(w, serverNow, now));
    this.strikes = this.strikes.filter((s) => this.fall(s, serverNow, now, dt));
    this.ice = this.ice.filter((i) => this.grow(i, now));
  }

  dispose(): void {
    for (const s of this.shots.values()) this.drop(s);
    lights.remove(this.breath?.glow);
    for (const w of this.waves) {
      w.mesh.removeFromParent();
      w.mesh.material.dispose();
    }
    for (const s of this.strikes) {
      s.circle.removeFromParent();
      s.circle.material.dispose();
      s.meteor?.dispose();
    }
    for (const i of this.ice) {
      this.scene.remove(i.spikes.body);
      discard(i.spikes.body);
    }
    if (this.spare) {
      this.scene.remove(this.spare);
      discard(this.spare);
    }
    this.comets.dispose();
    this.darts.dispose();
  }
}
