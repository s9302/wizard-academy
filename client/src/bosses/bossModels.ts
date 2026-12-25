// The bosses' bodies: simple shapes on named joints. How they move is in
// motion/giants.ts and motion/fliers.ts. Heights are from the boss's middle
// (BOSSES[kind].height above the floor); the front is -z.

import * as THREE from "three";
import type { BossKind } from "../../../shared/src/bosses.ts";
import { glowMat } from "../graphics/glow.ts";
import { type Creature, Veil } from "../motion/creature.ts";
import { Floater, LICH, WRAITH, wyrm } from "../motion/fliers.ts";
import { type Frame, golem, tyrant } from "../motion/giants.ts";
import { Builder, fuseModel, type Model } from "../motion/model.ts";
import { golemModel } from "../royale/monsterModels.ts";

const SIDES = [["L", -1], ["R", 1]] as const;

// Cloth you can see both sides of.
const CLOTH: THREE.MeshLambertMaterialParameters = { transparent: true, side: THREE.DoubleSide, forceSinglePass: true };

function hang(b: Builder, joint: string, veil: Veil, y: number): Veil {
  veil.mesh.position.y = y;
  b.joints[joint].add(veil.mesh);
  return veil;
}

// A sleeve down one piece of an arm.
const sleeve = (top: number, bottom: number, long: number) => new THREE.CylinderGeometry(top, bottom, long, 7, 1, true).translate(0, -long / 2, 0);

function wraith(): { model: Model; mover: Creature } {
  const b = new Builder();
  const robe = b.lambert("#2a2050", { ...CLOTH, opacity: 0.88 });
  const under = b.lambert("#171030", { ...CLOTH, opacity: 0.8 });
  const dark = b.lambert("#1a1238");
  const veil = hang(b, "body", new Veil(robe, 0.45, 1.4, 3.4, 12, 7, 0.55), 1.2);
  const hem = hang(b, "body", new Veil(under, 0.3, 1.0, 4, 9, 7, 0.6), 1.1);
  b.joint("chest", "body", 0, 0.6, 0);
  b.add("chest", new THREE.CylinderGeometry(0.34, 0.92, 0.8, 10, 1, true), robe, [0, 0.42, 0]);
  b.add("chest", new THREE.CylinderGeometry(0.3, 0.52, 0.7, 8), dark, [0, 0.4, 0]);
  b.joint("head", "chest", 0, 0.95, 0);
  b.add("head", new THREE.SphereGeometry(0.62, 12, 8), dark, [0, 0.1, 0]);
  b.cone("head", robe, 0.84, 1.45, 10, [0, 0.62, 0.1], [-0.2, 0, 0]);
  b.eyes("head", glowMat("#8fe3ff", 3.5), 0.11, 0.24, 0.1, -0.55);
  for (const [n, s] of SIDES) {
    b.joint(`arm${n}`, "chest", s * 0.72, 0.5, 0);
    b.add(`arm${n}`, sleeve(0.2, 0.26, 0.85), robe);
    b.joint(`elbow${n}`, `arm${n}`, 0, -0.78, 0);
    b.add(`elbow${n}`, sleeve(0.2, 0.42, 0.85), robe, [0, 0.05, 0]);
    b.joint(`hand${n}`, `elbow${n}`, 0, -0.85, 0);
    b.box(`hand${n}`, dark, [0.16, 0.2, 0.12], [0, 0.02, 0]);
    for (const f of [-1, 0, 1]) b.cone(`hand${n}`, dark, 0.045, 0.36, 4, [f * 0.08, -0.22, 0], [Math.PI, 0, f * 0.18]);
    b.add(`hand${n}`, new THREE.OctahedronGeometry(0.16), glowMat("#c58fff", 3), [0, -0.12, -0.16]);
  }
  const model = fuseModel(b.done());
  return { model, mover: new Floater(b.joints, { ...WRAITH, veil, hem }) };
}

function lich(): { model: Model; mover: Creature } {
  // A floating skeletal king in tattered violet robes, a crown of bone,
  // glowing eyes, and a staff topped with a soul gem.
  const b = new Builder();
  const robe = b.lambert("#3a2458", { ...CLOTH, opacity: 0.92 });
  const under = b.lambert("#22133a", { ...CLOTH, opacity: 0.9 });
  const trim = b.lambert("#c9a227");
  const bone = b.lambert("#e6e0cc");
  const veil = hang(b, "body", new Veil(robe, 0.55, 1.2, 3, 11, 7, 0.45), 0.95);
  const hem = hang(b, "body", new Veil(under, 0.4, 0.85, 3.3, 9, 7, 0.5), 0.9);
  b.joint("chest", "body", 0, 0.5, 0);
  b.add("chest", new THREE.CylinderGeometry(0.62, 0.62, 0.18, 10), trim, [0, 0.38, 0]);
  b.box("chest", robe, [1.15, 0.7, 0.7], [0, 0.6, 0]);
  b.box("chest", robe, [1.7, 0.36, 0.9], [0, 0.86, 0]);
  b.box("chest", trim, [1.74, 0.07, 0.94], [0, 1.03, 0]);
  for (let i = 0; i < 3; i++) b.box("chest", bone, [0.5 - i * 0.06, 0.06, 0.06], [0, 0.82 - i * 0.13, -0.37]);
  b.joint("head", "chest", 0, 1.02, 0);
  b.box("head", bone, [0.2, 0.24, 0.2], [0, 0.02, 0.02]);
  b.box("head", bone, [0.7, 0.66, 0.74], [0, 0.4, -0.04]);
  b.box("head", bone, [0.46, 0.16, 0.5], [0, 0.06, -0.14]);
  b.joint("jaw", "head", 0, 0.08, 0.04);
  b.box("jaw", bone, [0.48, 0.12, 0.46], [0, -0.12, -0.2]);
  for (const s of [-1, 1]) b.box("head", glowMat("#1a1028", 1), [0.2, 0.18, 0.04], [s * 0.17, 0.4, -0.41]);
  b.eyes("head", glowMat("#b48cff", 4), 0.08, 0.17, 0.4, -0.43);
  b.add("head", new THREE.CylinderGeometry(0.47, 0.44, 0.14, 10), trim, [0, 0.76, -0.04]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.cone("head", bone, 0.08, 0.5, 4, [Math.cos(a) * 0.4, 1.0, Math.sin(a) * 0.4 - 0.04], [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16]);
  }
  // Soul gems, circling its shoulders.
  b.joint("ring", "chest", 0, 0.9, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    b.add("ring", new THREE.OctahedronGeometry(0.12), glowMat("#9a7bff", 3), [Math.cos(a) * 1.15, 0, Math.sin(a) * 1.15]);
  }
  for (const [n, s] of SIDES) {
    b.joint(`arm${n}`, "chest", s * 0.82, 0.82, 0);
    b.add(`arm${n}`, sleeve(0.2, 0.25, 0.7), robe);
    b.joint(`elbow${n}`, `arm${n}`, 0, -0.64, 0);
    b.add(`elbow${n}`, sleeve(0.19, 0.36, 0.62), robe, [0, 0.05, 0]);
    b.add(`elbow${n}`, new THREE.CylinderGeometry(0.37, 0.37, 0.05, 7, 1, true), trim, [0, -0.56, 0]);
    b.joint(`hand${n}`, `elbow${n}`, 0, -0.68, 0);
    b.box(`hand${n}`, bone, [0.15, 0.24, 0.13], [0, -0.02, 0]);
    for (const f of [-1, 0, 1]) b.box(`hand${n}`, bone, [0.035, 0.17, 0.04], [f * 0.05, -0.2, -0.02], [0.3, 0, f * 0.1]);
  }
  b.joint("grip", "handR", 0, -0.08, -0.03);
  b.add("grip", new THREE.CylinderGeometry(0.055, 0.055, 3.3, 6), b.lambert("#2a2030"), [0, 0.15, 0]);
  for (const s of [-1, 1]) b.cone("grip", bone, 0.07, 0.5, 4, [s * 0.2, 1.88, 0], [0, 0, s * 0.35]);
  b.add("grip", new THREE.OctahedronGeometry(0.28), glowMat("#b48cff", 4), [0, 2.02, 0]);
  b.add("handL", new THREE.IcosahedronGeometry(0.2, 0), glowMat("#9a7bff", 3), [0, -0.45, -0.05]);
  const model = fuseModel(b.done());
  return { model, mover: new Floater(b.joints, { ...LICH, veil, hem, wrist: b.joints.grip }) };
}

function frostWyrm(): { model: Model; mover: Creature } {
  // A pale blue dragon: a long body, a neck and horned head ahead, a tapering
  // tail behind, and two big wings.
  const b = new Builder();
  const scale = b.lambert("#9cc8e0");
  const belly = b.lambert("#e2f4ff");
  const dark = b.lambert("#4f7894");
  const ice = glowMat("#bff4ff", 3);
  b.joint("chest", "body");
  b.box("chest", scale, [2.0, 1.6, 2.6], [0, 0, -0.75]);
  b.box("chest", scale, [1.75, 1.4, 1.9], [0, 0, 1.25]);
  b.box("chest", belly, [1.6, 0.4, 3.6], [0, -0.78, 0]);
  for (let i = 0; i < 6; i++) b.cone("chest", ice, 0.18, 0.6 - i * 0.03, 4, [0, 1.0 - Math.max(0, i - 2) * 0.03, -1.7 + i * 0.75], [0.35, 0, 0]);
  const NECK = [0.85, 0.8, 0.75];
  for (const [i, long] of NECK.entries()) {
    const name = `neck${i + 1}`;
    const w = 1.15 - i * 0.14;
    b.joint(name, i ? `neck${i}` : "chest", 0, i ? 0 : 0.2, i ? -NECK[i - 1] : -1.9);
    b.box(name, scale, [w, w, long + 0.28], [0, 0, -long / 2]);
    b.box(name, belly, [w * 0.72, 0.2, long + 0.24], [0, -w / 2, -long / 2]);
    b.cone(name, ice, 0.12, 0.42, 4, [0, w / 2 + 0.16, -long / 2], [0.35, 0, 0]);
  }
  b.joint("head", "neck3", 0, 0, -NECK[2]);
  b.box("head", scale, [1.15, 0.85, 1.1], [0, 0.12, -0.4]);
  b.box("head", scale, [0.8, 0.45, 0.95], [0, 0.0, -1.25]);
  b.box("head", dark, [1.2, 0.16, 0.34], [0, 0.55, -0.7], [0.15, 0, 0]);
  b.joint("jaw", "head", 0, -0.24, -0.45);
  b.box("jaw", belly, [0.76, 0.24, 1.2], [0, -0.1, -0.6]);
  b.eyes("head", ice, 0.13, 0.42, 0.3, -0.92);
  for (const [, s] of SIDES) {
    b.cone("head", belly, 0.14, 1.0, 5, [s * 0.4, 0.75, 0.15], [0.9, 0, -s * 0.2]);
    for (const z of [-1.55, -1.25]) b.cone("head", ice, 0.05, 0.2, 4, [s * 0.32, -0.28, z], [Math.PI, 0, 0]);
  }
  b.joint("fire", "head", 0, -0.18, -1.3);
  b.add("fire", new THREE.IcosahedronGeometry(0.32, 1), glowMat("#cff4ff", 3));
  const TAIL = [1.2, 1.15, 1.1, 1.05, 1];
  for (const [i, long] of TAIL.entries()) {
    const name = `tail${i + 1}`;
    const w = 1.25 - i * 0.22;
    b.joint(name, i ? `tail${i}` : "chest", 0, i ? 0 : -0.05, i ? TAIL[i - 1] : 2.1);
    b.box(name, i % 2 ? dark : scale, [w, w * 0.82, long + 0.22], [0, 0, long / 2]);
    if (i < 4) b.cone(name, ice, 0.12, 0.4 - i * 0.05, 4, [0, w * 0.41 + 0.12, long / 2], [0.35, 0, 0]);
  }
  b.cone("tail5", ice, 0.32, 1.1, 4, [0, 0, 1.45], [Math.PI / 2, 0, 0]);
  for (const [end, z] of [["F", -1.35], ["B", 1.35]] as const) {
    for (const [n, s] of SIDES) {
      b.joint(`leg${end}${n}`, "chest", s * 0.95, -0.55, z);
      b.box(`leg${end}${n}`, scale, [0.55, 0.95, 0.72], [0, -0.32, 0]);
      b.joint(`knee${end}${n}`, `leg${end}${n}`, 0, -0.78, 0);
      b.box(`knee${end}${n}`, dark, [0.4, 0.8, 0.44], [0, -0.34, 0]);
      b.box(`knee${end}${n}`, dark, [0.56, 0.2, 0.75], [0, -0.76, -0.12]);
    }
  }
  // Wings: a bony arm along x, in two halves, and on each a sail of thin
  // membrane between long fingers. (The sails are joints of their own: they
  // close like fans.)
  const sail = b.lambert("#7fb2d6", { ...CLOTH, opacity: 0.85 });
  for (const [n, s] of SIDES) {
    b.joint(`wing${n}`, "chest", s * 0.95, 0.6, -0.8).scale.x = s; // the left one is the right one, mirrored
    b.box(`wing${n}`, dark, [2.8, 0.26, 0.32], [1.4, 0, 0]);
    b.joint(`tip${n}`, `wing${n}`, 2.75, 0, 0);
    b.box(`tip${n}`, dark, [2.9, 0.2, 0.24], [1.45, 0, 0]);
    b.cone(`tip${n}`, belly, 0.1, 0.5, 4, [0, 0.1, -0.25], [-1.2, 0, 0]);
    b.joint(`sail${n}`, `wing${n}`);
    b.joint(`fan${n}`, `tip${n}`);
    for (const [part, x, long] of [["sail", 1.4, 3.1], ["sail", 2.72, 3.3], ["fan", 1.4, 2.7], ["fan", 2.8, 1.7]] as const) b.box(`${part}${n}`, dark, [0.12, 0.12, long], [x, -0.02, long / 2]);
    b.add(`sail${n}`, membrane(2.75, 3, 3.2), sail).castShadow = false;
    b.add(`fan${n}`, membrane(2.85, 3.2, 1.5), sail).castShadow = false;
  }
  const model = fuseModel(b.done());
  return { model, mover: wyrm(b.joints) };
}

// A sail along x, this deep where it starts and where it ends.
function membrane(long: number, from: number, to: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const mid = (from + to) / 2 - 0.35; // (it sags between its bones)
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, from, long / 2, 0, 0, long / 2, 0, mid, long, 0, 0, long, 0, to], 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5]);
  g.computeVertexNormals();
  return g;
}

function stormTyrant(thud: Frame["thud"]): { model: Model; mover: Creature } {
  // A 6 m giant in storm-dark armor with a gold crown, a glowing core, and a
  // maul on its shoulder.
  const b = new Builder();
  const armor = b.lambert("#3d3a52");
  const plate = b.lambert("#5b5876");
  const gold = b.lambert("#d9a72b");
  const cloth = b.lambert("#5a2340");
  b.joint("hips", "body", 0, -0.6, 0);
  b.box("hips", armor, [1.9, 0.7, 1.2], [0, 0, 0]);
  b.box("hips", gold, [2.4, 0.34, 1.42], [0, 0.32, 0]);
  b.joint("clothF", "hips", 0, 0.2, -0.72);
  b.box("clothF", cloth, [1.3, 1.75, 0.08], [0, -0.86, 0]);
  b.joint("clothB", "hips", 0, 0.2, 0.72);
  b.box("clothB", cloth, [1.5, 1.95, 0.08], [0, -0.95, 0]);
  for (const [n, s] of SIDES) {
    b.joint(`leg${n}`, "hips", s * 0.72, 0, 0);
    b.box(`leg${n}`, armor, [0.86, 1.2, 0.95], [0, -0.5, 0]);
    b.joint(`knee${n}`, `leg${n}`, 0, -1.08, 0);
    b.box(`knee${n}`, plate, [0.62, 0.42, 0.3], [0, 0.02, -0.42]);
    b.box(`knee${n}`, plate, [0.78, 1.05, 0.85], [0, -0.5, 0]);
    b.joint(`foot${n}`, `knee${n}`, 0, -1.0, 0);
    b.box(`foot${n}`, armor, [0.95, 0.4, 1.35], [0, -0.14, -0.18]);
  }
  b.joint("chest", "body", 0, -0.35, 0);
  b.box("chest", armor, [2.2, 0.9, 1.4], [0, 0.35, 0]);
  b.box("chest", armor, [2.65, 1.5, 1.6], [0, 1.35, 0]);
  b.box("chest", plate, [2.0, 1.1, 0.25], [0, 1.45, -0.85]);
  b.add("chest", new THREE.OctahedronGeometry(0.4), glowMat("#8fe3ff", 3.5), [0, 1.2, -1.05]);
  b.joint("head", "chest", 0, 2.15, -0.1);
  b.box("head", plate, [1.1, 1.0, 1.1], [0, 0.5, 0]);
  b.box("head", armor, [0.94, 0.3, 0.12], [0, 0.22, -0.58]);
  b.box("head", glowMat("#8fe3ff", 4), [0.9, 0.12, 0.05], [0, 0.52, -0.58]);
  b.add("head", new THREE.CylinderGeometry(0.66, 0.62, 0.3, 10, 1, true), gold, [0, 1.15, 0]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    b.cone("head", gold, 0.13, 0.55, 4, [Math.cos(a) * 0.62, 1.55, Math.sin(a) * 0.62]);
  }
  for (const [n, s] of SIDES) {
    b.joint(`arm${n}`, "chest", s * 1.72, 1.78, 0);
    b.box(`arm${n}`, plate, [1.15, 0.72, 1.35], [s * 0.02, 0.28, 0], [0, 0, -s * 0.12]);
    b.box(`arm${n}`, armor, [0.7, 1.3, 0.75], [0, -0.55, 0]);
    b.joint(`elbow${n}`, `arm${n}`, 0, -1.15, 0);
    b.box(`elbow${n}`, plate, [0.84, 1.0, 0.9], [0, -0.5, 0]);
    b.joint(`hand${n}`, `elbow${n}`, 0, -1.12, 0);
    b.box(`hand${n}`, armor, [0.6, 0.5, 0.62], [0, -0.04, 0]);
  }
  b.joint("grip", "handR", 0, -0.06, 0);
  b.add("grip", new THREE.CylinderGeometry(0.12, 0.12, 3.5, 6), b.lambert("#6b4a30"), [0, 0.7, 0]);
  b.box("grip", armor, [1.3, 1.1, 1.1], [0, 2.4, 0]);
  b.box("grip", gold, [1.36, 0.25, 1.16], [0, 2.4, 0]);
  const model = fuseModel(b.done());
  return { model, mover: tyrant(b.joints, thud) };
}

const TAU = Math.PI * 2;

// thud: called when a heavy foot (or fist) comes down.
export function bossBody(kind: BossKind, thud: Frame["thud"]): { model: Model; mover: Creature } {
  if (kind === "wraith") return wraith();
  if (kind === "lich") return lich();
  if (kind === "wyrm") return frostWyrm();
  if (kind === "tyrant") return stormTyrant(thud);
  const model = fuseModel(golemModel(new Builder(), 1.5, 1.15, { stone: "#8a8698", dark: "#5f5a70", moss: "#5a7d45" }, glowMat("#ffb347", 3)));
  return { model, mover: golem(model.joints, 1.5, 1.15, thud) };
}
