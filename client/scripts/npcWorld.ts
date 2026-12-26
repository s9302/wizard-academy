// The academy as the castle's people find it: everything solid in the game's
// own physics, with every barrier up and every secret door shut.
// Used by npc-ways.ts and npc-check.ts.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { academy } from "../../shared/src/levels/academy.ts";
import { addBed } from "../src/levels/landforms.ts";

await RAPIER.init();

export function castleWorld(): RAPIER.World {
  const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  const solid = (pos: number[], size: number[], rot: [number, number, number] = [0, 0, 0]) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(pos[0], pos[1], pos[2]).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  };
  for (const b of academy.boxes) solid(b.pos, b.size, b.rot);
  // (But for the gargoyle, who knows the Headmaster when he sees him.)
  for (const d of academy.doors!) if (d.id !== "gargoyle") solid([d.pos[0], d.pos[1] + d.size[1] / 2, d.pos[2]], d.size, [0, d.yaw, 0]);
  addBed(world, academy);
  world.step();
  return world;
}
