// Draws the areas level 11+ abilities leave on the ground: a rolling
// tornado, the pit to hell, a Null Zone bubble, a black hole, smoke. The
// server decides what they do; this only shows them (and says whether a
// point is in a Null Zone, so the client doesn't bother casting there).

import * as THREE from "three";
import { type FieldInfo, fieldCenter, inField, TORNADO } from "../../../shared/src/abilities.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { debris, dustRing, explosion, flames, flash, mark, shockwave, smoke, SPARKS, sparks } from "../graphics/effects.ts";
import { type Glow, lights } from "../graphics/lightPool.ts";
import { magic, type MagicMesh, place, warmUp } from "../graphics/magic.ts";
import { Particles, particles } from "../graphics/Particles.ts";
import { ultra } from "../quality.ts";
import type { ServerClock } from "../ServerClock.ts";
import { Vines } from "./vines.ts";

type View = {
  info: FieldInfo;
  root: THREE.Group;
  magic: MagicMesh[];
  born: number; // performance.now()
  glow: Glow | null;
  next: number; // when it sheds something again
  rock?: THREE.Mesh;
  vines?: Vines;
  cloud?: Particles;
};

// The last of a spell: a pillar of light fading away.
type Fading = { mesh: MagicMesh; start: number; ms: number };

let rock: THREE.BufferGeometry | null = null;
// A burning boulder: lumpy and dark, with fire in its cracks and white-hot in front.
function meteorite(): THREE.BufferGeometry {
  if (rock) return rock;
  rock = new THREE.IcosahedronGeometry(1, 5);
  const p = rock.getAttribute("position");
  const colors = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  const lump = (x: number, y: number, z: number, f: number) => Math.sin(x * f + 1.3) * Math.sin(y * f * 1.1 + 2.1) * Math.sin(z * f * 0.9 + 0.4);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = lump(v.x, v.y, v.z, 3.1) * 0.6 + lump(v.y, v.z, v.x, 6.7) * 0.35 + lump(v.z, v.x, v.y, 13) * 0.18;
    const crack = Math.max(0, 1 - Math.abs(n) * 9); // where the lumps meet
    const front = Math.max(0, -v.y * 0.8 + 0.1);
    v.multiplyScalar(1 + n * 0.28 - crack * 0.05);
    p.setXYZ(i, v.x, v.y, v.z);
    c.set("#1c1512").lerp(new THREE.Color("#ff6a14"), Math.min(1, crack * 0.9 + front * 0.75)).lerp(new THREE.Color("#ffe6a0"), Math.max(0, front - 0.35) + crack * front);
    c.toArray(colors, i * 3);
  }
  rock.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  rock.userData.shared = true;
  return rock;
}

const FALL_MS = 700; // the meteor is in sight for this long
const FROM = new THREE.Vector3(10, 40, -5);

export class Fields {
  private scene: THREE.Scene;
  private clock: ServerClock;
  private views = new Map<number, View>();
  private fading: Fading[] = [];
  private spare = warmUp(["circle", "pit", "hole", "funnel", "dome", "pillar", "curtain"]);

  constructor(scene: THREE.Scene, clock: ServerClock) {
    this.scene = scene;
    this.clock = clock;
    scene.add(this.spare);
  }

  add(info: FieldInfo): void {
    this.remove(info.id, false);
    const root = new THREE.Group();
    root.position.set(...info.p);
    const v: View = { info, root, magic: [], born: performance.now(), glow: null, next: 0 };
    const add = (m: MagicMesh, y = 0.05): MagicMesh => {
      m.position.y = y;
      root.add(m);
      v.magic.push(m);
      return m;
    };
    const shine = (color: string, y: number, intensity: number, distance: number, flicker = 0.6) => {
      v.glow = lights.add({ pos: new THREE.Vector3(info.p[0], info.p[1] + y, info.p[2]), color, intensity, distance, flicker });
    };
    const r = info.r;
    const at: Vec3 = [info.p[0], info.p[1] + 0.1, info.p[2]];
    switch (info.kind) {
      case "tornado":
        add(magic("funnel", { color: "#b5ab98", size: r, height: 8.5 }), 0);
        add(magic("funnel", { color: "#d8d2c4", size: r, height: 8 }), 0).scale.setScalar(0.62);
        dustRing(info.p, r, 1.2);
        sound.fx("rumble", { at: info.p });
        break;
      case "hellpit":
        add(magic("pit", { color: "#ff5a1a", size: r * 1.2 }), 0.06);
        // A dim red glow rising from it, so it reads on slopes and steps too.
        add(magic("curtain", { color: "#ff4a14", size: r * 0.92, height: 3, strength: 0.55 }), 0);
        shine("#ff5a1a", 1.2, 16, r * 3.2, 1.2);
        flames(at, SPARKS.fireball[0], "#ff4a10", { count: 34, ring: r * 0.85, up: 2.2, size: 0.85, life: 0.7 });
        smoke(at, "#3b2f2a", "#171110", { count: 14, hot: 1, ring: r * 0.6, up: 1.6, size: 0.9, life: 1.6 });
        debris(at, "#5a4a40", "#2e2622", { count: 14, ring: r * 0.7, out: 2, up: 4.5 });
        sound.fx("explosion", { at: info.p, volume: 0.7 });
        sound.fx("rumble", { at: info.p });
        break;
      case "nullzone":
        // A whole bubble (the lower half shows from below a ledge, or through a slope).
        add(magic("dome", { color: "#9fd6ff", size: r }), 0);
        shine("#bfe4ff", 1.5, 6, r * 1.6, 0);
        sound.fx("fortify", { at: info.p });
        break;
      case "smite":
        // The marked circle; the pillar of light comes when it ends (remove).
        add(magic("circle", { color: "#ffcf5a", size: r }));
        shine("#ffe08a", 0.8, 5, r * 2.4, 0.3);
        sound.fx("charge", { at: info.p, rate: 1.4, volume: 0.6 });
        break;
      case "meteor":
        // The marked circle; the meteor falls into it as it ends (remove).
        add(magic("circle", { color: "#ff6a24", size: r }));
        v.rock = new THREE.Mesh(meteorite(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
        if (ultra()) (v.rock.material as THREE.MeshBasicMaterial).color.setScalar(1.8);
        v.rock.scale.setScalar(1.25);
        v.rock.visible = false;
        root.add(v.rock);
        shine("#ff8a3a", 0.8, 5, r * 2.2, 0.5);
        sound.fx("charge", { at: info.p, rate: 0.7 });
        break;
      case "blackhole":
        add(magic("hole", { color: "#a04dff", size: Math.min(3.4, r * 0.55) }), 1.6);
        add(magic("circle", { color: "#7a3aff", size: r, strength: 0.45 }));
        shine("#a45bff", 1.6, 14, r * 1.8, 0.8);
        sound.fx("rumble", { at: info.p, rate: 0.5 });
        sound.fx("stealth", { at: info.p, rate: 0.4 });
        break;
      case "sanctuary":
        add(magic("circle", { color: "#ffd98a", size: r }));
        add(magic("curtain", { color: "#ffdf9a", size: r * 0.97, height: 2.6 }), 0);
        shine("#ffe9b0", 1.4, 9, r * 2.2, 0.2);
        sound.fx("levelUp", { at: info.p, volume: 0.5 });
        break;
      case "entangle":
        v.vines = new Vines(r, Math.round(6 + r * 5));
        root.add(v.vines.group);
        mark(at, [0, 1, 0], "scorch", "#1c2410", r * 2.3, info.ms / 1000 / 0.62);
        mark(at, [0, 1, 0], "crack", "#6adf4a", r * 1.7, 1.4);
        dustRing(info.p, r, 0.9, "#8a7a5a", { count: 12 });
        debris(at, "#5a4630", "#3a2e20", { count: 12, spread: r * 1.4, up: 3 });
        emitLeaves(at, r, 16);
        sound.fx("rumble", { at: info.p, volume: 0.5 });
        break;
      case "smoke": {
        // A bank of smoke you really can't see through: puffs all over a
        // dark, solid heart.
        const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.72, 3), new THREE.MeshLambertMaterial({ color: "#6f6c78" }));
        heart.position.y = r * 0.42;
        heart.scale.y = 0.85;
        root.add(heart);
        const cloud = new Particles(this.scene, 96);
        const life = info.ms / 1000 / 0.6; // (they'd start to thin out after 0.6 of their life)
        const puff = { kind: "smoke" as const, color: "#aba7b3", color2: "#85818e", solid: 1, lit: 1, wander: 0.35, spin: 0.09, life, even: true, spread: 0.5 };
        for (let i = 0; i < 62; i++) {
          const y = 1 - (i / 62) * 1.25; // from the top down to just under the ground
          const a = i * 2.39996;
          const w = Math.sqrt(Math.max(0, 1 - y * y)) * r * 0.82;
          cloud.emit({ ...puff, count: 1, at: [info.p[0] + Math.cos(a) * w, info.p[1] + Math.max(0.3, r * 0.4 + y * r * 0.68), info.p[2] + Math.sin(a) * w], size: r * (0.62 + (i % 5) * 0.06), grow: 1.12 });
        }
        v.cloud = cloud;
        smoke(at, "#a8a4b0", "#7d7986", { count: 18, ring: r * 0.5, out: 4, size: 0.9, life: 1.1 });
        sound.fx("explosion", { at: info.p, volume: 0.4 });
        break;
      }
    }
    this.scene.add(root);
    for (const m of v.magic) place(m);
    this.views.set(info.id, v);
  }

  // over: it ran its course (its last act plays); otherwise it's just gone.
  remove(id: number, over = true): void {
    const v = this.views.get(id);
    if (!v) return;
    this.views.delete(id);
    this.scene.remove(v.root);
    lights.remove(v.glow);
    for (const m of v.magic) m.material.dispose();
    v.vines?.dispose();
    v.cloud?.dispose();
    (v.rock?.material as THREE.Material | undefined)?.dispose();
    if (!over) return;
    const { info } = v;
    const [x, y, z] = info.p;
    const at: Vec3 = [x, y + 0.4, z];
    if (info.kind === "smite") {
      const pillar = magic("pillar", { color: "#ffd98a", size: info.r * 0.95, height: 32 });
      pillar.position.set(x, y, z);
      this.scene.add(pillar);
      place(pillar);
      this.fading.push({ mesh: pillar, start: performance.now(), ms: 650 });
      flash(at, "#fff3cc", info.r * 2.4, 90, 650);
      shockwave(info.p, info.r * 1.35, "#ffe9a8", "#ffbf3a", 0.4, false);
      dustRing(info.p, info.r * 1.5, 1.5, "#e6d6b0", { delay: 0.16, alpha: 0.35, size: 1 });
      sparks(at, "#ffffff", "#ffc83a", { count: 46, ring: info.r * 0.4, out: 3, speed: 5, up: 6, life: 0.9 });
      particles.emit({ at, kind: "star", count: 26, color: "#fff6d8", color2: "#ffc83a", spread: info.r * 1.4, up: 2.4, speed: 0.8, gravity: -0.5, size: 0.24, life: 1.3 });
      mark(at, [0, 1, 0], "scorch", "#17110a", info.r * 1.7, 9);
      mark(at, [0, 1, 0], "crack", "#ffc83a", info.r * 1.5, 1.8);
      sound.fx("thunder", { at: info.p, volume: 0.7 });
      sound.fx("explosion", { at: info.p, volume: 0.5 });
    } else if (info.kind === "meteor") {
      explosion(at, info.r * 0.9, [0, 1, 0]);
      shockwave(info.p, info.r * 1.5, "#ffb35a", "#ff5a14", 0.5);
      debris(at, "#4a3a32", "#241c18", { count: 26, speed: 6, up: 6, size: 0.2 });
      mark(at, [0, 1, 0], "crack", "#ff6a1a", info.r * 2, 3);
      sound.fx("explosion", { at: info.p });
      sound.fx("rumble", { at: info.p });
    } else if (info.kind === "blackhole") {
      const middle: Vec3 = [x, y + 1.6, z];
      flash(middle, "#d9b0ff", 2.6, 60, 420);
      particles.emit({ at: middle, kind: "shock", count: 1, even: true, color: "#a45bff", size: 0.8, grow: 9, life: 0.4 });
      sparks(middle, "#f0dcff", "#8a3aff", { count: 44, speed: 11, gravity: 1, life: 0.7 });
      particles.emit({ at: middle, kind: "wisp", count: 18, color: "#d9b0ff", color2: "#6a1fd0", speed: 5, drag: 3, size: 0.9, grow: 1.4, spin: 3, life: 0.8 });
      smoke(middle, "#2a1244", "#0a0410", { count: 12, lit: 0.3, speed: 2.6, size: 0.8, life: 1.2 });
    } else if (info.kind === "smoke") {
      smoke(at, "#aba7b3", "#85818e", { count: 26, spread: info.r * 1.5, up: 0.9, speed: 1.2, size: info.r * 0.5, grow: 1.6, alpha: 0.8, life: 1.6 });
    } else if (info.kind === "tornado") {
      const c = fieldCenter(info, this.clock.now());
      dustRing(c, info.r * 1.6, 1.4);
      smoke([c[0], c[1] + 2, c[2]], "#b5ab98", "#968c7a", { count: 16, spread: info.r * 1.6, swirl: 1.5, up: 0.8, alpha: 0.4, size: 1.1, life: 1.4 });
    } else if (info.kind === "hellpit") smoke(at, "#3b2f2a", "#171110", { count: 14, hot: 0.25, ring: info.r * 0.6, up: 1.4, size: 1, life: 1.8 });
    else if (info.kind === "nullzone") particles.emit({ at: [x, y + 1, z], kind: "star", count: 26, color: "#ffffff", color2: "#8fd0ff", ring: info.r * 0.8, spread: 2, speed: 0.6, size: 0.2, life: 0.9 });
    else if (info.kind === "entangle") emitLeaves(at, info.r, 20);
  }

  clear(): void {
    for (const id of [...this.views.keys()]) this.remove(id, false);
    for (const f of this.fading) this.drop(f);
    this.fading = [];
  }

  private drop(f: Fading): void {
    f.mesh.removeFromParent();
    f.mesh.material.dispose();
  }

  inNullZone(p: THREE.Vector3): boolean {
    const now = this.clock.now();
    for (const v of this.views.values()) if (v.info.kind === "nullzone" && inField(v.info, [p.x, p.y, p.z], now)) return true;
    return false;
  }

  // whereIs: a player's position (a Null Aura follows its Knight around).
  update(_dt: number, whereIs: (id: number) => Vec3 | null = () => null): void {
    const now = this.clock.now();
    const t = performance.now();
    this.fading = this.fading.filter((f) => {
      const k = (t - f.start) / f.ms;
      if (k >= 1) this.drop(f);
      else {
        f.mesh.material.uniforms.done.value = Math.max(0, (k - 0.2) / 0.8);
        f.mesh.scale.x = f.mesh.scale.z = f.mesh.material.uniforms.size.value.x * (0.35 + 0.75 * Math.min(1, k * 6)) * (1 - 0.35 * k);
      }
      return k < 1;
    });
    for (const v of this.views.values()) {
      const { info, root } = v;
      const age = (t - v.born) / 1000;
      for (const m of v.magic) m.material.uniforms.age.value = age;
      let moved = false;
      if (info.follow !== undefined) {
        const p = whereIs(info.follow);
        if (p) {
          info.p = [p[0], p[1] - 0.95, p[2]];
          root.position.set(...info.p);
          moved = true;
        }
      }
      if (info.kind === "tornado") {
        root.position.set(...fieldCenter(info, now));
        moved = true;
      }
      if (moved) {
        for (const m of v.magic) place(m);
        v.glow?.pos.set(root.position.x, root.position.y + 1.5, root.position.z);
      }
      const left = Math.max(0, info.time + info.ms - now);
      if (info.kind === "smite" || info.kind === "meteor") v.magic[0].material.uniforms.done.value = 1 - left / info.ms;
      v.vines?.update(age);
      v.cloud?.update(_dt);
      if (v.rock) {
        // The rock falls in over the last 0.7 s.
        const k = Math.min(1, left / FALL_MS);
        v.rock.visible = left < FALL_MS;
        v.rock.position.copy(FROM).multiplyScalar(k);
        v.rock.position.y += 0.6;
        v.rock.rotation.y += _dt * 3;
      }
      // Whatever it sheds, a fixed number of times a second.
      if (t < v.next) continue;
      v.next = Math.max(t, v.next + 50);
      this.shed(v, left);
    }
  }

  private shed(v: View, left: number): void {
    const { info } = v;
    const [x, y, z] = v.root.position.toArray();
    const at: Vec3 = [x, y + 0.15, z];
    const r = info.r;
    if (info.kind === "tornado") {
      const along = info.d ? new THREE.Vector3(info.d[0], 0, info.d[2]).multiplyScalar(TORNADO.speed) : undefined;
      smoke(at, "#b5ab98", "#968c7a", { count: 2, ring: r * 0.5, spread: 0.6, up: 1.6, speed: 0.4, swirl: 4.5, drag: 0.3, dir: along, alpha: 0.42, size: 0.7, life: 0.9 });
      if (Math.random() < 0.6) debris(at, "#7a6a54", "#4a4034", { count: 1, ring: r * 0.55, out: 0.8, up: 5, speed: 0.5, swirl: 6, gravity: 1.5, dir: along, size: 0.13, life: 1.3 });
      if (Math.random() < 0.4) particles.emit({ at, kind: "leaf", count: 1, color: "#7a8f4a", color2: "#a8763a", solid: 1, lit: 1, ring: r * 0.6, out: 0.6, up: 4, swirl: 5.5, dir: along, size: 0.15, grow: 1, spin: 5, life: 1.5 });
    } else if (info.kind === "hellpit") {
      flames(at, SPARKS.fireball[0], "#ff4a10", { count: 2, ring: r * 0.86, spread: 0.3, speed: 0.2, up: 1.5, size: 0.6, life: 0.6 });
      particles.emit({ at, count: 2, color: "#ffb45a", color2: "#ff4a10", spread: r * 1.3, up: 2.6, speed: 0.3, gravity: -0.8, wander: 0.4, size: 0.07, life: 1.6, grow: 0.3 });
      if (Math.random() < 0.3) smoke(at, "#3b2f2a", "#171110", { count: 1, hot: 0.8, spread: r, up: 1.7, alpha: 0.5, size: 0.8, life: 1.7 });
    } else if (info.kind === "meteor" && v.rock?.visible) {
      const p: Vec3 = [x + v.rock.position.x, y + v.rock.position.y, z + v.rock.position.z];
      const back = FROM.clone().normalize().multiplyScalar(9);
      flames(p, SPARKS.fireball[0], SPARKS.fireball[1], { count: 9, spread: 1.6, speed: 1.5, dir: back, drag: 1, gravity: 0, size: 1.5, life: 0.4 });
      smoke(p, "#4a4340", "#26211f", { count: 4, hot: 1.2, spread: 1.4, speed: 0.8, dir: back.clone().multiplyScalar(0.4), size: 1.4, life: 1.3 });
      sparks(p, "#fff0b8", "#ff7a1a", { count: 6, spread: 1.2, speed: 3, dir: back, life: 0.7 });
      v.glow?.pos.set(...p);
      if (v.glow) Object.assign(v.glow, { intensity: 60, distance: 26 });
    } else if (info.kind === "meteor" || info.kind === "smite") {
      if (Math.random() < 0.7) particles.emit({ at, count: 1, color: info.kind === "smite" ? "#fff0b8" : "#ffb45a", color2: info.kind === "smite" ? "#ffc83a" : "#ff5a14", spread: r * 1.5, up: 1 + (1 - left / info.ms) * 3, gravity: -0.6, size: 0.08, life: 0.9 });
    } else if (info.kind === "blackhole") {
      // Dust and light spiraling in.
      const middle: Vec3 = [x, y + 1.4, z];
      const life = 1.1;
      particles.emit({ at: middle, count: 4, color: "#e6ccff", color2: "#7a2fe0", ring: r * 0.8, out: (-r * 0.8) / life, spread: 1.6, swirl: 2.4, size: 0.1, grow: 0.5, life });
      particles.emit({ at: middle, kind: "wisp", count: 1, color: "#b98aff", color2: "#4a1aa0", ring: r * 0.7, out: (-r * 0.7) / life, spread: 1, swirl: 2.4, size: 0.8, grow: 0.3, life, alpha: 0.8 });
      if (Math.random() < 0.4) debris(at, "#5a5048", "#38322c", { count: 1, ring: r * 0.7, out: -r * 0.75, speed: 0.2, up: 1.3, gravity: 0, swirl: 2.6, size: 0.12, grow: 0.3, life });
    } else if (info.kind === "sanctuary") {
      particles.emit({ at, kind: "star", count: 1, color: "#fff6d8", color2: "#ffcf6a", spread: r * 1.6, up: 0.9, speed: 0.1, gravity: -0.3, wander: 0.2, size: 0.13, life: 1.7 });
    } else if (info.kind === "nullzone") {
      if (Math.random() < 0.35) particles.emit({ at: [x, y + 0.6, z], count: 1, color: "#dff2ff", color2: "#8fc8ff", ring: r * 0.95, spread: 1.4, up: 0.3, size: 0.07, life: 1 });
    } else if (info.kind === "entangle" && Math.random() < 0.15) emitLeaves(at, r, 1);
  }

  dispose(): void {
    this.clear();
    this.spare.removeFromParent();
    this.spare.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose());
  }
}

const emitLeaves = (at: Vec3, r: number, count: number): void =>
  particles.emit({ at: [at[0], at[1] + 0.5, at[2]], kind: "leaf", count, color: "#8fc86a", color2: "#3f7a2c", solid: 1, lit: 1, spread: r * 1.5, speed: 0.8, up: 1.8, gravity: 2, drag: 1.5, wander: 0.4, size: 0.13, grow: 0.9, spin: 4, life: 1.5 });
