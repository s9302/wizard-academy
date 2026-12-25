// Draws a boss and everything it throws: its body (bossModels.ts; how it moves
// is in motion/giants.ts and fliers.ts), its health bar, boulders and orbs,
// shockwave rings, and the marked circles of lightning, meteors and the
// Tyrant's leaps. Used by the trials with a boss (trials/Trial.ts) and by
// Trial VII's boss fight (Game.ts, alongside the battle royale's combat).
//
// It's shown a moment in the past, on a smooth path through the server's
// updates, like the monsters; but it draws back for an attack the moment we
// hear of it, and the blow comes down when the server says so. A leap is
// shown right on time too (we know where and when it lands): you have to be
// gone when it does.

import * as THREE from "three";
import { BOSSES, type BossKind, type BossShot, bossShotAt, LEAP_HIGH, leapPoint, SHOT_RANGE, STRIKE_DELAY_MS, STRIKE_RADIUS, type StrikeKind, TYRANT, WAVE_RANGE, WAVE_SPEED } from "../../../shared/src/bosses.ts";
import { CREATURE_DELAY_MS } from "../../../shared/src/constants.ts";
import { segmentHitsCapsule } from "../../../shared/src/levels/geometry.ts";
import type { ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { redden, stomp } from "../graphics/creatureFx.ts";
import { glowMat } from "../graphics/glow.ts";
import { particles } from "../graphics/Particles.ts";
import type { Ground } from "../motion/avatarMotion.ts";
import type { Creature } from "../motion/creature.ts";
import { clamp, mix, smooth } from "../motion/ease.ts";
import type { Model } from "../motion/model.ts";
import { Track } from "../motion/Track.ts";
import type { ServerClock } from "../ServerClock.ts";
import { bossBody } from "./bossModels.ts";

export { glowMat };

type Flying = { shot: BossShot; mesh: THREE.Mesh };
type WaveView = { mesh: THREE.Mesh; start: number };
type StrikeView = { marker: THREE.Mesh; at: number; p: Vec3; r: number; kind: StrikeKind; struck: boolean; effect: THREE.Object3D | null; delay: number };

const DOWN_MS = 3200; // knocked out: how long it lies there,
const SINK_MS = 1300; // the last of it sinking away
// Lying on the ground: how high its middle is.
const THICK: Record<BossKind, number> = { golem: 0.9, wraith: 0.5, tyrant: 0.9, wyrm: 0.9, lich: 0.4 };

const STRIKE_COLOR: Record<StrikeKind, string> = { lightning: "#ff4a3d", leap: "#ff8a2a", meteor: "#ffb347", ice: "#8fe3ff" };
const STRIKE_DELAY: Record<StrikeKind, number> = { lightning: STRIKE_DELAY_MS, leap: TYRANT.leapDelayMs, meteor: TYRANT.meteorDelayMs, ice: 1200 };

export class BossView {
  readonly kind: BossKind;
  private scene: THREE.Scene;
  private clock: ServerClock;
  private root = new THREE.Group(); // at its middle
  private model: Model;
  private mover: Creature;
  private track = new Track<null>();
  private last = performance.now();
  private bar: HTMLElement;
  private fill: HTMLElement;
  private state: "sleep" | "fight" | "dead" = "sleep";
  private leap: { from: Vec3; to: Vec3; start: number; end: number } | null = null; // (server times)
  private down: { at: number; y: number; floor: number } | null = null; // knocked out
  private windup = false;
  private hp = 0;
  private hurtAt = -Infinity;
  private shots = new Map<number, Flying>();
  private waves: WaveView[] = [];
  private strikes: StrikeView[] = [];

  constructor(scene: THREE.Scene, hud: HTMLElement, clock: ServerClock, kind: BossKind, home: Vec3) {
    this.scene = scene;
    this.clock = clock;
    this.kind = kind;
    const big = kind === "tyrant" ? 2 : 1.6;
    const { model, mover } = bossBody(kind, (x, z, hard) => stomp(this.root, BOSSES[kind].height, x, z, hard, big));
    this.model = model;
    this.mover = mover;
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
    return t === null ? null : t * range;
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
        if (msg.state === "fight" && this.state === "sleep") sound.fx("sting", { rate: 0.6 });
        if (msg.windup && !this.windup) {
          sound.fx("charge", { at: msg.p, rate: 0.6 });
          this.mover.draw(msg.act ?? "slam", msg.ms ?? 800, now);
        } else if (!msg.windup && this.windup) this.mover.land(now);
        this.state = msg.state;
        this.windup = msg.windup;
        this.hp = msg.hp;
        this.fill.style.width = `${(100 * msg.hp) / Math.max(1, msg.max)}%`;
        return true;
      }
      case "bossShot": {
        const s = msg.shot;
        const mesh = new THREE.Mesh(
          s.kind === "rock" ? new THREE.DodecahedronGeometry(s.radius, 0) : new THREE.IcosahedronGeometry(s.radius, 1),
          s.kind === "rock" ? new THREE.MeshLambertMaterial({ color: "#7d7890", flatShading: true }) : glowMat(s.kind === "frost" ? "#cff4ff" : "#c58fff", 2.8),
        );
        mesh.castShadow = true;
        mesh.position.set(...s.o);
        this.scene.add(mesh);
        this.shots.set(s.id, { shot: s, mesh });
        sound.fx(s.kind === "rock" ? "heavySwing" : "bolt", { at: s.o, rate: s.kind === "rock" ? 0.6 : 0.7 });
        // (Thrown without drawing back first; else it's in the middle of it already.)
        if (s.kind !== "frost") this.mover.act.strike(s.kind === "rock" ? "throw" : "cast", performance.now());
        return true;
      }
      case "bossShotEnd": {
        const f = this.shots.get(msg.id);
        if (f) {
          this.scene.remove(f.mesh);
          f.mesh.geometry.dispose();
          this.shots.delete(msg.id);
          particles.emit({ at: msg.p, count: 18, color: f.shot.kind === "rock" ? "#9a96aa" : f.shot.kind === "frost" ? "#cff4ff" : "#c58fff", speed: 3, life: 0.5, size: 0.2, gravity: f.shot.kind === "rock" ? 8 : 0 });
          sound.play(f.shot.kind === "rock" ? "mining1" : "glass", { at: msg.p, volume: 0.7 });
        }
        return true;
      }
      case "bossWave": {
        const color = { wraith: "#8fe3ff", tyrant: "#ffcf5a", golem: "#ffb347", wyrm: "#bff4ff", lich: "#9a7bff" }[this.kind];
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.18, 6, 48), glowMat(color, 2.5));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(msg.o[0], msg.o[1] + 0.25, msg.o[2]);
        this.scene.add(ring);
        this.waves.push({ mesh: ring, start: msg.time });
        sound.fx("rumble", { at: msg.o });
        sound.play("softHeavy", { at: msg.o });
        this.mover.act.strike("slam", performance.now()); // (down out of a leap)
        if (this.kind === "tyrant") particles.emit({ at: msg.o, count: 40, color: "#9a96aa", color2: "#ffcf5a", speed: 6, up: 3, life: 0.8, size: 0.3, gravity: 9 });
        return true;
      }
      case "bossStrike": {
        const kind = msg.kind ?? "lightning";
        const r = msg.r ?? STRIKE_RADIUS;
        const marker = new THREE.Mesh(
          new THREE.RingGeometry(r - 0.25, r, 40),
          new THREE.MeshBasicMaterial({ color: STRIKE_COLOR[kind], transparent: true, opacity: 0.8, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false }),
        );
        marker.rotation.x = -Math.PI / 2;
        marker.position.set(msg.p[0], msg.p[1] + 0.05, msg.p[2]);
        // A faint fill, so a big circle reads as an area, not just a line.
        const fill = new THREE.Mesh(
          new THREE.CircleGeometry(r - 0.25, 40),
          new THREE.MeshBasicMaterial({ color: STRIKE_COLOR[kind], transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false }),
        );
        marker.add(fill);
        this.scene.add(marker);
        this.strikes.push({ marker, at: msg.at, p: msg.p, r, kind, struck: false, effect: null, delay: STRIKE_DELAY[kind] });
        if (kind === "lightning" || kind === "ice") this.mover.act.strike("call", performance.now());
        if (kind === "leap") this.leap = { from: this.track.latest ?? msg.p, to: [msg.p[0], msg.p[1] + BOSSES[this.kind].height, msg.p[2]], start: msg.at - TYRANT.leapDelayMs, end: msg.at };
        return true;
      }
      default:
        return false;
    }
  }

  // Knocked out.
  private fell(p: Vec3, now: number): void {
    const at = this.root.position;
    this.down = { at: now, y: at.y, floor: 0 };
    particles.emit({ at: p, count: 120, color: BOSSES[this.kind].color, color2: "#ffffff", speed: 7, up: 2, life: 1.6, size: 0.4, gravity: 4 });
    sound.fx("explosion");
    sound.fx("victory");
  }

  // ground: the floor's height under a point.
  update(ground: Ground): void {
    const now = performance.now();
    const serverNow = this.clock.now();
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    if (this.down) this.lie(this.down, now, ground);
    else this.move(serverNow, now, dt, ground);
    this.bar.hidden = this.state !== "fight";
    for (const [id, f] of this.shots) {
      const t = (serverNow - f.shot.time) / 1000;
      f.mesh.position.set(...bossShotAt(f.shot, Math.max(0, t)));
      f.mesh.rotation.x += 0.1;
      if (t * f.shot.speed > SHOT_RANGE + 2) {
        this.scene.remove(f.mesh);
        this.shots.delete(id);
      }
      if (f.shot.kind !== "rock" && Math.random() < 0.5) particles.emit({ at: f.mesh.position, count: 1, color: f.shot.kind === "frost" ? "#e6fbff" : "#c58fff", speed: 0.2, life: 0.4, size: 0.2 });
    }
    this.waves = this.waves.filter((w) => {
      const r = ((serverNow - w.start) / 1000) * WAVE_SPEED;
      if (r > WAVE_RANGE) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose();
        return false;
      }
      w.mesh.scale.set(Math.max(0.1, r), Math.max(0.1, r), 1);
      return true;
    });
    this.strikes = this.strikes.filter((s) => this.updateStrike(s, now, serverNow));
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
    // The Lich blinks: a puff where it was, and one where it is.
    if (this.kind === "lich" && this.state === "fight" && from.distanceTo(root.position) > 3) {
      for (const at of [from, root.position.clone()]) particles.emit({ at, count: 40, color: "#b48cff", color2: "#1a0830", speed: 4, life: 0.7, size: 0.3 });
      sound.fx("blink", { at: [pose.x, pose.y, pose.z] });
    }
    mover.update({ now, dt, x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, vx: pose.vx, vy: pose.vy, vz: pose.vz, ground });
    redden(this.model.mats, mover.act.up, now - this.hurtAt);
    this.trail(dt);
  }

  // Frost, sparks and shreds of cloud. (each: how many a second)
  private trail(dt: number): void {
    const { x, y, z } = this.root.position;
    const each = { golem: 0, wraith: 24, tyrant: this.state === "fight" ? 15 : 0, wyrm: 18, lich: 21 }[this.kind];
    if (Math.random() >= each * dt) return;
    if (this.kind === "wyrm") particles.emit({ at: [x, y, z], count: 1, color: "#e6fbff", color2: "#8fe3ff", speed: 0.5, spread: 3, life: 1.2, size: 0.2, gravity: 2 });
    else if (this.kind === "lich") particles.emit({ at: [x, y - 1.5, z], count: 1, color: "#9a7bff", color2: "#2a1050", speed: 0.4, spread: 1, life: 1, size: 0.3, gravity: -0.5 });
    else if (this.kind === "wraith") particles.emit({ at: [x, y, z], count: 1, color: "#8fe3ff", color2: "#5a3cff", speed: 0.6, spread: 1.6, life: 1.2, size: 0.3, gravity: 1 });
    else particles.emit({ at: this.model.joints.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1, 0)), count: 1, color: "#8fe3ff", color2: "#ffffff", speed: 0.8, spread: 1.2, life: 0.6, size: 0.18 });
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

  // A marked circle: it pulses and closes in a little, then whatever it
  // marked arrives (a bolt from the sky, a meteor, or the Tyrant itself).
  private updateStrike(s: StrikeView, now: number, serverNow: number): boolean {
    const left = s.at - serverNow;
    (s.marker.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.5 * Math.abs(Math.sin(now / 90));
    s.marker.scale.setScalar(1 - (Math.max(0, left) / s.delay) * 0.3);
    // A meteor falls into its circle during the last 600 ms.
    if (s.kind === "meteor" && left < 600 && left > 0) {
      if (!s.effect) {
        s.effect = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), glowMat("#ff8a2a", 3));
        this.scene.add(s.effect);
      }
      const k = left / 600;
      s.effect.position.set(s.p[0] + k * 8, s.p[1] + k * 30, s.p[2] - k * 4);
      if (Math.random() < 0.8) particles.emit({ at: s.effect.position, count: 2, color: "#ffb347", color2: "#ff4a3d", speed: 0.5, life: 0.5, size: 0.4 });
    }
    if (left <= 0 && !s.struck) {
      s.struck = true;
      const at: Vec3 = [s.p[0], s.p[1] + 0.3, s.p[2]];
      if (s.kind === "ice") {
        // Ice spikes burst up out of the ground.
        const g = new THREE.Group();
        const ice = glowMat("#cff4ff", 1.6);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.random();
          const r = i === 0 ? 0 : s.r * 0.5;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2 + Math.random() * 1.4, 5), ice);
          spike.position.set(Math.cos(a) * r, 1, Math.sin(a) * r);
          spike.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5);
          g.add(spike);
        }
        g.position.set(s.p[0], s.p[1], s.p[2]);
        s.effect = g;
        this.scene.add(g);
        particles.emit({ at, count: 40, color: "#ffffff", color2: "#8fe3ff", speed: 4, up: 3, life: 0.7, size: 0.25, gravity: 8 });
        sound.play("glass", { at: s.p, rate: 0.8 });
      } else if (s.kind === "lightning") {
        s.effect = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 40, 8, 1, true), glowMat("#dff6ff", 4));
        s.effect.position.set(s.p[0], s.p[1] + 20, s.p[2]);
        this.scene.add(s.effect);
        particles.emit({ at, count: 50, color: "#dff6ff", color2: "#8fe3ff", speed: 5, up: 2, life: 0.6, size: 0.25 });
        sound.fx("thunder", { at: s.p });
        sound.fx("explosion", { at: s.p, volume: 0.6 });
      } else {
        if (s.effect) s.effect.visible = false;
        const meteor = s.kind === "meteor";
        particles.emit({ at, count: meteor ? 70 : 90, color: meteor ? "#ff8a2a" : "#9a96aa", color2: meteor ? "#ffe066" : "#ffcf5a", speed: meteor ? 6 : 7, up: 3, life: 0.9, size: 0.35, gravity: 8 });
        sound.fx("explosion", { at: s.p, volume: meteor ? 0.8 : 1 });
        if (!meteor) sound.fx("rumble", { at: s.p });
      }
    }
    if (left < -250) {
      this.scene.remove(s.marker);
      s.marker.geometry.dispose();
      if (s.effect) this.scene.remove(s.effect);
      return false;
    }
    return true;
  }

  dispose(): void {
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
    for (const f of this.shots.values()) this.scene.remove(f.mesh);
    for (const w of this.waves) this.scene.remove(w.mesh);
    for (const s of this.strikes) {
      this.scene.remove(s.marker);
      if (s.effect) this.scene.remove(s.effect);
    }
    this.bar.remove();
  }
}
