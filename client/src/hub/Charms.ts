// Charms, as you see them (shared/src/charms.ts has the list, the server's
// Charms.ts the rules). The server says who was charmed; this makes them
// small, puts them in ice, hangs a ward round them, and tidies up when it's
// over. Everything lasting is ended by our own clock.

import * as THREE from "three";
import { CHARM_INFO, CHARM_SIZE, type CharmId, HUDDLE_REACH, INSTEAD, ROAR } from "../../../shared/src/charms.ts";
import type { CharmedMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { blessing, blink, flash, flames, freeze, impact, launch, rubble, shockwave, sparks, ward, whirl } from "../graphics/effects.ts";
import { type Glow, lights } from "../graphics/lightPool.ts";
import { magic, type MagicMesh, place } from "../graphics/magic.ts";
import { discard } from "../graphics/screen.ts";
import type { Joints } from "../motion/rig.ts";
import { flap, flicker, Flock, FlowerBed, mane, serpent, wings } from "./houseCharms.ts";

// Anyone who can be charmed: you, another player, someone from the castle.
export type Charmable = {
  name: string;
  body(): THREE.Object3D | null; // as drawn (null: not here anymore)
  at(): THREE.Vector3; // the middle of them
  tip?(): THREE.Vector3 | null; // of their wand, if they have it out
  resize(size: number, ms: number): void; // 1, 0: their own size
  hold(ms: number): void; // stand still like a statue (0: let go)
  float(ms: number): void;
  shove(away: THREE.Vector3): void; // (players are pushed by the server's "knock")
  disguise(model: THREE.Object3D | null): void;
  hide?(on: boolean): void; // nobody sees them (only players do these three)
  quicken?(on: boolean): void; // faster on their feet
  soar?(ms: number): void; // up, and gliding down
  feel(what: "shock" | "joy" | "hurt", ms: number): void;
};

type Under = {
  who: Charmable;
  until: Map<CharmId, number>;
  ice: THREE.Mesh | null;
  dome: MagicMesh | null;
  tent: MagicMesh | null; // (a Huddle)
  mane: THREE.Group | null;
  wings: THREE.Group | null;
  flock: Flock | null;
  bed: FlowerBed | null;
  embers: number; // when the next come off the mane
  spark: THREE.Mesh | null;
  glow: Glow | null;
};

const JOYFUL = new Set<CharmId>(["hearthward", "glimmer", "unravel", "lionheart", "skywing", "paperflock", "huddle", "blossom"]);

const middle = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];

// A spotted toadstool, with somebody inside it. Its foot is where feet were.
function toadstool(): THREE.Group {
  const group = new THREE.Group();
  const paint = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const turned = (points: [number, number][], color: string) => new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 28), paint(color));
  const stem = turned([[0, 0], [0.27, 0], [0.3, 0.1], [0.2, 0.35], [0.17, 0.75], [0.2, 0.9]], "#efe6d2");
  const frill = turned([[0.18, 0.7], [0.34, 0.6], [0.35, 0.62], [0.18, 0.75]], "#fbf5e6");
  const gills = turned([[0.18, 0.86], [0.66, 0.8]], "#e6d6bd");
  const cap = turned([[0.66, 0.8], [0.7, 0.86], [0.64, 1.05], [0.47, 1.25], [0.24, 1.37], [0, 1.41]], "#5d4a9c");
  for (const m of [frill, gills]) (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  group.add(stem, frill, gills, cap);
  const dot = new THREE.SphereGeometry(1, 12, 8);
  const white = paint("#ffd98a");
  for (const [turn, x, y, r] of [[0.2, 0.62, 1.07, 0.09], [1.5, 0.66, 0.97, 0.07], [2.6, 0.58, 1.13, 0.1], [3.9, 0.64, 1.03, 0.08], [5.1, 0.6, 1.1, 0.09], [0.9, 0.36, 1.31, 0.08], [3.1, 0.3, 1.34, 0.07], [4.6, 0.38, 1.3, 0.09]]) {
    const spot = new THREE.Mesh(dot, white);
    spot.position.set(Math.sin(turn) * x, y, Math.cos(turn) * x);
    spot.scale.set(r, r * 0.5, r);
    spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(turn) * x, (y - 0.7) * 1.1, Math.cos(turn) * x).normalize());
    group.add(spot);
  }
  group.traverse((o) => (o.castShadow = o.receiveShadow = true));
  group.position.y = -0.9;
  return group;
}

// A rough block of ice, its middle at the origin.
function iceBlock(): THREE.Mesh {
  const shape = new THREE.IcosahedronGeometry(1, 1);
  const p = shape.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    // (By where the corner is, so neighbors stay together.)
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.16 * Math.sin(x * 9.1 + y * 5.3 + z * 7.7);
    p.setXYZ(i, x * 0.74 * k, y * 1.34 * k + 0.16, z * 0.74 * k);
  }
  shape.computeVertexNormals();
  return new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: "#bfe9ff", emissive: "#2a7fae", emissiveIntensity: 0.25, roughness: 0.12, transparent: true, opacity: 0.55, depthWrite: false, flatShading: true }));
}

// What's round about.
export type Around = {
  people(at: THREE.Vector3, reach: number, high: number): Charmable[]; // the castle's own, near there
  floor(at: THREE.Vector3): number | null; // how high it is, under there (null: far down)
};

export class Charms {
  private scene: THREE.Object3D;
  private find: (on: number | string) => Charmable | null;
  private around: Around;
  private under = new Map<number | string, Under>();

  constructor(scene: THREE.Object3D, find: (on: number | string) => Charmable | null, around: Around) {
    this.scene = scene;
    this.find = find;
    this.around = around;
  }

  has(on: number | string, c: CharmId, now = performance.now()): boolean {
    return (this.under.get(on)?.until.get(c) ?? 0) > now;
  }

  // The server says somebody was charmed.
  hear(msg: CharmedMsg, now = performance.now()): void {
    const who = this.find(msg.on);
    if (!who) return;
    const { c } = msg;
    const at = middle(who.at());
    const fresh = msg.by !== 0;
    const from = fresh && msg.by !== msg.on ? this.find(msg.by) : null;
    if (from) this.streak(from.tip?.() ?? from.at(), who.at(), CHARM_INFO[c].color);
    if (msg.failed) {
      if (msg.failed === "ward") {
        ward(at);
        sound.fx("ward", { at });
      } else {
        sparks(at, "#dfe8f5", "#8fa3bf", { count: 8, speed: 2 });
        sound.fx("fizzle", { at });
      }
      return;
    }
    if (fresh) this.show(c, who, at);
    if (c === "unravel") return this.free(msg.on);
    if (c === "shoo") {
      if (from) who.shove(who.at().clone().sub(from.at()).setY(0).normalize());
      return;
    }

    if (c === "roar") {
      // (The castle's people only live here, so it's for us to move them.)
      if (fresh) {
        for (const p of this.around.people(who.at(), ROAR.reach, ROAR.high)) {
          p.shove(p.at().clone().sub(who.at()).setY(0).normalize());
          p.feel("shock", 1600);
        }
      }
      return;
    }

    let u = this.under.get(msg.on);
    if (!u) this.under.set(msg.on, (u = { who, until: new Map(), ice: null, dome: null, tent: null, mane: null, wings: null, flock: null, bed: null, embers: 0, spark: null, glow: null }));
    u.who = who;
    for (const group of INSTEAD) if (group.includes(c)) for (const other of group) u.until.delete(other);
    if (CHARM_SIZE[c]) {
      who.resize(CHARM_SIZE[c], msg.ms);
    } else if (c === "holdfast") {
      who.hold(msg.ms);
      if (!u.ice) this.scene.add((u.ice = iceBlock()));
    } else if (c === "updraft") {
      if (fresh) who.float(msg.ms);
    } else if (c === "toadstool") who.disguise(toadstool());
    else if (c === "serpentine") who.disguise(serpent());
    else if (c === "shadeskin") who.hide?.(true);
    else if (c === "lionheart") {
      who.quicken?.(true);
      u.mane ??= mane();
    } else if (c === "skywing") {
      if (fresh) who.soar?.(msg.ms);
      u.wings ??= wings();
    } else if (c === "paperflock") {
      if (!u.flock) this.scene.add((u.flock = new Flock()).group);
    } else if (c === "blossom") {
      if (!u.bed) this.scene.add((u.bed = new FlowerBed()).group);
    } else if (c === "huddle") {
      if (!u.tent) this.scene.add((u.tent = magic("dome", { color: "#ffd24a", size: HUDDLE_REACH, strength: 0.18 })));
      u.tent.material.uniforms.age.value = 0;
    }
    else if (c === "hearthward") {
      if (!u.dome) this.scene.add((u.dome = magic("dome", { color: "#ffc65a", size: 1.35, strength: 0.35 })));
      u.dome.material.uniforms.age.value = 0;
    } else if (c === "glimmer" && !u.spark) {
      u.spark = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), new THREE.MeshBasicMaterial({ color: "#fff6cf", toneMapped: false }));
      this.scene.add(u.spark);
      u.glow = lights.add({ pos: u.spark.position, color: "#ffe6a8", intensity: 16, distance: 13 });
    }
    u.until.set(c, now + msg.ms);
  }

  // Light running from the caster to whoever it's for.
  private streak(from: THREE.Vector3, to: THREE.Vector3, [core, edge]: [string, string]): void {
    const steps = Math.min(16, Math.max(3, Math.round(from.distanceTo(to) * 1.6)));
    for (let i = 1; i <= steps; i++) {
      const p = from.clone().lerp(to, i / steps);
      p.y += 0.35 * (1 - i / steps) + 0.25 * Math.sin((i / steps) * Math.PI);
      sparks(middle(p), core, edge, { count: 3, speed: 0.5, gravity: 0.6, life: 0.4, delay: i * 0.012 });
    }
  }

  // The moment it takes hold.
  private show(c: CharmId, who: Charmable, at: Vec3): void {
    const [core, edge] = CHARM_INFO[c].color;
    const feet: Vec3 = [at[0], at[1] - 0.85, at[2]];
    if (c === "holdfast") {
      freeze(at);
      sound.fx("frost", { at });
    } else if (c === "hearthward") {
      ward(at);
      sound.fx("ward", { at });
    } else if (c === "shoo") {
      impact("knife", at, null);
      sound.fx("swing", { at, rate: 0.7 });
    } else if (c === "updraft") {
      launch(feet, edge);
      sound.fx("charge", { at, volume: 0.6, rate: 1.4 });
    } else if (c === "toadstool") {
      rubble(at);
      sound.fx("blink", { at, rate: 0.7 });
    } else if (c === "roar") {
      flash(at, core, 1.4);
      shockwave(feet, ROAR.reach, core, edge, 0.5);
      flames(at, core, edge, { count: 40, ring: 0.6, out: 9, up: 0.8, drag: 1.6, size: 0.5, life: 0.7 });
      sound.fx("roar", { at, rate: 1.15 });
    } else if (c === "lionheart") {
      blessing(at, core, edge, { strong: 1.5 });
      flames(at, core, edge, { count: 24, spread: 0.7, up: 2.4, size: 0.4, life: 0.6 });
      sound.fx("flare", { at });
    } else if (c === "shadeskin") {
      blink(at, core, edge, "#0c2016");
      sound.fx("stealth", { at });
    } else if (c === "serpentine") {
      blink(at, core, edge, "#0c2016");
      sound.fx("hiss", { at, volume: 0.7 });
    } else if (c === "skywing") {
      launch(feet, edge);
      whirl(at, 1.6, edge, true);
      sound.fx("charge", { at, volume: 0.6, rate: 1.7 });
    } else if (c === "huddle") {
      blessing(at, core, edge, { strong: 1.5 });
      shockwave(feet, HUDDLE_REACH, core, edge, 0.5, false);
      sound.fx("ward", { at, rate: 0.8 });
    } else if (c === "glimmer") {
      flash(at, core, 0.6);
      sound.fx("checkpoint", { at, volume: 0.5 });
    } else {
      blessing(at, core, edge);
      sound.fx("blink", { at, rate: c === "dwindle" ? 1.7 : c === "loom" ? 0.6 : 1.2 });
    }
    who.feel(JOYFUL.has(c) ? "joy" : c === "shoo" ? "hurt" : "shock", 1100);
  }

  // One charm is over.
  private end(u: Under, c: CharmId): void {
    u.until.delete(c);
    if (CHARM_SIZE[c]) u.who.resize(1, 0);
    else if (c === "holdfast") {
      u.who.hold(0);
      if (u.ice) {
        sound.play("glass", { at: middle(u.ice.position), volume: 0.5 });
        sparks(middle(u.ice.position), "#f2fdff", "#9fdcff", { count: 18, speed: 3 });
      }
      this.drop(u.ice);
      u.ice = null;
    } else if (c === "updraft") u.who.float(0);
    else if (c === "toadstool" || c === "serpentine") u.who.disguise(null);
    else if (c === "shadeskin") {
      u.who.hide?.(false);
      const [core, edge] = CHARM_INFO[c].color;
      if (u.who.body()) blink(middle(u.who.at()), core, edge, "#0c2016");
    } else if (c === "lionheart") {
      u.who.quicken?.(false);
      this.drop(u.mane);
      u.mane = null;
    } else if (c === "skywing") {
      u.who.soar?.(0);
      this.drop(u.wings);
      u.wings = null;
    } else if (c === "paperflock") {
      this.drop(u.flock?.group ?? null);
      u.flock = null;
    } else if (c === "blossom") {
      this.drop(u.bed?.group ?? null);
      u.bed = null;
    } else if (c === "huddle") {
      this.drop(u.tent);
      u.tent = null;
    }
    else if (c === "hearthward") {
      this.drop(u.dome);
      u.dome = null;
    } else if (c === "glimmer") {
      this.drop(u.spark);
      lights.remove(u.glow);
      u.spark = u.glow = null;
    }
  }

  private drop(o: THREE.Object3D | null): void {
    if (!o) return;
    o.removeFromParent();
    discard(o);
  }

  // Unraveled, or gone from the castle.
  free(on: number | string): void {
    const u = this.under.get(on);
    if (!u) return;
    for (const c of [...u.until.keys()]) this.end(u, c);
    this.under.delete(on);
  }

  // Call once everybody has been moved.
  update(dt: number, now = performance.now()): void {
    for (const [on, u] of this.under) {
      for (const [c, until] of u.until) if (now >= until) this.end(u, c);
      const body = u.who.body();
      if (!u.until.size || !body) {
        this.free(on);
        continue;
      }
      const at = u.who.at();
      const size = body.scale.x;
      if (u.ice) {
        u.ice.position.copy(at);
        u.ice.scale.setScalar(size);
        u.ice.rotation.y = body.rotation.y;
      }
      if (u.dome) this.shield(u.dome, at, 1.35 * size, (u.until.get("hearthward") ?? 0) - now, dt);
      if (u.tent) this.shield(u.tent, at, HUDDLE_REACH, (u.until.get("huddle") ?? 0) - now, dt);
      // (On their own head and back, so they move with them. New clothes come
      // with new joints: then they move over.)
      const joints = body.userData.joints as Joints | undefined;
      if (u.mane && joints) {
        if (u.mane.parent !== joints.head) joints.head.add(u.mane);
        flicker(u.mane, now, this.part(u, "lionheart", now, 400));
        if (now > u.embers && body.visible) {
          u.embers = now + 90;
          const feet: Vec3 = [at.x, at.y - 0.75 * size, at.z];
          flames(feet, "#ffe08a", "#ff5a1a", { count: 2, spread: 0.35, up: 0.7, size: 0.22, life: 0.5 });
          sparks([at.x, at.y + 0.6 * size, at.z], "#fff0b0", "#ff8a2a", { count: 1, spread: 0.4, speed: 0.4, up: 0.8, gravity: -0.5, life: 0.8 });
        }
      }
      if (u.wings && joints) {
        if (u.wings.parent !== joints.chest) {
          u.wings.position.set(0, 0.4, 0.17);
          joints.chest.add(u.wings);
        }
        const since = CHARM_INFO.skywing.ms - ((u.until.get("skywing") ?? 0) - now);
        flap(u.wings, now, this.part(u, "skywing", now, 300), Math.max(0, 1 - since / 1300));
      }
      if (u.flock) {
        u.flock.group.position.copy(at);
        u.flock.fly(now, size, this.part(u, "paperflock", now, 700));
      }
      if (u.bed) {
        u.bed.walk(at, size, now, this.around.floor);
        u.bed.grow(now, Math.min(1, ((u.until.get("blossom") ?? 0) - now) / 900));
      }
      if (u.spark) {
        // It circles slowly over one shoulder.
        const turn = now * 0.0012;
        u.spark.position.set(at.x + Math.cos(turn) * 0.55 * size, at.y + (1.15 + 0.06 * Math.sin(now * 0.003)) * size, at.z + Math.sin(turn) * 0.55 * size);
      }
    }
  }

  // How much of it there is: it grows at first, and goes at the end, in so many ms.
  private part(u: Under, c: CharmId, now: number, ms: number): number {
    const left = (u.until.get(c) ?? 0) - now;
    return THREE.MathUtils.clamp(Math.min(left, CHARM_INFO[c].ms - left) / ms, 0.01, 1);
  }

  private shield(dome: MagicMesh, at: THREE.Vector3, radius: number, left: number, dt: number): void {
    const { age, fade, size } = dome.material.uniforms;
    age.value += dt;
    fade.value = Math.min(1, left / 900);
    dome.position.copy(at);
    dome.scale.setScalar(radius);
    size.value.setScalar(radius);
    place(dome);
  }

  dispose(): void {
    for (const on of [...this.under.keys()]) this.free(on);
  }
}
