// Knocked out: anyone with a person's skeleton crumples, falls, lies there a
// moment, and sinks into the ground.

import * as THREE from "three";
import { smooth } from "./ease.ts";
import type { Joints } from "./rig.ts";

const BUCKLE_MS = 260; // the knees give,
const DIE_MS = 760; // then over they go
const SINK_START_MS = 1500; // lying there, then sinking away
const SINK_MS = 900;
export const DEATH_SHOW_MS = SINK_START_MS + SINK_MS;

// The pose they're in, for the fall to start from: every joint, then where the
// body is.
export function poseOf(rig: Joints): THREE.Quaternion[] {
  return [...Object.values(rig).map((o) => o.quaternion.clone()), new THREE.Quaternion(...rig.body.position.toArray())];
}

// The fall: the knees buckle, the body tips over about the feet, bounces a
// little, and goes limp.
export function fallDown(rig: Joints, ms: number, forward: boolean, from: THREE.Quaternion[]): void {
  const buckle = smooth(Math.min(1, ms / BUCKLE_MS));
  const over = Math.max(0, Math.min(1, (ms - BUCKLE_MS * 0.55) / (DIE_MS - BUCKLE_MS * 0.55)));
  let tip = over * over; // speeds up as it goes
  if (over >= 1) tip = 1 - 0.05 * Math.sin(Math.min(1, (ms - DIE_MS) / 220) * Math.PI);
  const sink = Math.max(0, Math.min(1, (ms - SINK_START_MS) / SINK_MS));
  const way = forward ? -1 : 1;
  const angle = tip * (Math.PI / 2) * 0.97;
  const tall = 0.9 - 0.36 * buckle * (1 - tip); // the middle, above the feet
  rig.body.rotation.set(way * angle, 0, 0.1 * buckle);
  rig.body.position.set(0, Math.max(-0.9 + 0.14, tall * Math.cos(angle) - 0.9 + 0.12 * tip) - sink * 0.6, way * tall * Math.sin(angle));
  const limp = buckle * (1 - 0.7 * tip);
  rig.hips.rotation.set(0, 0, 0);
  rig.chest.rotation.set(-0.5 * limp + 0.1 * tip * way, 0.15 * tip, 0.08 * buckle);
  rig.head.rotation.set(-0.4 * limp + 0.25 * way * tip, 0.35 * tip, 0.12 * tip);
  // Thighs forward and shins back while they fold, straightening out on the
  // ground (nothing may bend down into it).
  const flat = tip * tip * tip;
  for (const [hip, knee, foot, more] of [[rig.legL, rig.kneeL, rig.footL, 1], [rig.legR, rig.kneeR, rig.footR, 0.7]] as const) {
    hip.rotation.set((0.95 * limp * more) * (1 - flat) + (forward ? 0 : 0.16 * more) * flat, 0, (more === 1 ? -0.14 : 0.1) * tip);
    knee.rotation.set(-1.75 * limp * more * (1 - flat) - (forward ? 0.12 : 0.34) * more * flat, 0, 0);
    foot.rotation.set(0.8 * limp * more * (1 - flat) - (forward ? 1.2 : 0.35) * flat, 0, 0);
  }
  // Arms flung out (or reaching to break the fall), then limp at the sides.
  const fling = Math.sin(Math.min(1, over) * Math.PI) * (forward ? 1.3 : 0.8);
  rig.armL.rotation.set(0.25 * limp * (1 - flat) - way * fling, 0, -0.2 * buckle - 0.7 * tip);
  rig.armR.rotation.set(0.15 * limp * (1 - flat) - way * fling, 0, 0.2 * buckle + 1 * tip);
  rig.elbowL.rotation.set(0.6 * limp * (1 - flat) + 0.12 * flat, 0, 0);
  rig.elbowR.rotation.set(0.7 * limp * (1 - flat) + 0.08 * flat, 0, 0);
  const mixed = smooth(Math.min(1, ms / 220));
  if (mixed >= 1) return;
  for (const [i, o] of Object.values(rig).entries()) o.quaternion.slerpQuaternions(from[i], tmpQ.copy(o.quaternion), mixed);
  const at = from[from.length - 1];
  rig.body.position.lerp(tmpV.set(at.x, at.y, at.z), 1 - mixed);
}
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
