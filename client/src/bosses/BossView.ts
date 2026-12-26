// Draws a boss: its body (bossModels.ts; how it moves is in motion/giants.ts,
// fliers.ts and basilisk.ts) and its health bar. What it throws and calls down is in
// BossAttacks.ts. Used by the trials with a boss (trials/Trial.ts) and by
// Trial VII's boss fight (Game.ts, alongside the battle royale's combat).
//
// It's shown a moment in the past, on a smooth path through the server's
// updates, like the monsters; but it draws back for an attack the moment we
// hear of it, and the blow comes down when the server says so. A leap is
// shown right on time too (we know where and when it lands): you have to be
// gone when it does.

import * as THREE from "three";
import { BASILISK, BOSSES, type BossKind, LEAP_HIGH, leapPoint, TYRANT } from "../../../shared/src/bosses.ts";
import { CREATURE_DELAY_MS } from "../../../shared/src/constants.ts";
import { segmentHitsCapsule } from "../../../shared/src/levels/geometry.ts";
import type { Pipe } from "../../../shared/src/levels/types.ts";
import type { ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { BOSS_ROARS, type FxId, GHOSTS } from "../audio/recorded.ts";
import { sound } from "../audio/Sound.ts";
import type { Beast } from "../graphics/beast.ts";
import { redden, stomp } from "../graphics/creatureFx.ts";
import { lights } from "../graphics/lightPool.ts";
import { blink, celebrate, debris, flames, flash, lightning, shockwave, smoke, sparks } from "../graphics/effects.ts";
import { particles } from "../graphics/Particles.ts";
import { discard } from "../graphics/screen.ts";
import type { Ground } from "../motion/avatarMotion.ts";
import type { Creature } from "../motion/creature.ts";
import { clamp, mix, smooth } from "../motion/ease.ts";
import { Serpent } from "../motion/basilisk.ts";
import { Track } from "../motion/Track.ts";
import type { ServerClock } from "../ServerClock.ts";
import { BossAttacks } from "./BossAttacks.ts";
import { bossBody } from "./bossModels.ts";
import { Gaze } from "./Gaze.ts";

const DOWN_MS = 3200; // knocked out: how long it lies there,
const SINK_MS = 1300; // the last of it sinking away
// Lying on the ground: how high its middle is.
const THICK: Record<BossKind, number> = { golem: 0.9, wraith: 0.5, tyrant: 0.9, wyrm: 0.9, lich: 0.4, basilisk: 0.8, magister: 0.4 };

const VOICE: Partial<Record<BossKind, FxId | readonly FxId[]>> = { golem: "stoneRoar", tyrant: BOSS_ROARS, wyrm: BOSS_ROARS, wraith: GHOSTS, lich: GHOSTS };

export class BossView {
  readonly kind: BossKind;
  private scene: THREE.Scene;
  private clock: ServerClock;
  private root = new THREE.Group(); // at its middle
  private model: Beast;
  private mover: Creature;
  private attacks: BossAttacks;
  private track = new Track<null>();
  private last = performance.now();
  private bar: HTMLElement;
  private fill: HTMLElement;
  private state: "sleep" | "fight" | "dead" = "sleep";
  private leap: { from: Vec3; to: Vec3; start: number; end: number } | null = null; // (server times)
  private down: { at: number; y: number; floor: number } | null = null; // knocked out
  private windup = false;
  private hp = 0;
  private part = 1; // of its health
  private hurtAt = -Infinity;
  private at = new THREE.Vector3();
  private ahead = new THREE.Vector3();

  private snake: Serpent | null = null;
  private gaze: Gaze | null = null;

  constructor(scene: THREE.Scene, hud: HTMLElement, clock: ServerClock, kind: BossKind, home: Vec3, pipes?: Pipe[]) {
    this.scene = scene;
    this.clock = clock;
    this.kind = kind;
    const big = kind === "tyrant" ? 2 : 1.6;
    const { model, mover } = bossBody(kind, (x, z, hard) => stomp(this.root, BOSSES[kind].height, x, z, hard, big), pipes);
    this.model = model;
    this.mover = mover;
    if (mover instanceof Serpent) {
      this.snake = mover;
      this.gaze = new Gaze(hud);
    }
    this.attacks = new BossAttacks(scene, kind);
    this.root.add(model.body);
    this.root.position.set(...home);
    scene.add(this.root);
    this.bar = document.createElement("div");
    this.bar.id = "boss-bar";
    this.bar.hidden = true;
    const name = document.createElement("div");
    name.className = "boss-name";
    name.textContent = BOSSES[kind].name;
    const track = document.createElement("div");
    track.className = "boss-track";
    this.fill = document.createElement("div");
    this.fill.className = "boss-fill";
    track.appendChild(this.fill);
    this.bar.append(name, track);
    hud.appendChild(this.bar);
  }

  get fighting(): boolean {
    return this.state === "fight";
  }

  // How far along a ray (from, unit dir) it reaches the boss, or null.
  firstAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number): number | null {
    if (this.state === "dead") return null;
    const t = segmentHitsCapsule(from.toArray(), from.clone().addScaledVector(dir, range).toArray(), this.root.position.toArray(), 0, BOSSES[this.kind].radius, 0);
    let near = t === null ? Infinity : t * range;
    // The rest of a long one.
    const to = from.clone().addScaledVector(dir, range).toArray();
    for (const [i, p] of (this.snake?.along ?? []).entries()) {
      const k = i % 2 ? segmentHitsCapsule(from.toArray(), to, p.toArray(), 0, BASILISK.thick * (i > 18 ? 0.5 : 0.9), 0) : null;
      if (k !== null) near = Math.min(near, k * range);
    }
    return near === Infinity ? null : near;
  }

  // Returns true if it was a boss message.
  onMessage(msg: ServerMsg): boolean {
    switch (msg.t) {
      case "boss": {
        const now = performance.now();
        if (msg.state === "dead") {
          if (this.state === "fight") this.fell(msg.p, now);
          else if (this.state === "sleep") this.down = { at: -Infinity, y: 0, floor: 0 }; // (it was before we got here)
        } else {
          if (this.state === "dead") {
            // Back again, asleep where it began.
            this.track.clear();
            this.down = this.leap = null;
            this.root.visible = true;
          }
          this.track.push(msg.time, msg.p, msg.ry, null);
        }
        if (msg.hp < this.hp && msg.state === "fight") {
          if (now - this.hurtAt > 250) this.mover.flinch();
          this.hurtAt = now;
        }
        if (msg.state === "fight" && this.state === "sleep") {
          sound.fx("sting", { rate: 0.6 });
          this.roar(msg.p, 1, now);
        }
        if (msg.windup && !this.windup) {
          sound.fx("charge", { at: msg.p, rate: 0.6 });
          if (now - this.roaredAt > 7000) this.roar(msg.p, 0.6, now);
          this.mover.draw(msg.act ?? "slam", msg.ms ?? 800, now);
        } else if (!msg.windup && this.windup) this.mover.land(now);
        this.state = msg.state;
        this.windup = msg.windup;
        this.hp = msg.hp;
        this.part = msg.hp / Math.max(1, msg.max);
        if (this.snake) this.snake.blind = msg.state !== "sleep" && msg.hp < msg.max * TYRANT.phase3;
        this.fill.style.width = `${(100 * msg.hp) / Math.max(1, msg.max)}%`;
        return true;
      }
      case "bossShot": {
        const { shot } = msg;
        this.attacks.shoot(shot);
        // (Thrown without drawing back first; else it's in the middle of it already.)
        if (shot.kind !== "frost" && shot.kind !== "venom" && shot.kind !== "lance") this.mover.act.strike(shot.kind === "rock" ? "throw" : "cast", performance.now());
        return true;
      }
      case "bossShotEnd":
        this.attacks.land(msg.id, msg.p);
        return true;
      case "bossWave":
        this.attacks.wave(msg.o, msg.time);
        this.mover.act.strike("slam", performance.now()); // (down out of a leap)
        if (this.snake) stomp(this.root, BOSSES[this.kind].height, 0, -3.4, 1, 2);
        return true;
      case "bossStrike": {
        const kind = msg.kind ?? "lightning";
        this.attacks.warn(msg.p, msg.at, msg.r, kind);
        if (kind === "lightning" || kind === "ice") this.mover.act.strike("call", performance.now());
        if (kind === "leap") this.leap = { from: this.track.latest ?? msg.p, to: [msg.p[0], msg.p[1] + BOSSES[this.kind].height, msg.p[2]], start: msg.at - TYRANT.leapDelayMs, end: msg.at };
        return true;
      }
      default:
        return false;
    }
  }

  // Its voice, if it has one. (The snake hisses, and the Magister says nothing.)
  private roaredAt = -Infinity;
  private roar(at: Vec3, volume: number, now: number, rate = 1): void {
    this.roaredAt = now;
    const voice = VOICE[this.kind];
    if (voice) sound.play(voice, { at, volume, rate, reach: 90 });
  }

  // Knocked out.
  private fell(p: Vec3, now: number): void {
    const at = this.root.position;
    this.down = { at: now, y: at.y, floor: 0 };
    // Its magic bursts out of it.
    const { color, height } = BOSSES[this.kind];
    flash(p, "#ffffff", 2.6, 70, 700);
    shockwave([p[0], p[1] - height, p[2]], 9, "#ffffff", color, 0.7);
    celebrate(p, color, "#ffffff", 3);
    particles.emit({ at: p, kind: "wisp", count: 26, color, color2: "#ffffff", solid: 0.15, alpha: 0.6, spread: height * 1.4, speed: 2.4, up: 2.2, drag: 1.4, gravity: -1.2, wander: 0.8, size: 1.1, grow: 1.8, spin: 1.5, life: 2.4 });
    sound.boom("blast");
    this.roar(p, 1, now, 0.75);
    sound.fx("victory");
  }

  // ground: the floor's height under a point. camera: yours.
  update(ground: Ground, camera?: THREE.Camera): void {
    const now = performance.now();
    const serverNow = this.clock.now();
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    if (this.down) this.lie(this.down, now, ground);
    else this.move(serverNow, now, dt, ground);
    this.bar.hidden = this.state !== "fight";
    if (this.kind === "wyrm") {
      const jaws = this.model.joints.fire;
      this.attacks.gather(jaws.getWorldPosition(this.at), jaws.getWorldDirection(this.ahead).negate(), this.down ? 0 : jaws.scale.x * 0.26, now);
    }
    this.attacks.update(serverNow, now, dt);
    if (camera && this.snake && this.gaze) this.gaze.update(this.down ? 0 : this.snake.open, this.snake.staring(now), this.model.joints.head.getWorldPosition(this.at), camera, now, dt);
  }

  private move(serverNow: number, now: number, dt: number, ground: Ground): void {
    const pose = this.track.pose(serverNow - CREATURE_DELAY_MS);
    if (!pose) return;
    const { root, mover, leap } = this;
    if (leap && serverNow > leap.start) {
      // (Once it's down, its path has to get there as well.)
      if (serverNow - CREATURE_DELAY_MS >= leap.end) this.leap = null;
      else {
        const { from, to, start, end } = leap;
        const at = (t: number) => leapPoint(from, to, clamp((t - start) / (end - start), 0, 1), LEAP_HIGH[this.kind] ?? 0);
        const [a, b] = [at(serverNow), at(serverNow - 10)];
        const k = smooth((serverNow - start) / 200); // (from where it was drawn)
        [pose.x, pose.y, pose.z] = [mix(pose.x, a[0], k), mix(pose.y, a[1], k), mix(pose.z, a[2], k)];
        [pose.vx, pose.vy, pose.vz] = [(a[0] - b[0]) * 100, (a[1] - b[1]) * 100, (a[2] - b[2]) * 100];
      }
    }
    const from = root.position.clone();
    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.y = pose.yaw;
    // The Lich and the Magister blink: a puff where it was, and one where it is.
    const slips = this.kind === "lich" || this.kind === "magister";
    if (slips && this.state === "fight" && from.distanceTo(root.position) > 3) {
      for (const at of [from, root.position]) this.kind === "lich" ? blink([at.x, at.y, at.z]) : blink([at.x, at.y, at.z], "#ffd08a", "#ff5a14", "#2a1410");
      sound.fx("blink", { at: [pose.x, pose.y, pose.z] });
    }
    mover.update({ now, dt, x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, vx: pose.vx, vy: pose.vy, vz: pose.vz, ground });
    redden(this.model.mats, mover.act.up, now - this.hurtAt);
    if (this.kind === "magister") this.unmask(dt);
    this.trail(dt);
  }

  // The Magister's mask hangs crooked from phase 2, and is gone in phase 3.
  private off = 0;
  private unmask(dt: number): void {
    const { mask } = this.model.joints;
    const want = this.state !== "fight" ? 0 : this.part < TYRANT.phase3 ? 2 : this.part < TYRANT.phase2 ? 1 : 0;
    const was = this.off;
    this.off += (want - this.off) * (want < was ? 1 : Math.min(1, dt * 5));
    if (was < 1.5 && this.off >= 1.5) {
      const at = mask.getWorldPosition(new THREE.Vector3()).toArray();
      debris(at, "#e0a544", "#8a5a2a", { count: 22, speed: 3.5, up: 3, size: 0.14 });
      flash(at, "#ffe2a0", 2, 60, 500);
      sound.play("glass", { at, rate: 0.6 });
    }
    mask.visible = this.off < 1.5;
    mask.scale.setScalar(mask.visible ? 1 : 0.001);
    mask.rotation.z = 0.28 * Math.min(1, this.off);
    mask.rotation.x = -0.12 * Math.min(1, this.off);
  }

  // Snow, sparks and shreds of cloud. (each: how many a second)
  private trail(dt: number): void {
    const { x, y, z } = this.root.position;
    const each = { golem: 0, wraith: 14, tyrant: this.state === "fight" ? 15 : 0, wyrm: 22, lich: 16, basilisk: 0, magister: 18 }[this.kind];
    if (Math.random() >= each * dt) return;
    if (this.kind === "wyrm") {
      particles.emit({ at: [x, y, z], kind: "flake", count: 1, color: "#ffffff", color2: "#a8e4ff", speed: 0.5, spread: 3, gravity: 1.1, wander: 0.5, spin: 1.5, size: 0.13, grow: 0.9, life: 2 });
      if (Math.random() < 0.3) smoke([x, y - 0.3, z], "#eefaff", "#c4e8ff", { count: 1, alpha: 0.16, lit: 0.8, spread: 2.5, up: 0, gravity: 0.4, size: 0.8, grow: 2, life: 1.6 });
    } else if (this.kind === "lich") {
      smoke([x, y - 1.6, z], "#2c1a4c", "#120a22", { count: 1, alpha: 0.4, spread: 1.2, speed: 0.3, up: 0.1, gravity: 0.2, size: 0.6, grow: 2.2, life: 1.5 });
      particles.emit({ at: [x, y - 1, z], kind: "star", count: 1, color: "#e2ccff", color2: "#8a5cff", spread: 1.8, up: 0.5, gravity: -0.4, wander: 0.4, size: 0.12, life: 1.4 });
    } else if (this.kind === "magister") {
      particles.emit({ at: [x, y - 1.4, z], count: 1, color: "#ffb45a", color2: "#ff4a10", spread: 1.8, up: 0.9, gravity: -0.7, wander: 0.6, size: 0.06, grow: 0.4, life: 1.8 });
      if (Math.random() < 0.5) smoke([x, y - 2, z], "#2a1a18", "#120a0a", { count: 1, alpha: 0.35, spread: 1.2, speed: 0.3, up: 0.1, gravity: 0.2, size: 0.6, grow: 2, life: 1.4 });
      // (The lance, gathering in his hand.)
      if (this.windup && this.mover.act.kind === "lance") {
        const at = this.model.joints.handR.getWorldPosition(new THREE.Vector3()).toArray();
        flames(at, "#ffe2a0", "#ff5a14", { count: 3, spread: 0.25, speed: 0.6, size: 0.4 * (0.4 + this.mover.act.up), life: 0.3 });
        lights.flash(at, "#ff8a3a", 16, 9, 90);
      }
    } else if (this.kind === "wraith") {
      particles.emit({ at: [x, y - 0.4, z], kind: "wisp", count: 1, color: "#8fe3ff", color2: "#6a5cff", solid: 0.2, alpha: 0.35, spread: 1.6, speed: 0.4, up: -0.3, wander: 0.5, spin: 1.2, size: 0.8, grow: 1.7, life: 1.5 });
    } else {
      // (Lightning plays about the crown.)
      const at = this.model.joints.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 0.8, (Math.random() - 0.5) * 1.4));
      sparks(at.toArray(), "#ffffff", "#8fe3ff", { count: 3, speed: 2.4, life: 0.3 });
      if (Math.random() < 0.35) lightning(at.toArray(), [at.x + (Math.random() - 0.5) * 1.6, at.y + (Math.random() - 0.3) * 0.9, at.z + (Math.random() - 0.5) * 1.6], "#ffffff", "#7fcfff", 0.05, 0.12, 5);
    }
  }

  // It falls, lies there, and sinks away.
  private lie(down: { at: number; y: number; floor: number }, now: number, ground: Ground): void {
    const ms = now - down.at;
    const { root } = this;
    root.visible = ms < DOWN_MS;
    if (!root.visible) return;
    if (!down.floor) {
      const below = ground(root.position.x, down.y, root.position.z, 0.2, 40);
      down.floor = below === null ? -BOSSES[this.kind].height : below - down.y;
    }
    this.mover.fall(ms, down.floor, THICK[this.kind]);
    root.position.y = down.y - smooth((ms - DOWN_MS + SINK_MS) / SINK_MS) * (THICK[this.kind] * 2 + 0.6);
    redden(this.model.mats, 0, now - this.hurtAt);
  }

  dispose(): void {
    this.scene.remove(this.root);
    discard(this.root);
    this.attacks.dispose();
    this.gaze?.dispose();
    this.bar.remove();
  }
}
