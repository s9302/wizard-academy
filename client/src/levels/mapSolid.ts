// Makes a map that isn't built of blocks solid (shared/src/levels/solidMap.ts).

import RAPIER from "@dimforge/rapier3d-compat";
import { STOPS_PEOPLE, type SolidMap } from "../../../shared/src/levels/solidMap.ts";

// A map of other shapes (solidMap.ts): each convex solid, and the land.
export function addMap(world: RAPIER.World, map: SolidMap): void {
  const { corners, cornerAt, planes, planeAt, bounds } = map;
  for (let h = 0; h < map.hulls; h++) {
    if (!(map.flags[h] & STOPS_PEOPLE)) continue;
    // Most are plain upright blocks, which are quicker.
    let block = planeAt[h + 1] - planeAt[h] === 6;
    for (let p = planeAt[h]; block && p < planeAt[h + 1]; p++) block = Math.max(Math.abs(planes[p * 4]), Math.abs(planes[p * 4 + 1]), Math.abs(planes[p * 4 + 2])) > 0.99999;
    if (block) {
      const [x0, y0, z0, x1, y1, z1] = bounds.subarray(h * 6, h * 6 + 6);
      world.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
      continue;
    }
    const shape = RAPIER.ColliderDesc.convexHull(Float32Array.from(corners.subarray(cornerAt[h] * 3, cornerAt[h + 1] * 3), (v) => v / 200));
    if (shape) world.createCollider(shape);
  }
  const land: number[] = [];
  for (let t = 0; t < map.triFlags.length; t++) if (map.triFlags[t] & STOPS_PEOPLE) land.push(map.tris[t * 3], map.tris[t * 3 + 1], map.tris[t * 3 + 2]);
  // (Solid from both sides: with FIX_INTERNAL_EDGES it'd be from one, and its triangles
  // face any way, so you'd get stuck on gentle slopes.)
  if (land.length) world.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(map.points, (v) => v / 200), new Uint32Array(land)));
}
