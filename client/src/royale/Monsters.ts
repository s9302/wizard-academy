// Draws the battle royale's monsters. The server says where they are ~10
// times a second; they're shown a moment in the past, on a smooth path through
// those places (motion/Track.ts), like other players. Each kind has its own
// body (monsterModels.ts) and way of moving: slimes hop, wolves gallop, golems
// stomp (motion/beasts.ts, giants.ts, fliers.ts). A wind-up (the attack you
// can still dodge) draws them back and turns them red; then comes the blow.

import * as THREE from "three";
import { CREATURE_DELAY_MS } from "../../../shared/src/constants.ts";
import { segmentHitsCapsule } from "../../../shared/src/levels/geometry.ts";
import { type MonsterKind, MONSTERS, type MonsterState, rideHeight } from "../../../shared/src/monsters.ts";
import { sound } from "../audio/Sound.ts";
import { redden, stomp } from "../graphics/creatureFx.ts";
import { particles } from "../graphics/Particles.ts";
import type { Ground } from "../motion/avatarMotion.ts";
import { Slime, Undead, Wolf } from "../motion/beasts.ts";
import type { Creature, Joints } from "../motion/creature.ts";
import { clamp, smooth } from "../motion/ease.ts";
import { DEATH_SHOW_MS } from "../motion/fall.ts";
import { Imp, Witch, youngDragon } from "../motion/fliers.ts";
import { type Frame, golem } from "../motion/giants.ts";
import type { Model } from "../motion/model.ts";
import { Track } from "../motion/Track.ts";
import { buildMonster } from "./monsterModels.ts";

type View = {
  kind: MonsterKind;
  root: THREE.Group; // at the monster's middle
  model: Model;
  mover: Creature;
  track: Track<null>;
  speed: THREE.Vector3; // m/s
  bar: THREE.Sprite;
  hp: number;
  attacking: boolean;
  hurtAt: number; // performance.now()
  bornAt: number;
};
type Dying = { v: View; at: number; y: number; floor: number }; // floor: from its middle

const GROW_MS = 380; // out of nowhere, to its full size
const FRIEND_TINT = "#4ab8ff"; // a beast on your side
const FOE_TINT = "#ff4a4a"; // another Druid's
const ATTACK: Record<MonsterKind, string> = { slime: "jump", wolf: "bite", skeleton: "slash", zombie: "grab", imp: "throw", witch: "throw", golem: "slam", dragon: "breath" };
// Knocked out and lying down: how high its middle is.
const THICK: Record<MonsterKind, number> = { slime: 0.1, wolf: 0.24, skeleton: 0.15, zombie: 0.15, imp: 0.25, witch: 0.25, golem: 0.6, dragon: 0.5 };
const BLOOD: Record<MonsterKind, string> = { slime: "#5ad16e", wolf: "#6a5a9a", imp: "#ff7a2e", golem: "#9a96aa", skeleton: "#e6e0cc", zombie: "#7fa36a", witch: "#c05bff", dragon: "#ff5a1a" };

function moverFor(kind: MonsterKind, joints: Joints, thud: Frame["thud"]): Creature {
  switch (kind) {
    case "slime":
      return new Slime(joints);
    case "wolf":
      return new Wolf(joints);
    case "skeleton":
    case "zombie":
      return new Undead(kind, joints);
    case "imp":
      return new Imp(joints);
    case "witch":
      return new Witch(joints);
    case "dragon":
      return youngDragon(joints);
    case "golem":
      return golem(joints, 1, 1, thud);
  }
}

function healthBar(): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 14;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false }));
  s.scale.set(0.9, 0.13, 1);
  return s;
}

function drawBar(bar: THREE.Sprite, frac: number): void {
  const t = bar.material.map as THREE.CanvasTexture;
  const g = (t.image as HTMLCanvasElement).getContext("2d")!;
  g.clearRect(0, 0, 96, 14);
  g.fillStyle = "rgba(0,0,0,0.6)";
  g.fillRect(0, 0, 96, 14);
  g.fillStyle = "#ff7a3d";
  g.fillRect(2, 2, 92 * frac, 10);
  t.needsUpdate = true;
}

export class MonsterViews {
  private scene: THREE.Scene;
  private views = new Map<number, View>();
  private dying: Dying[] = [];
  private last = performance.now();
  private ground: Ground | null = null;

  // isFriend: is this player (a Druid) you or on your team?
  private isFriend: (owner: number) => boolean;

  constructor(scene: THREE.Scene, isFriend: (owner: number) => boolean = () => false) {
    this.scene = scene;
    this.isFriend = isFriend;
  }

  // The server's latest list, and when they were there (its clock).
  set(list: MonsterState[], time: number): void {
    const now = performance.now();
    const keep = new Set(list.map((m) => m.id));
    for (const [id, v] of this.views) {
      if (keep.has(id)) continue;
      this.views.delete(id);
      this.dispose(v);
    }
    for (const m of list) {
      const v = this.views.get(m.id) ?? this.add(m, now);
      v.track.push(time, m.p, m.ry, null);
      if (m.hp !== v.hp) {
        if (v.hp >= 0 && m.hp < v.hp) this.hurt(v, now);
        v.hp = m.hp;
        drawBar(v.bar, m.hp / (m.max ?? MONSTERS[m.kind].hp));
      }
      if (m.attacking && !v.attacking) {
        this.growl(v);
        v.mover.draw(ATTACK[m.kind], MONSTERS[m.kind].windupMs, now);
      } else if (!m.attacking && v.attacking) v.mover.land(now);
      v.attacking = m.attacking;
    }
  }

  private add(m: MonsterState, now: number): View {
    const model = buildMonster(m.kind);
    const root = new THREE.Group();
    root.add(model.body);
    const bar = healthBar();
    bar.position.y = MONSTERS[m.kind].height + 0.7;
    root.add(bar);
    if (m.owner !== undefined) {
      // A Druid's beast takes on a color: blue if it's on your side (yours
      // or a teammate's), red if it's someone else's.
      const side = new THREE.Color(this.isFriend(m.owner) ? FRIEND_TINT : FOE_TINT);
      for (const mat of model.mats) mat.color.lerp(side, 0.65);
    }
    root.position.set(...m.p);
    root.rotation.y = m.ry;
    root.scale.setScalar(0.01);
    this.scene.add(root);
    const mover = moverFor(m.kind, model.joints, (x, z, hard) => stomp(root, MONSTERS[m.kind].height, x, z, hard));
    const v: View = { kind: m.kind, root, model, mover, track: new Track(), speed: new THREE.Vector3(), bar, hp: -1, attacking: false, hurtAt: -Infinity, bornAt: now };
    this.views.set(m.id, v);
    particles.emit({ at: m.p, count: 30, color: "#b48cff", color2: "#2a1050", speed: 3, life: 0.8, size: 0.3 });
    return v;
  }

  private growl(v: View): void {
    const at: [number, number, number] = [v.root.position.x, v.root.position.y, v.root.position.z];
    if (v.kind === "golem") sound.play(["mining0", "mining1"], { at, rate: 0.6 });
    else if (v.kind === "wolf") sound.fx("sting", { at, volume: 0.5, rate: 1.6 });
    else if (v.kind === "imp" || v.kind === "witch") sound.fx("charge", { at, volume: 0.5, rate: v.kind === "witch" ? 1.3 : 1.8 }); // winding up a throw
    else if (v.kind === "dragon") sound.fx("rumble", { at, volume: 0.8, rate: 1.3 });
    else if (v.kind === "skeleton") sound.play(["mining0", "mining1"], { at, rate: 1.6, volume: 0.6 });
    else sound.play("softHeavy", { at, rate: 1.4 });
  }

  private hurt(v: View, now: number): void {
    if (now - v.hurtAt > 160) v.mover.flinch();
    v.hurtAt = now;
  }

  // A monster went down: it keels over, lies there a moment, and sinks away (see update).
  died(id: number): void {
    const v = this.views.get(id);
    if (!v) return;
    const { x, y, z } = v.root.position;
    particles.emit({ at: v.root.position, count: 36, color: BLOOD[v.kind], color2: "#ffffff", speed: 4, up: 1.5, life: 1, size: 0.3, gravity: 6 });
    sound.play(v.kind === "golem" ? "metalHeavy0" : "punchHeavy1", { at: [x, y, z] });
    this.views.delete(id);
    v.bar.visible = false;
    v.root.scale.setScalar(1);
    const below = this.ground?.(x, y, z, 0.2, 14) ?? null;
    this.dying.push({ v, at: performance.now(), y, floor: below === null ? -rideHeight(MONSTERS[v.kind]) : below - y });
  }

  // Your spell or blade hit this one (false: there's no such monster).
  flash(id: number): boolean {
    const v = this.views.get(id);
    if (!v) return false;
    this.hurt(v, performance.now());
    return true;
  }

  // Where one is (for sounds), or null.
  positionOf(id: number): [number, number, number] | null {
    const v = this.views.get(id);
    return v ? [v.root.position.x, v.root.position.y, v.root.position.z] : null;
  }

  // How far along a ray (from, unit dir) it first passes through one, or null.
  firstAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number): number | null {
    let best: number | null = null;
    const to = from.clone().addScaledVector(dir, range).toArray();
    for (const v of this.views.values()) {
      const { height, radius } = MONSTERS[v.kind];
      const t = segmentHitsCapsule(from.toArray(), to, v.root.position.toArray(), Math.max(0, height - radius), radius, 0.1);
      if (t !== null && (best === null || t < best)) best = t;
    }
    return best === null ? null : best * range;
  }

  private dispose(v: View): void {
    this.scene.remove(v.root);
    v.root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
        o.geometry.dispose();
        const m = o.material as THREE.Material & { map?: THREE.Texture };
        m.map?.dispose();
        m.dispose();
      }
    });
  }

  // serverNow: the server's clock. ground: the floor's height under a point.
  update(serverNow: number, ground: Ground): void {
    const now = performance.now();
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    this.ground = ground;
    this.dying = this.dying.filter((d) => this.sink(d, now, dt));
    for (const v of this.views.values()) {
      const pose = v.track.pose(serverNow - CREATURE_DELAY_MS);
      if (!pose) continue;
      v.root.position.set(pose.x, pose.y, pose.z);
      v.root.rotation.y = pose.yaw;
      v.speed.set(pose.vx, pose.vy, pose.vz);
      const grown = clamp((now - v.bornAt) / GROW_MS, 0, 1) - 1;
      v.root.scale.setScalar(Math.max(0.01, 1 + 2.2 * grown ** 3 + 1.2 * grown ** 2)); // (a little too big, then right)
      v.mover.update({ now, dt, x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, vx: pose.vx, vy: pose.vy, vz: pose.vz, ground });
      redden(v.model.mats, v.mover.act.up, now - v.hurtAt);
      this.trail(v, dt);
    }
  }

  // Sparks and embers.
  private trail(v: View, dt: number): void {
    const { x, y, z } = v.root.position;
    if (v.kind === "witch" && Math.random() < 7 * dt) particles.emit({ at: [x, y - 0.3, z], count: 1, color: "#d07bff", color2: "#4a2a6e", speed: 0.3, life: 0.6, size: 0.12, gravity: 0.5 });
    else if (v.kind === "imp" && Math.random() < 9 * dt) particles.emit({ at: [x, y + 0.1, z], count: 1, color: "#ffb347", color2: "#ff3a1a", speed: 0.4, up: 1, life: 0.5, size: 0.12, gravity: -1 });
    else if (v.kind === "dragon" && v.attacking && Math.random() < 30 * dt) {
      const at = v.model.joints.fire.getWorldPosition(new THREE.Vector3());
      particles.emit({ at, count: 1, color: "#ffb347", color2: "#ff3a1a", speed: 0.6, up: 1, life: 0.4, size: 0.2 });
    }
  }

  // One that's down. false: it's gone.
  private sink({ v, at, y, floor }: Dying, now: number, dt: number): boolean {
    const ms = now - at;
    if (ms >= DEATH_SHOW_MS) {
      this.dispose(v);
      return false;
    }
    // (Running, it slides on a little.)
    const slide = Math.exp(-ms / 90) * dt;
    v.root.position.x += v.speed.x * slide;
    v.root.position.z += v.speed.z * slide;
    v.mover.fall(ms, floor, THICK[v.kind]);
    if (v.kind !== "skeleton" && v.kind !== "zombie") v.root.position.y = y - smooth((ms - DEATH_SHOW_MS + 900) / 900) * (THICK[v.kind] * 2 + 0.3); // (those two do it themselves)
    redden(v.model.mats, 0, now - v.hurtAt);
    return true;
  }

  clear(): void {
    for (const v of this.views.values()) this.dispose(v);
    this.views.clear();
    for (const d of this.dying) this.dispose(d.v);
    this.dying = [];
  }
}
