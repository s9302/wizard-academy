// The academy's secret doors: bookcases, paintings and walls that move aside,
// and the one the bronze eagle guards. Which of them are open is up to the
// server (server/src/rooms/DoorKeeper.ts), so everyone sees the same; this
// moves them, and lets you through while they're open.
//
// What they look like is in doorLooks.ts.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { atDoor, type Door } from "../../../shared/src/levels/types.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";

const OPENING = { swing: 1.1, slide: 1.7 }; // seconds
const LETS_THROUGH = 0.3; // this far open, you can walk through
const FEET = 0.9;
const WIDE = 0.35; // you, from your middle

type Live = {
  def: Door;
  collider: RAPIER.Collider;
  moving: THREE.Object3D | null; // what turns or slides
  until: number; // open until then (server clock, ms)
  open: number; // 0 shut .. 1 open
};

const ease = (t: number) => t * t * (3 - 2 * t);

export class Doors {
  private doors: Live[];
  // One starts to open or shut (for its creak).
  onMove: (door: Door, opening: boolean) => void = () => {};

  // draw: makes what you see of a door, and returns the part that moves
  // (nothing, in the tests).
  constructor(world: RAPIER.World, doors: Door[], draw: (d: Door) => THREE.Object3D | null = () => null) {
    this.doors = doors.map((def) => {
      const [w, h, thick] = def.size;
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), def.yaw);
      const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, thick / 2).setTranslation(def.pos[0], def.pos[1] + h / 2, def.pos[2]).setRotation(turn));
      return { def, collider, moving: draw(def), until: 0, open: 0 };
    });
  }

  // The server says one opened (or shut).
  set(id: string, until: number): Door | null {
    const d = this.doors.find((x) => x.def.id === id);
    if (!d) return null;
    d.until = until;
    return d.def;
  }

  isOpen(id: string): boolean {
    return (this.doors.find((x) => x.def.id === id)?.open ?? 0) > LETS_THROUGH;
  }

  // Has someone just got it open? (It may still be on its way.)
  isCalled(id: string, now: number): boolean {
    return (this.doors.find((x) => x.def.id === id)?.until ?? 0) > now || this.isOpen(id);
  }

  // The door you could use from here, and from which side.
  near(p: Vec3): { door: Door; side: "front" | "back" } | null {
    for (const d of this.doors) {
      if (d.open > 0.5) continue; // (it's open already)
      const side = atDoor(p, d.def);
      if (side && (side === "back" || d.def.ask.front)) return { door: d.def, side };
    }
    return null;
  }

  // Each frame. now: the server's clock. size: how big you are.
  update(dt: number, now: number, you: Vec3, size = 1): void {
    for (const d of this.doors) {
      const slides = "slide" in d.def.move;
      // It never shuts on you.
      const want = d.until > now || (d.open > 0 && this.inWay(d.def, you, size));
      if (want ? d.open === 1 : d.open === 0) continue;
      if (want ? d.open === 0 : d.open === 1) this.onMove(d.def, want);
      const step = dt / (slides ? OPENING.slide : OPENING.swing);
      d.open = Math.max(0, Math.min(1, d.open + (want ? step : -step)));
      d.collider.setEnabled(d.open < LETS_THROUGH);
      if (d.moving) pose(d.def, d.moving, ease(d.open));
    }
  }

  private inWay(d: Door, p: Vec3, size: number): boolean {
    const wide = WIDE * size;
    const [c, s] = [Math.cos(d.yaw), Math.sin(d.yaw)];
    const [x, z] = [p[0] - d.pos[0], p[2] - d.pos[2]];
    const feet = p[1] - FEET - d.pos[1];
    return Math.abs(x * c - z * s) < d.size[0] / 2 + wide && Math.abs(x * s + z * c) < d.size[2] / 2 + wide + 0.1 && feet < d.size[1] && feet > -2 * FEET * size;
  }
}

// Puts the moving part where it belongs, k of the way open. (Its own frame: x to
// the right as you look at the door's front, y up, z toward you.)
export function pose(d: Door, moving: THREE.Object3D, k: number): void {
  if ("parts" in d.look) {
    for (const [i, { at, move }] of d.look.parts.entries()) moving.children[i]?.position.set(at[0] + move[0] * k, at[1] + move[1] * k, at[2] + move[2] * k);
  } else if ("slide" in d.move) moving.position.set(...d.move.slide).multiplyScalar(k);
  else moving.rotation.y = d.move.turn * k * (d.move.hinge === "left" ? -1 : 1);
}
