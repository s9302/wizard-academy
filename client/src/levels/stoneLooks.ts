// What moves under the trapdoor (its rules: Stone.ts): the dog's three heads,
// the plant that lets go, a cloud of winged keys, chessmen that slide across
// their board, a wall of black fire and one of purple, and the mirror's glow.

import * as THREE from "three";
import { BREWS, keyAt, MEN } from "../../../shared/src/levels/ordeal.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { Flames } from "../graphics/Flames.ts";
import type { Stone } from "./Stone.ts";

const FAR = 60; // m: nobody sees any of it from further off
const FLASK = { on: "#6a3aff", back: "#c05aff", wine: "#6f8f3a", poison: "#3a7a5a" }; // (they glow alike enough: it's no help)

export class StoneLooks {
  private s: Stone;
  private root = new THREE.Group(); // all that's deep below
  private heads: { group: THREE.Object3D; turn: number; tip: number }[] = [];
  private dog = new THREE.Group();
  private vines: { group: THREE.Object3D; at: Vec3; away: [number, number] }[] = [];
  private keys: THREE.InstancedMesh;
  private wings: THREE.InstancedMesh;
  private men = new Map<string, THREE.Object3D>();
  private door: THREE.Object3D;
  private bars: THREE.Object3D;
  private ahead = new Flames(0.15, true);
  private behind = new Flames(0.15);
  private burn = { ahead: 1, behind: 0 };
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private k = new THREE.Vector3();

  // piece: a model as a mesh that can move (doorLooks.ts).
  constructor(parent: THREE.Object3D, s: Stone, piece: (name: string, color?: string) => THREE.Object3D) {
    this.s = s;
    const { fluffy, snare, keys, chess, flasks } = s.def;
    parent.add(this.root, this.dog);
    this.dog.position.set(...fluffy.pos);
    this.dog.rotation.y = fluffy.yaw;
    for (const at of fluffy.heads) {
      const group = piece("fluffyHead");
      group.position.set(...at);
      group.rotation.order = "YXZ";
      this.dog.add(group);
      this.heads.push({ group, turn: at[0] * 0.5, tip: 0 });
    }
    // Four quarters of the plant, each half turned from the last.
    const [x0, x1, z0, z1] = snare.area;
    const mid = [(x0 + x1) / 2, (z0 + z1) / 2];
    for (let i = 0; i < 4; i++) {
      const group = piece(i % 2 ? "snare2" : "snare1");
      group.rotation.y = (i * Math.PI) / 2;
      const at: Vec3 = [mid[0], snare.y - 0.12, mid[1]];
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      this.vines.push({ group, at, away: [Math.sin(a), Math.cos(a)] });
      this.root.add(group);
    }
    // The keys: a bow, a shank, two teeth, and a pair of wings that beat.
    const brass = new THREE.MeshLambertMaterial({ color: "#ffffff", emissive: "#5a4a26" });
    this.keys = new THREE.InstancedMesh(keyShape(), brass, keys.count);
    this.wings = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.1).translate(0.14, 0, 0), new THREE.MeshLambertMaterial({ color: "#ffffff", emissive: "#55606e", side: THREE.DoubleSide }), keys.count * 2);
    const tint = new THREE.Color();
    for (let i = 0; i < keys.count; i++) {
      this.keys.setColorAt(i, tint.set(i ? ["#c9a04a", "#d8b460", "#a8763a", "#b8bcc8"][i % 4] : "#e8ecf4"));
      for (const j of [0, 1]) this.wings.setColorAt(i * 2 + j, tint.set(i ? ["#cfe4ff", "#ffd9a8", "#d8ffd8", "#ffd0e4"][i % 4] : "#5f9fff"));
    }
    for (const mesh of [this.keys, this.wings]) {
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    this.door = piece("oldDoor");
    this.door.scale.set(keys.wide / 1.6, keys.high / 2.9, 1);
    this.door.rotation.y = Math.PI / 2;
    this.bars = piece("cellBars");
    this.bars.scale.set(chess.wide / 3.5, chess.high / 3, 1);
    this.root.add(this.door, this.bars);
    for (const man of MEN) {
      const group = piece(`chess${man.kind}`, man.white ? "#ece8f2" : "#2c2836");
      group.rotation.y = man.white ? Math.PI / 2 : -Math.PI / 2;
      this.men.set(man.id, group);
      this.root.add(group);
    }
    flasks.at.forEach((at, i) => {
      const group = piece(`flask${1 + ((i * 2) % 3)}`, FLASK[BREWS[i]]);
      group.scale.setScalar([1, 1.25, 0.85, 0.7, 1.15, 0.95, 1.1][i]);
      group.position.set(...at);
      this.root.add(group);
    });
    const wall = (f: Flames, pos: Vec3, wide: number, along: "x" | "z", colors: string[]) => {
      for (let i = 0; i < 12; i++) {
        const t = (i / 11 - 0.5) * wide;
        const deep = (i % 3) * 0.12 - 0.12;
        f.add(along === "x" ? [pos[0] + t, pos[1], pos[2] + deep] : [pos[0] + deep, pos[1], pos[2] + t], { width: 0.85, height: flasks.high * (0.85 + ((i * 7) % 5) * 0.07), color: colors[i % colors.length] });
      }
      f.build(this.root);
    };
    wall(this.ahead, flasks.ahead.pos, flasks.ahead.wide, "z", ["#4a4fd0", "#3a2fa8", "#6a5cff"]);
    wall(this.behind, flasks.behind.pos, flasks.behind.wide, "x", ["#a03aff", "#7a2ae0", "#d07aff"]);
  }

  // Each frame. at: the camera. you: whom the dog looks at.
  update(dt: number, at: THREE.Vector3, you: Vec3): void {
    const s = this.s;
    const { fluffy, keys } = s.def;
    this.dog.visible = Math.hypot(at.x - fluffy.pos[0], at.y - fluffy.pos[1], at.z - fluffy.pos[2]) < FAR;
    if (this.dog.visible) this.fluffy(dt, you);
    this.root.visible = at.y < -7 && at.x > 38 && at.z > -18;
    if (!this.root.visible) return;
    const t = s.time;
    for (const { group, at: p, away } of this.vines) {
      const go = 1 - s.grip;
      group.position.set(p[0] + away[0] * go * 3.4, p[1] - go * 0.5 + 0.03 * Math.sin(t * 1.3 + away[0]), p[2] + away[1] * go * 3.4);
    }
    // The keys.
    for (let i = 0; i < keys.count; i++) {
      const p = keyAt(i, t);
      const next = keyAt(i, t + 0.05);
      const yaw = Math.atan2(next[0] - p[0], next[2] - p[2]);
      const big = i ? 1 : s.hasKey ? 0 : 1.9;
      this.q.setFromEuler(this.e.set(0.35, yaw, i ? 0 : 0.35 * Math.sin(t * 3), "YXZ"));
      this.keys.setMatrixAt(i, this.m.compose(this.v.set(...p), this.q, this.k.setScalar(big)));
      const beat = Math.sin(t * (i ? 26 : 13) + i * 2.4) * 0.75;
      for (const j of [0, 1]) {
        // (One of the old key's wings is bent, and beats half as well.)
        const bent = i === 0 && j === 1;
        this.q.setFromEuler(this.e.set(bent ? 0.7 : 0, yaw + (j ? Math.PI : 0), bent ? -0.9 + beat * 0.3 : beat, "YXZ"));
        this.wings.setMatrixAt(i * 2 + j, this.m.compose(this.v.set(p[0], p[1] + 0.06 * big, p[2]), this.q, this.k.set(big * (bent ? 0.7 : 1), big, big)));
      }
    }
    this.keys.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
    const ease = (k: number) => k * k * (3 - 2 * k);
    this.door.position.set(keys.door[0], keys.door[1] + ease(s.opened) * keys.high, keys.door[2]);
    const g = s.def.chess;
    this.bars.position.set(g.door[0], g.door[1] + ease(s.gate) * g.high, g.door[2] + 0.15);
    for (const [id, group] of this.men) {
      const p = s.pieces.get(id)!;
      group.visible = p.gone < 1;
      group.position.set(p.at[0], p.at[1] - p.gone * 1.4, p.at[2]);
      group.rotation.z = p.gone * 0.9;
      // (Beaten, the white king lays down his crown.)
      if (id === "wk" && s.mated) group.rotation.x = -0.32 * ease(s.gate);
    }
    this.burn.ahead += ((s.cool.ahead > 0 ? 0.12 : 1) - this.burn.ahead) * Math.min(1, dt * 4);
    this.burn.behind += ((s.lit ? (s.cool.behind > 0 ? 0.12 : 1) : 0) - this.burn.behind) * Math.min(1, dt * 5);
    this.ahead.update(t, this.burn.ahead);
    this.behind.update(t, this.burn.behind);
  }

  private fluffy(dt: number, you: Vec3): void {
    const s = this.s;
    const f = s.def.fluffy;
    const [sin, cos] = [Math.sin(f.yaw), Math.cos(f.yaw)];
    const [dx, dy, dz] = [you[0] - f.pos[0], you[1] + 0.6 - f.pos[1], you[2] - f.pos[2]];
    const [x, z] = [dx * cos - dz * sin, dx * sin + dz * cos];
    const awake = 1 - s.asleep;
    const watching = Math.hypot(dx, dz) < 16 && Math.abs(you[1] - f.pos[1]) < 6;
    this.heads.forEach((h, i) => {
      const at = f.heads[i];
      const t = s.time * 1.1 + i * 2.1;
      const out = Math.max(1, z - at[2]);
      const turn = watching ? Math.max(-1.1, Math.min(1.1, Math.atan2(x - at[0], out))) : Math.sin(t * 0.6) * 0.5;
      const tip = watching ? Math.max(-0.5, Math.min(0.6, Math.atan2(at[1] - dy, Math.hypot(x - at[0], out)))) : 0;
      const k = Math.min(1, dt * 5);
      h.turn += ((awake > 0.5 ? turn : at[0] * 0.55) - h.turn) * k;
      h.tip += (tip * awake - h.tip) * k;
      const snap = Math.sin(Math.min(1, s.snaps) * Math.PI) * (i === 0 ? 1 : 0.6);
      h.group.rotation.set(h.tip + s.asleep * 0.62 + 0.04 * Math.sin(t) - snap * 0.25, h.turn, s.asleep * at[0] * 0.35);
      h.group.position.set(at[0] * (1 + s.asleep * 0.25), at[1] - s.asleep * 0.75 + 0.05 * Math.sin(t * (s.asleep > 0.5 ? 0.9 : 1.7)), at[2] + snap * 0.8);
    });
  }
}

function keyShape(): THREE.BufferGeometry {
  // (Along z, its bow in front, where it flies to.)
  const parts = [new THREE.TorusGeometry(0.07, 0.022, 5, 10).rotateY(Math.PI / 2).translate(0, 0, 0.12), new THREE.CylinderGeometry(0.017, 0.017, 0.26, 6).rotateX(Math.PI / 2).translate(0, 0, -0.07), new THREE.BoxGeometry(0.018, 0.08, 0.03).translate(0, -0.045, -0.17), new THREE.BoxGeometry(0.018, 0.06, 0.03).translate(0, -0.035, -0.11)];
  return merge(parts);
}
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const [pos, nor, idx]: number[][] = [[], [], []];
  for (const g of parts) {
    const start = pos.length / 3;
    pos.push(...g.getAttribute("position").array);
    nor.push(...g.getAttribute("normal").array);
    for (const i of g.index!.array) idx.push(start + i);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
