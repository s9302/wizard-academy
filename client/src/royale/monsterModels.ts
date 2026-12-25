// The monsters' bodies: models/monsters.py, on the joints that motion/beasts.ts,
// giants.ts and fliers.ts turn. Heights are from the middle of the monster
// (MONSTERS[kind].height above the floor); the front is -z.

import * as THREE from "three";
import type { MonsterKind } from "../../../shared/src/monsters.ts";
import { type Beast, beast } from "../graphics/beast.ts";

// tint: a Druid's beast takes on a color.
export function buildMonster(kind: MonsterKind, tint?: THREE.Color): Beast {
  const m = beast(kind, tint);
  if (kind === "slime") m.joints.bones.rotation.set(0.35, 0.4, 0.5); // (what's in it lies any old way)
  if (kind !== "skeleton" && kind !== "zombie") return m;
  // A skeleton or a zombie has a person's joints, and its middle is a little
  // higher than a person's.
  const body = new THREE.Group();
  body.position.y = -0.04;
  body.add(m.joints.body);
  const holder = new THREE.Group();
  holder.add(body);
  return { ...m, body: holder };
}
