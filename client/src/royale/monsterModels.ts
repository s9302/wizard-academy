// The monsters' bodies: models/monsters.py, on the joints that motion/beasts.ts,
// giants.ts and fliers.ts turn. Heights are from the middle of the monster
// (MONSTERS[kind].height above the floor); the front is -z.

import * as THREE from "three";
import { type MonsterKind, MONSTERS } from "../../../shared/src/monsters.ts";
import { CHESSMEN, type Chessman, rideHeight } from "../../../shared/src/monsters.ts";
import { type Beast, beast, thing } from "../graphics/beast.ts";

// A chessman: the big ones from under the trapdoor, in ivory. (Those stand on
// y = 0 and look the other way.)
const IVORY = "#efe4c8";
function chessman(kind: Chessman): Beast {
  const piece = thing(`chess${kind[0].toUpperCase()}${kind.slice(1)}`, { accent: IVORY });
  piece.rotation.y = Math.PI;
  piece.position.y = -rideHeight(MONSTERS[kind]);
  const body = new THREE.Group();
  body.add(piece);
  const mats = piece.children.map((c) => (c as THREE.Mesh).material as THREE.MeshLambertMaterial);
  return { body, joints: { body }, mats };
}

// tint: a Druid's beast takes on a color.
export function buildMonster(kind: MonsterKind, tint?: THREE.Color): Beast {
  if ((CHESSMEN as MonsterKind[]).includes(kind)) return chessman(kind as Chessman);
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
