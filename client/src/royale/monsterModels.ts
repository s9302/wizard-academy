// The monsters' bodies: simple shapes on named joints. How they move is in
// motion/beasts.ts, giants.ts and fliers.ts. Heights are from the middle of
// the monster (MONSTERS[kind].height above the floor); the front is -z.

import * as THREE from "three";
import type { MonsterKind } from "../../../shared/src/monsters.ts";
import { Builder, fuseModel, type Model } from "../motion/model.ts";
import { makeJoints } from "../motion/rig.ts";

const SIDES = [["L", -1], ["R", 1]] as const;

const glow = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });

function slime(): Model {
  const b = new Builder();
  // (Its joints sit on the floor, so it squashes down onto it.)
  b.joint("goo", "body", 0, -0.6, 0);
  b.joint("core", "goo", 0.06, 0.5, 0.08);
  b.joint("face", "goo", 0, 0.68, -0.6);
  b.add("goo", new THREE.IcosahedronGeometry(0.72, 1), b.lambert("#5ad16e", { transparent: true, opacity: 0.85 }), [0, 0.56, 0]).scale.set(1, 0.8, 1);
  b.add("core", new THREE.IcosahedronGeometry(0.32, 0), b.lambert("#2f8a3e"));
  b.eyes("face", glow("#1a1a1a"), 0.09, 0.22, 0, 0);
  return b.done();
}

function wolf(): Model {
  const b = new Builder();
  const fur = b.lambert("#3a3550");
  const dark = b.lambert("#2a2640");
  const fang = b.lambert("#d8d2e4");
  // Its back bends in the middle, between the chest and the hips.
  b.joint("chest", "body", 0, 0.06, 0);
  b.box("chest", fur, [0.48, 0.52, 0.7], [0, 0, -0.3]);
  b.box("chest", dark, [0.54, 0.5, 0.36], [0, 0.07, -0.48], [-0.12, 0, 0]);
  b.joint("hips", "body", 0, 0.06, 0);
  b.box("hips", fur, [0.42, 0.43, 0.72], [0, 0.01, 0.27]);
  b.joint("neck", "chest", 0, 0.14, -0.56);
  b.box("neck", dark, [0.36, 0.38, 0.4], [0, 0.06, -0.08], [0.5, 0, 0]);
  b.joint("head", "neck", 0, 0.2, -0.24);
  b.box("head", fur, [0.36, 0.32, 0.36], [0, 0.02, -0.1]);
  b.box("head", dark, [0.2, 0.14, 0.34], [0, -0.02, -0.42]);
  b.box("head", glow("#14101f"), [0.09, 0.06, 0.04], [0, 0.03, -0.6]);
  for (const [, s] of SIDES) {
    b.cone("head", fur, 0.08, 0.24, 4, [s * 0.12, 0.27, -0.02], [0.15, 0, -s * 0.12]);
    b.cone("head", fang, 0.02, 0.08, 4, [s * 0.07, -0.12, -0.54], [Math.PI, 0, 0]);
  }
  b.eyes("head", glow("#b48cff"), 0.045, 0.1, 0.08, -0.29);
  b.joint("jaw", "head", 0, -0.1, -0.22);
  b.box("jaw", dark, [0.17, 0.06, 0.32], [0, -0.02, -0.16]);
  for (const [n, s] of SIDES) {
    for (const [end, part, z] of [["F", "chest", -0.42], ["B", "hips", 0.42]] as const) {
      const back = end === "B";
      b.joint(`leg${end}${n}`, part, s * 0.17, -0.1, z);
      b.box(`leg${end}${n}`, fur, [0.15, 0.4, back ? 0.24 : 0.18], [0, -0.14, 0]);
      b.joint(`knee${end}${n}`, `leg${end}${n}`, 0, -0.34, 0);
      b.box(`knee${end}${n}`, dark, [0.1, 0.36, 0.1], [0, -0.16, 0]);
      b.joint(`paw${end}${n}`, `knee${end}${n}`, 0, -0.35, 0);
      b.box(`paw${end}${n}`, dark, [0.14, 0.07, 0.2], [0, -0.01, -0.04]);
    }
  }
  b.joint("tail1", "hips", 0, 0.14, 0.6);
  b.box("tail1", fur, [0.1, 0.1, 0.32], [0, 0, 0.13]);
  b.joint("tail2", "tail1", 0, 0, 0.27);
  b.box("tail2", fur, [0.15, 0.14, 0.32], [0, 0, 0.13]);
  b.joint("tail3", "tail2", 0, 0, 0.27);
  b.cone("tail3", dark, 0.09, 0.34, 5, [0, 0, 0.14], [Math.PI / 2, 0, 0]);
  return b.done();
}

// A skeleton or a zombie has a person's joints, and stands a little higher
// than a person's middle.
const standing = (b: Builder): Model => {
  const body = new THREE.Group();
  body.position.y = -0.04;
  body.add(b.joints.body);
  const holder = new THREE.Group();
  holder.add(body);
  return b.done(holder);
};

function skeleton(): Model {
  const b = new Builder(makeJoints(0.27));
  const bone = b.lambert("#e6e0cc");
  const old = b.lambert("#c9c1a6");
  const dark = glow("#1a1410");
  b.box("hips", bone, [0.3, 0.1, 0.17], [0, 0.02, 0]);
  b.box("hips", old, [0.12, 0.1, 0.1], [0, -0.05, 0]);
  b.box("chest", old, [0.06, 0.62, 0.06], [0, 0.26, 0.06]); // its spine
  for (let i = 0; i < 4; i++) b.box("chest", bone, [0.4 - Math.abs(i - 1) * 0.045, 0.045, 0.23], [0, 0.42 - i * 0.085, 0]);
  b.box("chest", old, [0.05, 0.3, 0.03], [0, 0.31, -0.115]);
  b.box("chest", bone, [0.52, 0.05, 0.07], [0, 0.49, 0.01]);
  b.box("head", old, [0.07, 0.26, 0.07], [0, -0.11, 0.02]);
  b.box("head", bone, [0.28, 0.25, 0.29], [0, 0.18, 0]);
  b.box("head", bone, [0.18, 0.07, 0.2], [0, 0.03, -0.04]);
  b.joint("jaw", "head", 0, 0.03, 0.03);
  b.box("jaw", old, [0.2, 0.05, 0.19], [0, -0.03, -0.08]);
  b.box("head", dark, [0.2, 0.02, 0.02], [0, 0.0, -0.13]);
  b.box("head", dark, [0.04, 0.06, 0.02], [0, 0.12, -0.146]);
  b.eyes("head", dark, 0.05, 0.075, 0.19, -0.125);
  b.eyes("head", glow("#ff6a3a"), 0.017, 0.075, 0.19, -0.17);
  for (const [n, s] of SIDES) {
    b.box(`arm${n}`, bone, [0.065, 0.3, 0.065], [0, -0.15, 0]);
    b.box(`elbow${n}`, old, [0.08, 0.06, 0.08]);
    b.box(`elbow${n}`, bone, [0.05, 0.3, 0.05], [0, -0.155, 0]);
    b.box(`hand${n}`, old, [0.07, 0.1, 0.08], [0, -0.01, 0]);
    b.box(`leg${n}`, bone, [0.08, 0.42, 0.08], [0, -0.21, 0]);
    b.box(`knee${n}`, old, [0.095, 0.08, 0.095]);
    b.box(`knee${n}`, bone, [0.065, 0.38, 0.065], [0, -0.19, 0]);
    b.box(`foot${n}`, old, [0.09, 0.06, 0.24], [s * 0.005, -0.05, -0.06]);
  }
  // A rusty sword.
  b.joint("gripL", "handL");
  b.joint("gripR", "handR");
  const rust = b.lambert("#8a7a6a");
  b.box("gripR", b.lambert("#4a3426"), [0.035, 0.18, 0.035]);
  b.box("gripR", rust, [0.17, 0.035, 0.05], [0, 0.1, 0]);
  b.box("gripR", rust, [0.055, 0.62, 0.016], [0, 0.42, 0]);
  b.box("gripR", rust, [0.035, 0.08, 0.014], [0.006, 0.76, 0]);
  return standing(b);
}

function zombie(): Model {
  const b = new Builder(makeJoints(0.27));
  const skin = b.lambert("#7fa36a");
  const shirt = b.lambert("#5a6a7a");
  const pants = b.lambert("#3e3a4a");
  const sore = b.lambert("#5c7a4a");
  b.box("hips", pants, [0.36, 0.17, 0.23], [0, -0.01, 0]);
  b.box("chest", shirt, [0.42, 0.5, 0.25], [0, 0.29, 0]);
  b.box("chest", shirt, [0.5, 0.1, 0.22], [0, 0.48, 0]);
  b.box("chest", skin, [0.2, 0.13, 0.02], [0.08, 0.17, -0.125]); // a tear
  for (const [x, h] of [[-0.14, 0.1], [0, 0.15], [0.13, 0.08]]) b.box("chest", shirt, [0.1, h, 0.24], [x, 0.04 - h / 2, 0]); // rags
  b.box("head", skin, [0.13, 0.26, 0.13], [0, -0.1, 0.01]);
  b.box("head", skin, [0.29, 0.28, 0.28], [0, 0.18, -0.01]);
  b.box("head", sore, [0.16, 0.05, 0.2], [-0.06, 0.33, 0.02]);
  b.joint("jaw", "head", 0, 0.07, 0.02);
  b.box("jaw", sore, [0.2, 0.06, 0.2], [0, -0.03, -0.08]);
  b.box("head", glow("#2a1612"), [0.17, 0.05, 0.02], [0, 0.055, -0.14]);
  b.eyes("head", glow("#ff3a2a"), 0.035, 0.07, 0.2, -0.145);
  for (const [n, s] of SIDES) {
    b.box(`arm${n}`, shirt, [0.135, 0.24, 0.135], [0, -0.09, 0]);
    b.box(`arm${n}`, skin, [0.105, 0.14, 0.105], [0, -0.24, 0]);
    b.box(`elbow${n}`, skin, [0.1, 0.32, 0.1], [0, -0.15, 0]);
    b.box(`hand${n}`, sore, [0.11, 0.1, 0.05], [0, -0.02, 0.015]);
    b.box(`hand${n}`, sore, [0.1, 0.1, 0.03], [0, -0.1, -0.005], [0.35, 0, 0]); // fingers
    b.joint(`grip${n}`, `hand${n}`);
    b.box(`leg${n}`, pants, [0.165, 0.45, 0.175], [0, -0.21, 0]);
    b.box(`knee${n}`, s > 0 ? pants : skin, [0.13, 0.4, 0.14], [0, -0.19, 0]);
    b.box(`foot${n}`, sore, [0.115, 0.08, 0.25], [0, -0.04, -0.05]);
  }
  return standing(b);
}

// A golem, `size` times the size of the ordinary one (whose middle is 1.4 m up).
export function golemModel(b: Builder, size: number, wide: number, colors: { stone: string; dark: string; moss?: string }, light: THREE.Material): Model {
  const S = (n: number) => n * size;
  const P = (x: number, y: number, z: number): [number, number, number] => [S(x), S(y), S(z)];
  const stone = b.lambert(colors.stone);
  const dark = b.lambert(colors.dark);
  const w = wide;
  b.joint("hips", "body", ...P(0, -0.42, 0));
  b.box("hips", dark, P(1.0 * w, 0.4, 0.74), P(0, 0.04, 0));
  b.joint("chest", "body", ...P(0, -0.2, 0));
  b.box("chest", dark, P(1.1 * w, 0.5, 0.8), P(0, 0.16, 0));
  b.box("chest", stone, P(1.5 * w, 0.98, 1.0), P(0, 0.73, 0));
  b.box("chest", stone, P(1.2 * w, 0.3, 0.8), P(0, 1.2, 0.06), [0, 0.06, 0]);
  if (colors.moss) {
    const moss = b.lambert(colors.moss);
    b.box("chest", moss, P(1.56 * w, 0.16, 1.06), P(0, 1.2, 0.02), [0, 0.02, 0]);
    b.box("chest", moss, P(0.7, 0.12, 0.6), P(-0.3 * w, 1.38, 0.1), [0, 0.3, 0.06]);
  }
  b.add("chest", new THREE.OctahedronGeometry(S(0.17)), light, P(0, 0.72, -0.53)); // a rune
  b.joint("head", "chest", ...P(0, 1.26, -0.16));
  b.box("head", dark, P(0.76, 0.58, 0.66), P(0, 0.22, -0.04));
  b.box("head", stone, P(0.84, 0.16, 0.3), P(0, 0.42, -0.26)); // a brow
  b.eyes("head", light, S(0.08), S(0.18), S(0.24), S(-0.37));
  b.joint("jaw", "head", ...P(0, 0.0, -0.1));
  b.box("jaw", stone, P(0.6, 0.2, 0.5), P(0, -0.04, -0.2));
  for (const [n, s] of SIDES) {
    b.joint(`arm${n}`, "chest", ...P(s * (0.78 * w + 0.16), 0.98, 0));
    b.add(`arm${n}`, new THREE.DodecahedronGeometry(S(0.36), 0), stone, P(0, 0.04, 0)); // a boulder of a shoulder
    b.box(`arm${n}`, stone, P(0.4, 0.72, 0.42), P(0, -0.32, 0));
    b.joint(`elbow${n}`, `arm${n}`, ...P(0, -0.64, 0));
    b.box(`elbow${n}`, stone, P(0.5, 0.62, 0.52), P(0, -0.3, 0));
    b.joint(`hand${n}`, `elbow${n}`, ...P(0, -0.66, 0));
    b.box(`hand${n}`, dark, P(0.6, 0.44, 0.6), P(0, -0.1, 0));
    b.joint(`leg${n}`, "hips", ...P(s * 0.34 * w, 0, 0));
    b.box(`leg${n}`, dark, P(0.46, 0.5, 0.48), P(0, -0.2, 0));
    b.joint(`knee${n}`, `leg${n}`, ...P(0, -0.43, 0));
    b.box(`knee${n}`, stone, P(0.5, 0.4, 0.52), P(0, -0.2, 0));
    b.joint(`foot${n}`, `knee${n}`, ...P(0, -0.4, 0));
    b.box(`foot${n}`, dark, P(0.58, 0.2, 0.74), P(0, -0.07, -0.07));
  }
  return b.done();
}

function witch(): Model {
  // Astride her broom: a purple dress, green skin, a tall black hat with a
  // brim, and a hex glowing in her hand.
  const b = new Builder();
  const dress = b.lambert("#4a2a6e");
  const trim = b.lambert("#2f1a4a");
  const skin = b.lambert("#8fc27a");
  const black = b.lambert("#1c1626");
  const wood = b.lambert("#7a5236");
  b.joint("broom", "body", 0, -0.35, 0);
  b.add("broom", new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), wood, [0, 0, -0.05], [Math.PI / 2, 0, 0]);
  b.cone("broom", b.lambert("#c9a46a"), 0.17, 0.5, 8, [0, 0, 0.95], [-Math.PI / 2, 0, 0]);
  b.box("broom", trim, [0.1, 0.1, 0.06], [0, 0, 0.74]);
  b.joint("hips", "body", 0, -0.24, 0.08);
  b.add("hips", new THREE.CylinderGeometry(0.17, 0.3, 0.3, 8), dress, [0, 0.02, 0]);
  b.joint("chest", "hips", 0, 0.12, 0);
  b.add("chest", new THREE.CylinderGeometry(0.15, 0.19, 0.42, 8), dress, [0, 0.2, 0]);
  b.add("chest", new THREE.CylinderGeometry(0.19, 0.2, 0.05, 8), trim, [0, 0.03, 0]);
  b.box("chest", dress, [0.42, 0.1, 0.18], [0, 0.38, 0]);
  b.joint("head", "chest", 0, 0.5, 0);
  b.add("head", new THREE.SphereGeometry(0.17, 10, 8), skin, [0, 0.06, 0]);
  b.cone("head", skin, 0.04, 0.13, 4, [0, 0.03, -0.19], [-Math.PI / 2 - 0.25, 0, 0]);
  b.eyes("head", glow("#ffd23a"), 0.03, 0.06, 0.09, -0.145);
  b.cone("head", b.lambert("#5a5460"), 0.17, 0.42, 7, [0, -0.04, 0.09], [0.25, 0, 0]); // hair
  b.add("head", new THREE.CylinderGeometry(0.33, 0.33, 0.03, 14), black, [0, 0.19, 0]);
  b.joint("hat", "head", 0, 0.2, 0);
  b.add("hat", new THREE.CylinderGeometry(0.1, 0.17, 0.26, 10), black, [0, 0.13, 0]);
  b.add("hat", new THREE.CylinderGeometry(0.175, 0.175, 0.05, 10), trim, [0, 0.03, 0]);
  b.joint("tip", "hat", 0, 0.25, 0);
  b.cone("tip", black, 0.1, 0.34, 8, [0, 0.16, 0]);
  for (const [n, s] of SIDES) {
    b.joint(`arm${n}`, "chest", s * 0.2, 0.38, 0);
    b.add(`arm${n}`, new THREE.CylinderGeometry(0.05, 0.06, 0.28, 6), dress, [0, -0.13, 0]);
    b.joint(`elbow${n}`, `arm${n}`, 0, -0.26, 0);
    b.add(`elbow${n}`, new THREE.CylinderGeometry(0.055, 0.1, 0.24, 6), dress, [0, -0.11, 0]);
    b.joint(`hand${n}`, `elbow${n}`, 0, -0.27, 0);
    b.box(`hand${n}`, skin, [0.07, 0.1, 0.07]);
    b.joint(`leg${n}`, "hips", s * 0.12, -0.08, -0.06);
    b.box(`leg${n}`, black, [0.09, 0.3, 0.09], [0, -0.14, 0]);
    b.joint(`knee${n}`, `leg${n}`, 0, -0.28, 0);
    b.box(`knee${n}`, black, [0.07, 0.28, 0.07], [0, -0.13, 0]);
    b.box(`knee${n}`, black, [0.08, 0.06, 0.2], [0, -0.28, -0.05]);
  }
  b.joint("fire", "handR", 0, -0.13, -0.03);
  b.add("fire", new THREE.IcosahedronGeometry(0.11, 1), glow("#d07bff"));
  return b.done();
}

function imp(): Model {
  // A small red demon with horns, bat wings and a tail, hovering, a ball of
  // fire in its hand.
  const b = new Builder();
  const skin = b.lambert("#e0452f");
  const dark = b.lambert("#7a1e16");
  b.joint("hips", "body", 0, -0.12, 0);
  b.box("hips", dark, [0.38, 0.2, 0.32], [0, -0.06, 0]);
  b.joint("chest", "body", 0, -0.14, 0);
  b.box("chest", skin, [0.5, 0.48, 0.38], [0, 0.18, 0]);
  b.box("chest", b.lambert("#ffb08a"), [0.33, 0.34, 0.04], [0, 0.13, -0.2]);
  b.joint("head", "chest", 0, 0.44, -0.02);
  b.box("head", skin, [0.46, 0.4, 0.42], [0, 0.19, 0]);
  b.eyes("head", glow("#ffd23a"), 0.07, 0.11, 0.25, -0.2);
  b.joint("jaw", "head", 0, 0.07, -0.06);
  b.box("jaw", dark, [0.32, 0.07, 0.2], [0, -0.03, -0.1]);
  for (const [n, s] of SIDES) {
    b.cone("head", dark, 0.06, 0.27, 4, [s * 0.16, 0.48, 0], [0, 0, -s * 0.4]);
    b.cone("head", skin, 0.06, 0.2, 4, [s * 0.29, 0.22, 0.03], [0, 0, -s * 1.75]); // ears
    b.joint(`arm${n}`, "chest", s * 0.29, 0.34, 0);
    b.box(`arm${n}`, skin, [0.11, 0.26, 0.11], [0, -0.1, 0]);
    b.joint(`elbow${n}`, `arm${n}`, 0, -0.22, 0);
    b.box(`elbow${n}`, skin, [0.09, 0.24, 0.09], [0, -0.1, 0]);
    b.joint(`hand${n}`, `elbow${n}`, 0, -0.23, 0);
    b.box(`hand${n}`, dark, [0.12, 0.1, 0.12]);
    b.joint(`leg${n}`, "hips", s * 0.12, -0.12, 0);
    b.box(`leg${n}`, skin, [0.13, 0.22, 0.13], [0, -0.08, 0]);
    b.joint(`knee${n}`, `leg${n}`, 0, -0.18, 0);
    b.box(`knee${n}`, dark, [0.1, 0.22, 0.1], [0, -0.09, 0]);
    b.box(`knee${n}`, dark, [0.12, 0.05, 0.17], [0, -0.2, -0.04]); // hooves
  }
  // Wings behind the shoulders: a bony spar with a sail hanging from it, in two halves.
  const sail = b.lambert("#5a1610", { side: THREE.DoubleSide });
  for (const [n, s] of SIDES) {
    b.joint(`wing${n}`, "chest", s * 0.16, 0.36, 0.2).scale.x = s;
    b.bone(`wing${n}`, dark, [0, 0, 0], [0.42, 0.2, 0.02], 0.035, 0.03, 5);
    b.add(`wing${n}`, sheet([[0, 0, 0], [0.42, 0.2, 0.02], [0.4, -0.22, 0.06], [0.06, -0.34, 0.04]]), sail);
    b.joint(`tip${n}`, `wing${n}`, 0.42, 0.2, 0.02);
    b.bone(`tip${n}`, dark, [0, 0, 0], [0.46, -0.02, 0], 0.03, 0.012, 5);
    b.add(`tip${n}`, sheet([[0, 0, 0], [0.46, -0.02, 0], [0.3, -0.28, 0.03], [-0.02, -0.42, 0.04]]), sail);
  }
  for (let i = 0; i < 3; i++) {
    b.joint(`tail${i + 1}`, i ? `tail${i}` : "hips", 0, i ? 0 : -0.06, i ? 0.22 : 0.14);
    b.box(`tail${i + 1}`, dark, [0.07 - i * 0.012, 0.07 - i * 0.012, 0.25], [0, 0, 0.11]);
  }
  b.cone("tail3", dark, 0.08, 0.16, 4, [0, 0, 0.29], [Math.PI / 2, 0, 0]);
  b.joint("fire", "handR", 0, -0.17, -0.02);
  b.add("fire", new THREE.IcosahedronGeometry(0.14, 1), glow("#ffb347"));
  return b.done();
}

// A flat piece of skin or cloth with these corners, in order around it.
function sheet(corners: [number, number, number][]): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (let i = 1; i < corners.length - 1; i++) for (const c of [corners[0], corners[i], corners[i + 1]]) points.push(new THREE.Vector3(...c));
  const g = new THREE.BufferGeometry().setFromPoints(points);
  g.computeVertexNormals();
  return g;
}

function dragon(): Model {
  // A red dragon in flight: a sleek body with gold belly plates, a curving
  // neck up to a wedge of a head (horns swept back, fire in its jaws), a long
  // tail with a spade tip, legs tucked up, and two big bat wings, bones and
  // stretched membrane.
  const b = new Builder();
  const red = b.lambert("#a8241c");
  const gold = b.lambert("#e0a040");
  const dark = b.lambert("#5a1410");
  const horn = b.lambert("#efe6cc");
  b.joint("chest", "body");
  b.add("chest", new THREE.SphereGeometry(0.6, 12, 10), red).scale.set(0.85, 0.7, 1.55);
  b.add("chest", new THREE.SphereGeometry(0.55, 12, 8), gold, [0, -0.14, -0.02]).scale.set(0.7, 0.5, 1.4);
  for (let i = 0; i < 6; i++) b.cone("chest", dark, 0.06, 0.22 - i * 0.02, 4, [0, 0.42 - i * 0.02, -0.55 + i * 0.25], [0.5, 0, 0]);
  // The neck: three joints, each the length of the piece before it.
  const NECK = [0.45, 0.41, 0.39];
  for (const [i, long] of NECK.entries()) {
    const name = `neck${i + 1}`;
    b.joint(name, i ? `neck${i}` : "chest", 0, i ? 0 : 0.12, i ? -NECK[i - 1] : -0.75);
    b.bone(name, red, [0, 0, 0.05], [0, 0, -long - 0.02], 0.27 - i * 0.04, 0.23 - i * 0.04);
    b.bone(name, gold, [0, -0.12, 0.02], [0, -0.11, -long - 0.01], 0.16 - i * 0.015, 0.145 - i * 0.015);
  }
  b.joint("head", "neck3", 0, 0, -NECK[2]);
  const head = b.joints.head;
  head.scale.setScalar(0.9);
  b.box("head", red, [0.38, 0.3, 0.42], [0, 0.05, -0.1]);
  b.box("head", red, [0.25, 0.18, 0.46], [0, 0, -0.5]);
  b.box("head", dark, [0.4, 0.06, 0.12], [0, 0.2, -0.22]);
  b.joint("jaw", "head", 0, -0.09, -0.16);
  b.box("jaw", gold, [0.26, 0.08, 0.5], [0, -0.05, -0.26]);
  for (const [, s] of SIDES) {
    b.cone("head", horn, 0.06, 0.55, 5, [s * 0.14, 0.26, 0.15], [2.2, 0, -s * 0.25]);
    b.cone("head", horn, 0.035, 0.22, 4, [s * 0.2, 0.1, 0.12], [2, 0, 0]);
    b.box("head", dark, [0.04, 0.04, 0.04], [s * 0.07, 0.07, -0.73]);
  }
  b.eyes("head", glow("#ffc93a"), 0.045, 0.15, 0.12, -0.28);
  b.joint("fire", "head", 0, -0.06, -0.72);
  b.add("fire", new THREE.IcosahedronGeometry(0.13, 1), glow("#ffb347"));
  const TAIL = [0.6, 0.55, 0.51, 0.47];
  for (const [i, long] of TAIL.entries()) {
    const name = `tail${i + 1}`;
    b.joint(name, i ? `tail${i}` : "chest", 0, 0, i ? TAIL[i - 1] : 0.82);
    b.bone(name, red, [0, 0, -0.04], [0, 0, long + 0.02], 0.26 - i * 0.055, 0.21 - i * 0.05);
  }
  b.add("tail4", new THREE.OctahedronGeometry(0.2), dark, [0, 0, 0.62]).scale.set(1, 0.25, 1.4);
  for (const [end, z, k] of [["F", -0.45, 0.8], ["B", 0.5, 1]] as const) {
    for (const [n, s] of SIDES) {
      b.joint(`leg${end}${n}`, "chest", s * 0.35, -0.25, z);
      b.box(`leg${end}${n}`, red, [0.18, 0.45 * k, 0.22], [0, -0.18 * k, 0]);
      b.joint(`knee${end}${n}`, `leg${end}${n}`, 0, -0.38 * k, 0);
      b.box(`knee${end}${n}`, dark, [0.13, 0.3 * k, 0.14], [0, -0.12 * k, 0]);
      b.box(`knee${end}${n}`, dark, [0.17, 0.07, 0.24], [0, -0.28 * k, -0.05]);
    }
  }
  // Wings: an arm (shoulder, elbow, wrist) with a sail to the body, and from
  // the wrist on, three fingers fanning back with a sail between them.
  const sail = b.lambert("#6e1a14", { side: THREE.DoubleSide });
  const E: [number, number, number] = [0.95, 0.3, 0.05];
  const W: [number, number, number] = [1.8, 0.42, -0.12];
  const fingers: [number, number, number][] = [[1.1, -0.27, 0.57], [0.65, -0.42, 1.27], [-0.15, -0.47, 1.67]]; // from the wrist
  const F2: [number, number, number] = [W[0] + fingers[2][0], W[1] + fingers[2][1], W[2] + fingers[2][2]];
  for (const [n, s] of SIDES) {
    const wing = `wing${n}`;
    const tip = `tip${n}`;
    b.joint(wing, "chest", s * 0.38, 0.3, -0.35).scale.x = s; // the left one is the right one, mirrored
    b.bone(wing, dark, [0, 0, 0], E, 0.08, 0.07);
    b.bone(wing, dark, E, W, 0.07, 0.05);
    b.add(wing, sheet([E, W, F2, [0.15, -0.05, 1.05], [0, 0, 0]]), sail);
    b.joint(tip, wing, ...W);
    for (const f of fingers) b.bone(tip, dark, [0, 0, 0], f, 0.04, 0.02);
    b.cone(tip, horn, 0.04, 0.16, 4, [0, 0.08, -0.05]);
    b.add(tip, sheet([[0, 0, 0], ...fingers]), sail);
  }
  return b.done();
}

// tint: a Druid's beast takes on a color.
export function buildMonster(kind: MonsterKind, tint?: THREE.Color): Model {
  const model = shape(kind);
  if (tint) for (const m of model.mats) m.color.lerp(tint, 0.65);
  return fuseModel(model);
}

function shape(kind: MonsterKind): Model {
  switch (kind) {
    case "slime":
      return slime();
    case "wolf":
      return wolf();
    case "skeleton":
      return skeleton();
    case "zombie":
      return zombie();
    case "witch":
      return witch();
    case "imp":
      return imp();
    case "dragon":
      return dragon();
    case "golem":
      return golemModel(new Builder(), 1, 1, { stone: "#7d7890", dark: "#5a5568" }, glow("#ffb347"));
  }
}
