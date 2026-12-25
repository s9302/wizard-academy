// The skeleton everyone has (players, bots, students): a tree of joints, each
// a plain Object3D that whatever hangs off it moves with.
//
//   body            the middle of you (the group's origin)
//     hips          legs and skirts turn with these
//       legL  kneeL  footL      (and R; footL is the ankle)
//     chest         bends and twists at the waist
//       head
//       armL  elbowL  handL     (and R; handL is the palm)
//
// Standing straight, everyone faces -z with their arms and legs hanging down
// along -y. Turning a joint about x by a positive angle swings the limb below
// it forward, and tips a body back.
//
// Game-dev note on inverse kinematics (reach, below): walking looks wrong if
// feet slide. So instead of swinging the hips and seeing where the feet end
// up, the motion code decides where a foot should be, on the ground, and this
// works out the bend of the hip and the knee that puts it there. Two bones and
// a target make a triangle, so it's the law of cosines.

import * as THREE from "three";

export type Joints = {
  body: THREE.Group;
  hips: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  elbowL: THREE.Group;
  handL: THREE.Group;
  armR: THREE.Group;
  elbowR: THREE.Group;
  handR: THREE.Group;
  legL: THREE.Group;
  kneeL: THREE.Group;
  footL: THREE.Group;
  legR: THREE.Group;
  kneeR: THREE.Group;
  footR: THREE.Group;
};

// Where each joint sits on the one above it (R sides; L is the mirror image), in meters.
export const HIPS_Y = -0.02;
export const HEAD_Y = 0.71;
export const HIP_X = 0.1;
export const SHOULDER_X = 0.205;
export const SHOULDER_Y = 0.46;
export const THIGH = 0.43; // hip to knee
export const SHIN = 0.39; // knee to ankle
export const SOLE = 0.08; // ankle to the ground
export const UPPER_ARM = 0.3;
export const FOREARM = 0.31;

const joint = (parent: THREE.Object3D, name: string, x: number, y: number, z: number): THREE.Group => {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};

// shoulders: how far each is from the middle (monsters are broader).
export function makeJoints(shoulders = SHOULDER_X): Joints {
  const body = new THREE.Group();
  body.name = "body";
  body.rotation.order = "YXZ";
  const hips = joint(body, "hips", 0, HIPS_Y, 0);
  hips.rotation.order = "YXZ";
  const chest = joint(body, "chest", 0, 0, 0);
  chest.rotation.order = "YXZ";
  const head = joint(chest, "head", 0, HEAD_Y, 0);
  head.rotation.order = "YXZ";
  const arm = (side: number, s: "L" | "R") => {
    const shoulder = joint(chest, `arm${s}`, side * shoulders, SHOULDER_Y, 0);
    shoulder.rotation.order = "YXZ"; // raise (x), then sweep sideways (y): a sword's slash
    const elbow = joint(shoulder, `elbow${s}`, 0, -UPPER_ARM, 0);
    const hand = joint(elbow, `hand${s}`, 0, -FOREARM, 0);
    return [shoulder, elbow, hand] as const;
  };
  const leg = (side: number, s: "L" | "R") => {
    const hip = joint(hips, `leg${s}`, side * HIP_X, 0, 0);
    const knee = joint(hip, `knee${s}`, 0, -THIGH, 0);
    const foot = joint(knee, `foot${s}`, 0, -SHIN, 0);
    return [hip, knee, foot] as const;
  };
  const [armL, elbowL, handL] = arm(-1, "L");
  const [armR, elbowR, handR] = arm(1, "R");
  const [legL, kneeL, footL] = leg(-1, "L");
  const [legR, kneeR, footR] = leg(1, "R");
  return { body, hips, chest, head, armL, elbowL, handL, armR, elbowR, handR, legL, kneeL, footL, legR, kneeR, footR };
}

// The hinge for an arm reaching `to` with its elbow out this way.
export function elbowHinge(to: THREE.Vector3, elbow: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  return out.crossVectors(elbow, to).normalize();
}

const SOFT = 0.04;
const X_AXIS = new THREE.Vector3(1, 0, 0);
const x = new THREE.Vector3();
const y = new THREE.Vector3();
const z = new THREE.Vector3();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const clamp1 = (n: number) => Math.max(-1, Math.min(1, n));

// Bend a limb so its end lands on `to`: measured from the upper joint, in its
// parent's space. It bends like a hinge; `hinge` is the line it turns around,
// pointing right. knee: true bends forward in the middle (a leg), false
// backward (an arm).
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, to: THREE.Vector3, hinge: THREE.Vector3, l1: number, l2: number, knee: boolean): void {
  const long = l1 + l2;
  let d = Math.min(long - 0.002, to.length());
  // A knee snaps straight in an instant at the very end of its reach. So a leg
  // never quite gets there: the last bit goes slower and slower.
  const soft = long * SOFT;
  if (knee && d > long - soft) d = long - soft * Math.exp(-(to.length() - long + soft) / soft);
  d = Math.max(Math.abs(l1 - l2) + 0.03, d);
  y.copy(to).normalize().negate();
  x.copy(hinge).addScaledVector(y, -hinge.dot(y));
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0).addScaledVector(y, -y.x);
  x.normalize();
  z.crossVectors(x, y);
  upper.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z));
  const a = Math.acos(clamp1((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const b = Math.PI - Math.acos(clamp1((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)));
  const way = knee ? 1 : -1;
  upper.quaternion.multiply(q.setFromAxisAngle(X_AXIS, way * a));
  lower.quaternion.setFromAxisAngle(X_AXIS, -way * b);
}
