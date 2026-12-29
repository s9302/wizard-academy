// Draws the battle royale's monsters. The server says where they are ~10
// times a second; they're shown a moment in the past, on a smooth path through
// those places (motion/Track.ts), like other players. Each kind has its own
// body (monsterModels.ts) and way of moving: slimes hop, wolves gallop, golems
// stomp (motion/beasts.ts, giants.ts, fliers.ts). A wind-up (the attack you
// can still dodge) draws them back and turns them red; then comes the blow.

import * as THREE from "three";
import { CREATURE_DELAY_MS } from "../../../shared/src/constants.ts";
import { segmentHitsCapsule } from "../../../shared/src/levels/geometry.ts";
import { CHESSMEN, type Chessman as ChessKind, type MonsterKind, MONSTERS, type MonsterState, rideHeight } from "../../../shared/src/monsters.ts";
import { type FxId, RUBBLE } from "../audio/recorded.ts";
import { sound } from "../audio/Sound.ts";
import type { Beast } from "../graphics/beast.ts";
import { knockedOut, redden, shatter, stomp } from "../graphics/creatureFx.ts";
import { blink, flames } from "../graphics/effects.ts";
import { particles } from "../graphics/Particles.ts";
import { discard } from "../graphics/screen.ts";
import type { Ground } from "../motion/avatarMotion.ts";
import { Slime, Undead, Wolf } from "../motion/beasts.ts";
import type { Creature, Joints } from "../motion/creature.ts";
import { clamp, smooth } from "../motion/ease.ts";
import { DEATH_SHOW_MS } from "../motion/fall.ts";
import { Imp, Witch, youngDragon } from "../motion/fliers.ts";
import { type Frame, golem } from "../motion/giants.ts";
import { Briar, Chessman } from "../motion/statues.ts";
import { Track } from "../motion/Track.ts";
import { buildMonster } from "./monsterModels.ts";

type View = {
  kind: MonsterKind;
  root: THREE.Group; // at the monster's middle
  model: Beast;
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
const ATTACK: Record<MonsterKind, string> = { slime: "jump", wolf: "bite", skeleton: "slash", zombie: "grab", imp: "throw", witch: "throw", golem: "slam", dragon: "breath", pawn: "bash", knight: "bash", bishop: "throw", rook: "bash", queen: "bash", king: "bash", briar: "throw" };
// Knocked out and lying down: how high its middle is.
const THICK: Record<MonsterKind, number> = { slime: 0.1, wolf: 0.24, skeleton: 0.15, zombie: 0.15, imp: 0.25, witch: 0.25, golem: 0.6, dragon: 0.5, pawn: 0.5, knight: 0.5, bishop: 0.5, rook: 0.5, queen: 0.5, king: 0.5, briar: 0.4 };

const HEAVY: Record<ChessKind, number> = { pawn: 0, knight: 0.3, bishop: 0.3, rook: 0.8, queen: 0.6, king: 1 };

export function moverFor(kind: MonsterKind, joints: Joints, thud: Frame["thud"]): Creature {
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
    case "briar":
      return new Briar(joints);
    case "pawn":
    case "knight":
    case "bishop":
    case "rook":
    case "queen":
    case "king":
      return new Chessman(joints, HEAVY[kind], rideHeight(MONSTERS[kind]));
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

// What they leave with. (Those not here are stone, and crumble.)
const LAST_CRY: Partial<Record<MonsterKind, FxId | readonly FxId[]>> = {
  slime: ["slime0", "slime1"],
  wolf: "beastDie",
  imp: "impDie",
  witch: "impDie",
  skeleton: "bones",
  zombie: "zombie1",
  dragon: "drake",
  briar: "thorns",
};

export class MonsterViews {
  private scene: THREE.Scene;
  private views = new Map<number, View>();
  private dying: Dying[] = [];
  private last = performance.now();
  private howledAt = -Infinity; // (a pack howls once)
  private ground: Ground | null = null;
  // One of each kind, hidden, until the room has compiled its shaders: so the
  // first of them to turn up doesn't make the game stutter.
  private spare = new THREE.Group();

  // isFriend: is this player (a Druid) you or on your team?
  private isFriend: (owner: number) => boolean;

  constructor(scene: THREE.Scene, isFriend: (owner: number) => boolean = () => false) {
    this.scene = scene;
    this.isFriend = isFriend;
    this.spare.name = "warm up";
    this.spare.visible = false;
    for (const kind of Object.keys(MONSTERS) as MonsterKind[]) this.spare.add(buildMonster(kind).body);
    scene.add(this.spare);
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
    // A Druid's beast is blue if it's on your side (yours or a teammate's),
    // red if it's someone else's.
    const side = m.owner === undefined ? undefined : new THREE.Color(this.isFriend(m.owner) ? FRIEND_TINT : FOE_TINT);
    const model = buildMonster(m.kind, side);
    const root = new THREE.Group();
    root.add(model.body);
    const bar = healthBar();
    bar.position.y = MONSTERS[m.kind].height + 0.7;
    root.add(bar);
    root.position.set(...m.p);
    root.rotation.y = m.ry;
    root.scale.setScalar(0.01);
    this.scene.add(root);
    const mover = moverFor(m.kind, model.joints, (x, z, hard) => stomp(root, MONSTERS[m.kind].height, x, z, hard));
    const v: View = { kind: m.kind, root, model, mover, track: new Track(), speed: new THREE.Vector3(), bar, hp: -1, attacking: false, hurtAt: -Infinity, bornAt: now };
    this.views.set(m.id, v);
    blink(m.p);
    if (m.kind === "wolf" && now - this.howledAt > 9000) {
      this.howledAt = now;
      sound.play("howl", { at: m.p, reach: 70 });
    }
    return v;
  }

  private growl(v: View): void {
    const at: [number, number, number] = [v.root.position.x, v.root.position.y, v.root.position.z];
    if (v.kind === "bishop") sound.fx("charge", { at, volume: 0.5, rate: 1.1 });
    else if (v.kind === "briar") sound.fx("hiss", { at, volume: 0.5, rate: 1.5 });
    else if (v.kind in HEAVY) sound.play(["mining0", "mining1"], { at, rate: 1.1 - 0.35 * HEAVY[v.kind as ChessKind], volume: 0.8 });
    else if (v.kind === "golem") sound.play("stoneRoar", { at, volume: 0.8 });
    else if (v.kind === "wolf") sound.play(["wolf0", "wolf1"], { at });
    else if (v.kind === "imp" || v.kind === "witch") {
      if (v.kind === "imp") sound.play("impCry", { at, volume: 0.7 });
      sound.fx("charge", { at, volume: 0.5, rate: v.kind === "witch" ? 1.3 : 1.8 }); // winding up a throw
    }
    else if (v.kind === "dragon") sound.play("drake", { at });
    else if (v.kind === "skeleton") sound.play("bones", { at });
    else if (v.kind === "zombie") sound.play(["zombie0", "zombie1"], { at });
    else if (v.kind === "slime") sound.play(["slime0", "slime1"], { at });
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
    knockedOut(v.kind, [x, y, z], MONSTERS[v.kind].height);
    if ((CHESSMEN as MonsterKind[]).includes(v.kind)) shatter([x, y, z], MONSTERS[v.kind].height);
    sound.play("punchHeavy1", { at: [x, y, z], volume: 0.7 });
    sound.play(LAST_CRY[v.kind] ?? RUBBLE, { at: [x, y, z], rate: v.kind === "dragon" ? 0.8 : 1 });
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
    discard(v.root);
  }

  // serverNow: the server's clock. ground: the floor's height under a point.
  update(serverNow: number, ground: Ground): void {
    const now = performance.now();
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    this.ground = ground;
    if (this.spare.parent) this.dropSpare();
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

  private dropSpare(): void {
    this.scene.remove(this.spare);
    discard(this.spare);
  }

  // Sparks and embers.
  private trail(v: View, dt: number): void {
    const { x, y, z } = v.root.position;
    if (v.kind === "witch" && Math.random() < 9 * dt) particles.emit({ at: [x, y - 0.4, z], kind: "star", count: 1, color: "#e2ccff", color2: "#a03fe0", spread: 0.5, speed: 0.3, gravity: 0.6, wander: 0.2, size: 0.13, life: 0.9 });
    else if (v.kind === "imp" && Math.random() < 9 * dt) flames([x, y + 0.1, z], "#ffcc62", "#ff4a10", { count: 1, spread: 0.3, speed: 0.2, up: 0.6, size: 0.17, life: 0.4 });
    else if (v.kind === "dragon" && v.attacking && Math.random() < 34 * dt) {
      const { x, y, z } = v.model.joints.fire.getWorldPosition(new THREE.Vector3());
      flames([x, y, z], "#ffcc62", "#ff4a10", { count: 2, spread: 0.15, speed: 0.7, size: 0.32, life: 0.35 });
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
