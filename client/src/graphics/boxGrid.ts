// Finds the level's blocks around a point quickly, by cutting the level into
// 4 m columns: building a level asks "is something here?" many thousands of
// times.

import * as THREE from "three";
import type { Box } from "../../../shared/src/levels/types.ts";

const SIZE = 4;
const key = (i: number, k: number): number => (i + 512) * 1024 + (k + 512);

export class BoxGrid {
  private grid = new Map<number, Box[]>();
  private turned = new Map<Box, THREE.Quaternion>(); // world -> the box's own frame
  private v = new THREE.Vector3();

  constructor(boxes: Box[]) {
    for (const b of boxes) {
      let [hx, hz] = [b.size[0] / 2, b.size[2] / 2];
      if (b.rot) {
        this.turned.set(b, new THREE.Quaternion().setFromEuler(new THREE.Euler(...b.rot)).invert());
        hx = hz = Math.hypot(...b.size) / 2;
      }
      for (let i = Math.floor((b.pos[0] - hx) / SIZE); i <= Math.floor((b.pos[0] + hx) / SIZE); i++) {
        for (let k = Math.floor((b.pos[2] - hz) / SIZE); k <= Math.floor((b.pos[2] + hz) / SIZE); k++) {
          const list = this.grid.get(key(i, k));
          if (list) list.push(b);
          else this.grid.set(key(i, k), [b]);
        }
      }
    }
  }

  // Blocks that might be over or under (x, z).
  at(x: number, z: number): Box[] {
    return this.grid.get(key(Math.floor(x / SIZE), Math.floor(z / SIZE))) ?? [];
  }

  // Is the point inside this block (made `grow` meters bigger all around)?
  contains(b: Box, x: number, y: number, z: number, grow = 0): boolean {
    const q = this.turned.get(b);
    let [dx, dy, dz] = [x - b.pos[0], y - b.pos[1], z - b.pos[2]];
    if (q) {
      this.v.set(dx, dy, dz).applyQuaternion(q);
      [dx, dy, dz] = [this.v.x, this.v.y, this.v.z];
    }
    return Math.abs(dx) <= b.size[0] / 2 + grow && Math.abs(dy) <= b.size[1] / 2 + grow && Math.abs(dz) <= b.size[2] / 2 + grow;
  }

  // Is the point inside any block but this one?
  covered(self: Box | null, x: number, y: number, z: number, grow = 0): boolean {
    for (const b of this.at(x, z)) if (b !== self && this.contains(b, x, y, z, grow)) return true;
    return false;
  }
}
