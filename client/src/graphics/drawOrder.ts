// Which solid things get drawn first: walls, nearest ones before those
// behind them, then everything else, and the sky last of all.
//
// Game-dev note: before the graphics card works out the color of a pixel, it
// checks whether something nearer has been drawn there already, and if so
// skips it. So drawing near things first saves painting what they'll cover.
// three.js does sort by distance, but by each object's own origin, and
// everything merged into blocks (staticBatch.ts) shares one: the middle of
// the map.

import type * as THREE from "three";

type Item = {
  id: number;
  object: THREE.Object3D;
  material: { id: number };
  materialVariant: number;
  groupOrder: number;
  renderOrder: number;
  z: number;
};

// The renderOrder of the sky: it fills in whatever is still empty.
export const SKY_LAST = 90;

// For renderer.setOpaqueSort(). userData.away: meters from you, for walls.
export function nearestFirst(a: Item, b: Item): number {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  const awayA = a.object.userData.away as number | undefined;
  const awayB = b.object.userData.away as number | undefined;
  if (awayA !== undefined && awayB !== undefined) return awayA - awayB || a.id - b.id;
  if (awayA !== undefined) return -1;
  if (awayB !== undefined) return 1;
  // The rest as three.js does it: things drawn the same way together.
  return a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
}
