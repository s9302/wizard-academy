// Turns recorded animations into the game's own: reads them off the skeleton
// they were made for, and works out how our joints (src/motion/rig.ts) stand
// the same way. Writes src/motion/takes.json.
//
//   node scripts/takes.ts ual1.glb ual2.glb       (or --list to see what's in them)
//
// The recordings are Quaternius' Universal Animation Library 1 and 2 (public
// domain, CC0): quaternius.com, the "Standard" downloads, their Godot .glb.

import { readFileSync, writeFileSync } from "node:fs";
import * as THREE from "three";
import { SHIN, SOLE, THIGH } from "../src/motion/rig.ts";

// name: [the recording, which part of it (seconds), whether it goes round].
const WANTED: Record<string, { from: string; part?: [number, number]; loop?: true }> = {
  dance: { from: "Dance_Loop", loop: true },
  yes: { from: "Yes" },
  no: { from: "Idle_No_Loop" },
  arms: { from: "Idle_FoldArms_Loop", loop: true },
  zombie: { from: "Zombie_Idle_Loop", loop: true },
};
const RATE = 15; // poses a second; the game blends between them

type Bones = { hips: string; chest: string; head: string; toe: string; arm: [string, string, string]; leg: [string, string, string] };
const RIGS: [string, (side: "L" | "R") => Bones][] = [
  ["DEF-hips", (s) => ({ hips: "DEF-hips", chest: "DEF-spine.003", head: "DEF-head", toe: `DEF-toe.${s}`, arm: [`DEF-upper_arm.${s}`, `DEF-forearm.${s}`, `DEF-hand.${s}`], leg: [`DEF-thigh.${s}`, `DEF-shin.${s}`, `DEF-foot.${s}`] })],
  ["pelvis", (S) => { const s = S.toLowerCase(); return { hips: "pelvis", chest: "spine_03", head: "Head", toe: `ball_${s}`, arm: [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`], leg: [`thigh_${s}`, `calf_${s}`, `foot_${s}`] }; }],
];

type Gltf = {
  nodes: { name: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[];
  animations: { name: string; channels: { sampler: number; target: { node: number; path: "translation" | "rotation" | "scale" } }[]; samplers: { input: number; output: number; interpolation?: string }[] }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: "SCALAR" | "VEC3" | "VEC4" }[];
  bufferViews: { byteOffset?: number }[];
};

class Recording {
  readonly g: Gltf;
  private readonly bin: Buffer;
  private readonly nodes: THREE.Object3D[];
  readonly bones: (side: "L" | "R") => Bones;
  private readonly known = new Map<number, Float32Array>();

  constructor(path: string) {
    const b = readFileSync(path);
    const n = b.readUInt32LE(12);
    this.g = JSON.parse(b.subarray(20, 20 + n).toString()) as Gltf;
    this.bin = b.subarray(28 + n);
    this.nodes = this.g.nodes.map(() => new THREE.Object3D());
    this.g.nodes.forEach((x, i) => {
      for (const c of x.children ?? []) this.nodes[i].add(this.nodes[c]);
    });
    this.bones = RIGS.find(([root]) => this.g.nodes.some((x) => x.name === root))![1];
  }

  private numbers(i: number): Float32Array {
    const old = this.known.get(i);
    if (old) return old;
    const a = this.g.accessors[i];
    if (a.componentType !== 5126) throw new Error("only plain numbers");
    const count = a.count * { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    const at = (this.g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out = Float32Array.from({ length: count }, (_, k) => this.bin.readFloatLE(at + k * 4));
    this.known.set(i, out);
    return out;
  }

  // Stands the skeleton as it is `t` seconds into a recording (null: at rest).
  pose(name: string | null, t = 0): void {
    this.g.nodes.forEach((x, i) => {
      const o = this.nodes[i];
      o.position.fromArray(x.translation ?? [0, 0, 0]);
      o.quaternion.fromArray(x.rotation ?? [0, 0, 0, 1]);
      o.scale.fromArray(x.scale ?? [1, 1, 1]);
    });
    if (name) {
      const a = this.g.animations.find((x) => x.name === name);
      if (!a) throw new Error(`no recording called ${name}`);
      for (const { sampler, target } of a.channels) {
        const s = a.samplers[sampler];
        const [times, values] = [this.numbers(s.input), this.numbers(s.output)];
        let k = 0;
        while (k < times.length - 2 && times[k + 1] <= t) k++;
        const f = times.length > 1 ? Math.max(0, Math.min(1, (t - times[k]) / (times[k + 1] - times[k]))) : 0;
        const next = Math.min(times.length - 1, k + 1);
        const o = this.nodes[target.node];
        if (target.path === "rotation") o.quaternion.fromArray(values, k * 4).slerp(new THREE.Quaternion().fromArray(values, next * 4), f);
        else o[target.path === "translation" ? "position" : "scale"].fromArray(values, k * 3).lerp(new THREE.Vector3().fromArray(values, next * 3), f);
      }
    }
    for (const o of this.nodes) if (!o.parent) o.updateMatrixWorld(true);
  }

  length(name: string): number {
    return Math.max(...this.g.animations.find((x) => x.name === name)!.samplers.map((s) => this.numbers(s.input).at(-1)!));
  }

  private node(name: string): THREE.Object3D {
    const i = this.g.nodes.findIndex((x) => x.name === name);
    if (i < 0) throw new Error(`no bone called ${name}`);
    return this.nodes[i];
  }
  // (They look toward +z, our people toward -z.)
  at(name: string): THREE.Vector3 {
    return this.node(name).getWorldPosition(new THREE.Vector3()).applyQuaternion(ROUND);
  }
  turn(name: string): THREE.Quaternion {
    return this.node(name).getWorldQuaternion(new THREE.Quaternion()).premultiply(ROUND);
  }
}
const ROUND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const DOWN = new THREE.Vector3(0, -1, 0);

const files = process.argv.slice(2).filter((a) => a !== "--list");
const recordings = files.map((f) => new Recording(f));
if (process.argv.includes("--list")) {
  for (const r of recordings) {
    r.pose(null);
    const b = r.bones("L");
    for (const n of [b.hips, b.chest, b.head, ...b.arm, ...b.leg, b.toe]) console.log(n, r.at(n).toArray().map((v) => v.toFixed(3)).join(" "));
    console.log(r.g.animations.map((a) => `${a.name} ${r.length(a.name).toFixed(1)}s`).join(", "));
  }
  process.exit();
}

// How each bone would have to turn, from the way it rests, to hang the way
// ours do standing straight (arms down, legs down).
function rests(r: Recording) {
  r.pose(null);
  const turned = new Map<string, THREE.Quaternion>(); // undoes the bone's own rest, and puts ours in its place
  const straight = (bone: string, next: string | null) => {
    const back = r.turn(bone).invert();
    if (next) {
      const way = r.at(next).sub(r.at(bone)).normalize();
      back.multiply(new THREE.Quaternion().setFromUnitVectors(DOWN, way));
    }
    turned.set(bone, back);
  };
  let long = 0;
  for (const side of ["L", "R"] as const) {
    const b = r.bones(side);
    straight(b.hips, null);
    straight(b.chest, null);
    straight(b.head, null);
    straight(b.arm[0], b.arm[1]);
    straight(b.arm[1], b.arm[2]);
    // (The hand goes with the forearm.)
    const way = r.at(b.arm[2]).sub(r.at(b.arm[1])).normalize();
    turned.set(b.arm[2], r.turn(b.arm[2]).invert().multiply(new THREE.Quaternion().setFromUnitVectors(DOWN, way)));
    straight(b.leg[2], null);
    long += (r.at(b.leg[0]).distanceTo(r.at(b.leg[1])) + r.at(b.leg[1]).distanceTo(r.at(b.leg[2]))) / 2;
  }
  const b = r.bones("L");
  return { turned, size: (THIGH + SHIN) / long, ankle: r.at(b.leg[2]).y, hips: r.at(b.hips).y };
}

const euler = new THREE.Euler(0, 0, 0, "YXZ");
const round = (v: number) => Math.round(v * 1000);
const out: Record<string, unknown> = {};
for (const [name, want] of Object.entries(WANTED)) {
  const r = recordings.find((x) => x.g.animations.some((a) => a.name === want.from));
  if (!r) throw new Error(`nobody has ${want.from}`);
  const { turned, size, ankle, hips } = rests(r);
  const [a, b] = want.part ?? [0, r.length(want.from)];
  const count = Math.max(2, Math.round((b - a) * RATE) + 1);
  const frames: number[][] = [];
  const last = new Map<number, THREE.Quaternion>();
  for (let i = 0; i < count; i++) {
    r.pose(want.from, a + ((b - a) * i) / (count - 1));
    const world = (bone: string) => r.turn(bone).multiply(turned.get(bone)!);
    const f: number[] = [];
    const put = (q: THREE.Quaternion) => {
      // (q and -q are the same turn: keep to the one nearest the last.)
      const before = last.get(f.length);
      if (before && before.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      last.set(f.length, q.clone());
      f.push(...q.toArray().map(round));
    };
    const mid = r.bones("L");
    const p = r.at(mid.hips);
    f.push(round(p.x * size), round((p.y - hips) * size), round(p.z * size));
    const [h, c] = [world(mid.hips), world(mid.chest)];
    put(h.clone());
    put(c.clone());
    put(c.clone().invert().multiply(world(mid.head)));
    for (const side of ["L", "R"] as const) {
      const [upper, lower, hand] = r.bones(side).arm.map(world);
      put(c.clone().invert().multiply(upper));
      put(upper.clone().invert().multiply(lower));
      put(lower.clone().invert().multiply(hand));
    }
    for (const side of ["L", "R"] as const) {
      const foot = r.bones(side).leg[2];
      const q = r.at(foot);
      euler.setFromQuaternion(world(foot));
      f.push(round(q.x * size), round((q.y - ankle) * size + SOLE), round(q.z * size), round(euler.x), round(euler.y));
    }
    frames.push(f);
  }
  out[name] = { ms: Math.round((b - a) * 1000), loop: !!want.loop, frames };
  console.log(`${name}: ${want.from}, ${(b - a).toFixed(1)} s, ${count} poses, scaled ${size.toFixed(2)}`);
}
writeFileSync(new URL("../src/motion/takes.json", import.meta.url), JSON.stringify(out));
