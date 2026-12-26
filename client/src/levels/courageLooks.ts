// What Gryffindor's test of courage looks like: the fire at the bottom of the
// pit, the walls of flame, the steps that rise out of nothing, and the great
// lion's head breathing fire over the plaza when someone has made the leap.

import * as THREE from "three";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { Flames } from "../graphics/Flames.ts";
import { GlowBatch } from "../graphics/glowBatch.ts";
import { lights } from "../graphics/lightPool.ts";
import { hasModel, model } from "../graphics/models.ts";
import { particles } from "../graphics/Particles.ts";
import { StaticBatch } from "../graphics/staticBatch.ts";
import { levelMaterial } from "../graphics/surface.ts";
import { fancy } from "../quality.ts";
import type { Courage } from "./Courage.ts";
import { poolMaterial } from "./Features.ts";
import { PALETTE } from "./palette.ts";

const FIRE = "#ff8c2a";
const ROAR = 2.4; // seconds
const COLUMN = 14; // m: how high the fire comes up with you

export class CourageLooks {
  private c: Courage;
  private pit = new THREE.Group(); // what you only see from inside the tower
  private bed: Flames;
  private column = new Flames(0.15);
  private gates: Flames[];
  private bars = new Flames(0.15);
  private stones: THREE.Object3D[] = [];
  private surge = 0; // how much of the column there is
  private barred: number;
  private roaring = Infinity; // seconds since the lion began to roar
  private spark = 0;
  private seed = 5;

  constructor(parent: THREE.Object3D, levelId: string, c: Courage) {
    this.c = c;
    this.barred = c.brave ? 0 : 1;
    const { fire, up, gates, barred } = c.def;
    parent.add(this.pit);
    // The fire itself: glowing coals, and flames taller than you are.
    const [w, d] = fire.size;
    const coals = new THREE.Mesh(new THREE.PlaneGeometry(w, d), poolMaterial("lava"));
    coals.rotation.x = -Math.PI / 2;
    coals.position.set(...fire.pos);
    this.pit.add(coals);
    this.bed = new Flames(0.15);
    const n = fancy() ? 34 : 18;
    for (let i = 0; i < n; i++) {
      // (Spread out evenly, like the seeds of a sunflower. Taller in the middle.)
      const out = Math.sqrt((i + 0.5) / n);
      const a = i * 2.39996;
      const big = 0.75 + 0.5 * this.random();
      this.bed.add([fire.pos[0] + (Math.sin(a) * out * w) / 2.15, fire.pos[1] - 0.1, fire.pos[2] + (Math.cos(a) * out * d) / 2.15], { width: 2.9 * big, height: (11.5 - 5.5 * out) * big, color: "#ff8420" });
    }
    this.bed.build(this.pit);
    for (let i = 0; i < 7; i++) {
      const [a, out] = [(i * Math.PI * 2) / 6, i === 6 ? 0 : 0.75];
      this.column.add([up[0] + Math.sin(a) * out, fire.pos[1], up[2] + Math.cos(a) * out], { width: 2.3, height: COLUMN * (i === 6 ? 1 : 0.7 + 0.25 * this.random()), color: "#ffa436" });
    }
    this.column.build(this.pit);
    // The walls of flame across the bridge.
    this.gates = gates.map(({ pos, yaw }) => {
      const f = new Flames(0.15);
      for (let i = 0; i < 8; i++) {
        const x = (i / 7 - 0.5) * 1.55;
        const deep = i % 2 ? 0.09 : -0.09;
        f.add([pos[0] + x * Math.cos(yaw) + deep * Math.sin(yaw), pos[1], pos[2] - x * Math.sin(yaw) + deep * Math.cos(yaw)], { width: 0.8, height: 2.6 + 0.7 * this.random(), color: FIRE });
      }
      f.build(this.pit);
      return f;
    });
    // Fire across the ways in for those who haven't leapt.
    for (const { pos, yaw, size } of barred) {
      const many = Math.round(size[0] / 0.24);
      for (let i = 0; i < many; i++) {
        const x = ((i + 0.5) / many - 0.5) * size[0];
        this.bars.add([pos[0] + x * Math.cos(yaw), pos[1], pos[2] - x * Math.sin(yaw)], { width: 0.85, height: size[1] * (0.85 + 0.3 * this.random()), color: FIRE });
      }
    }
    this.bars.build(parent);
    // The common room's hearth: flames all round the hole.
    const hearth = new Flames(0.8);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      hearth.add([up[0] + Math.sin(a) * 1.22, up[1] - 0.75, up[2] + Math.cos(a) * 1.22], { width: 0.95, height: 1.7 + 0.6 * this.random(), color: FIRE });
    }
    hearth.build(parent);
    this.hearth = hearth;
    this.stones = c.def.stones.map((_, i) => {
      const stone = this.stone(levelId, i);
      stone.visible = false;
      this.pit.add(stone);
      return stone;
    });
  }
  private hearth: Flames;

  private random(): number {
    return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  }

  // One step (they're all the same one, turned).
  private first: THREE.Object3D | null = null;
  private stone(levelId: string, i: number): THREE.Object3D {
    if (!this.first) {
      this.first = new THREE.Group();
      if (hasModel("braveStone")) {
        const still = new StaticBatch(levelId);
        const glow = new GlowBatch();
        still.model(model("braveStone"), new THREE.Matrix4(), PALETTE);
        glow.model(model("braveStone"), new THREE.Matrix4(), PALETTE);
        still.build(this.first, levelMaterial());
        glow.build(this.first);
        for (const m of this.first.children) m.castShadow = false;
      }
    }
    const s = i === 0 ? this.first : this.first.clone();
    s.rotation.y = i * 1.9;
    return s;
  }

  // Someone made the leap: the head over the plaza roars.
  roar(): void {
    this.roaring = 0;
  }

  // Each frame. you: the middle of you, or null if you're not to be drawn into it.
  update(time: number, dt: number, eye: THREE.Vector3, you: Vec3): void {
    const { c } = this;
    const { shaft, fire, up } = c.def;
    // Inside the tower (or in its gate)? From anywhere else you can't see in.
    const inside = eye.x > shaft.min[0] - 1 && eye.x < shaft.max[0] + 1 && eye.z > shaft.min[2] - 1 && eye.z < shaft.max[2] + 1 && eye.y > shaft.min[1];
    this.pit.visible = inside;
    this.hearth.update(time);
    this.barred += ((c.brave ? 0 : 1) - this.barred) * Math.min(1, dt * 1.5);
    this.bars.update(time, this.barred);
    this.breathe(dt);
    if (!inside) return;
    const r = c.riding;
    this.surge += ((r ? (r.how === "leap" ? 1 : 0.5) : 0) - this.surge) * Math.min(1, dt * (r ? 2.6 : 1.4));
    this.bed.update(time, 1 + 0.45 * this.surge);
    this.column.update(time, this.surge);
    this.gates.forEach((f, i) => f.update(time, 1 - 0.93 * c.gates[i]));
    this.stones.forEach((s, i) => {
      const k = c.steps[i];
      if (k > 0.02 && !s.visible) this.appear(c.def.stones[i]);
      s.visible = k > 0.02;
      const [x, y, z] = c.def.stones[i];
      s.position.set(x, y - (1 - k) * 0.8, z);
      s.scale.setScalar(0.25 + 0.75 * k);
    });
    // Embers rise, all the way up through the hearth.
    this.spark += dt * (r ? 60 : 14);
    for (; this.spark >= 1; this.spark--) {
      const [w, d] = fire.size;
      const at: Vec3 = [fire.pos[0] + (Math.random() - 0.5) * w, fire.pos[1] + 1 + Math.random() * 4, fire.pos[2] + (Math.random() - 0.5) * d];
      particles.emit({ at, kind: "spark", color: "#ffd27a", color2: "#ff7a1e", size: 0.09, up: 2.6 + Math.random() * 1.6, wander: 0.7, life: 4 });
      if (!r) continue;
      particles.emit({ at: you, ring: 0.7, spread: 0.3, kind: Math.random() < 0.4 ? "star" : "spark", color: "#fff0b0", color2: "#ffb52e", size: 0.17, up: -1.5, swirl: 5, wander: 0.2, life: 0.9 });
    }
    if (r && r.how === "leap" && r.t < 0.05 + dt) lights.flash(new THREE.Vector3(up[0], up[1] + 1, up[2]), "#ffb04a", 40, 16, 1500);
  }

  // A step shows itself: a puff of gold.
  private appear(at: Vec3): void {
    particles.emit({ at: [at[0], at[1] + 0.05, at[2]], count: 10, kind: "spark", color: "#ffe2a0", color2: "#ff9a2e", ring: 0.55, out: 0.8, up: 0.7, gravity: 2, size: 0.09, life: 0.7 });
  }

  // Fire out of the great lion's mouth, over the balcony.
  private breathe(dt: number): void {
    if (this.roaring > ROAR) return;
    const was = this.roaring;
    this.roaring += dt;
    const mouth = this.c.def.barred[0].pos;
    const at: Vec3 = [mouth[0], mouth[1] + 1.9, mouth[2] + 3.6];
    if (was === 0) lights.flash(new THREE.Vector3(...at), "#ff8a2a", 90, 40, ROAR * 1000);
    const k = Math.sin((Math.min(1, this.roaring / ROAR)) * Math.PI);
    const count = Math.floor(this.roaring * 40) - Math.floor(was * 40);
    if (count <= 0) return;
    const dir = new THREE.Vector3(0, -0.5, 1).multiplyScalar(10 + 15 * k);
    particles.emit({ at, count, kind: "fire", color: "#ffd25a", color2: "#ff5a12", solid: 0.8, burns: 0.8, spread: 0.7, speed: 1.6, dir, drag: 0.9, gravity: -1.5, size: 1.7, grow: 3.4, spin: 0.8, life: 1.5 });
    particles.emit({ at, count, kind: "spark", color: "#ffe9a8", color2: "#ff8a2e", spread: 0.9, speed: 3.5, dir, drag: 0.7, gravity: 3, size: 0.16, life: 1.9 });
  }
}
