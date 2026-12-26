// The Grand Staircase's flights: they swing round every so often, and carry
// you along if you're on them.
//
// Game-dev notes:
// - Where a flight is follows from the server's clock alone (shared
//   movingStairs.ts), so nothing about it is ever sent, and everyone sees the
//   same.
// - The physics engine moves your capsule along walls and floors, but it
//   doesn't know about floors that move. So before each physics step this turns
//   the flights a little, and turns you round their pivots by just as much.
// - You also turn with a flight you stand on, like on a real one. That's done
//   per frame, not per physics step, so it's as smooth as the picture.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { FLIGHT, stairHeight, stairMoving, stairYaw } from "../../../shared/src/levels/movingStairs.ts";
import type { MovingStair } from "../../../shared/src/levels/types.ts";
import type { PlayerController } from "../PlayerController.ts";

const FEET = 0.9; // from the middle of you to your feet
const REACH = 0.35; // how wide you are, from your middle

type Piece = { collider: RAPIER.Collider; at: [number, number, number]; tilt: number };
type Flight = { def: MovingStair; pieces: Piece[]; yaw: number; before: number; shown: number; moving: boolean; mesh: THREE.Object3D | null };

// The blocks a flight is made of, in its own terms: x across, y up, z along
// the way it climbs. (tilt: leaning back round x, for its banisters.)
export function flightBlocks(s: MovingStair): { at: [number, number, number]; size: [number, number, number]; tilt: number }[] {
  const F = FLIGHT;
  const out: { at: [number, number, number]; size: [number, number, number]; tilt: number }[] = [];
  const run = s.reach - F.end - F.start;
  const tread = run / F.steps;
  const wide = 2 * (F.half + F.rail);
  for (let i = 0; i < F.steps; i++) {
    const top = (s.rise * (i + 1)) / F.steps;
    const thick = Math.min(F.thick, top);
    out.push({ at: [0, top - thick / 2, F.start + (i + 0.5) * tread], size: [wide, thick, tread + 0.01], tilt: 0 });
  }
  out.push({ at: [0, s.rise - F.thick / 2, s.reach - F.end / 2], size: [wide, F.thick, F.end], tilt: 0 });
  const slope = Math.atan2(s.rise, run);
  for (const side of [-1, 1]) {
    const x = side * (F.half + F.rail / 2);
    out.push({ at: [x, s.rise / 2 + F.high / 2, F.start + run / 2], size: [F.rail, F.high * Math.cos(slope), Math.hypot(run, s.rise)], tilt: -slope });
    out.push({ at: [x, s.rise + F.high / 2, s.reach - F.end / 2], size: [F.rail, F.high, F.end], tilt: 0 });
  }
  return out;
}

export class MovingStairs {
  private flights: Flight[];
  private riding: Flight | null = null;
  // A flight has just started to move (for its rumble): where.
  onStart: (at: [number, number, number]) => void = () => {};

  // draw: makes what you see of a flight (nothing, in the tests).
  constructor(world: RAPIER.World, stairs: MovingStair[], time: number, draw: (s: MovingStair) => THREE.Object3D | null = () => null) {
    this.flights = stairs.map((def) => {
      const pieces = flightBlocks(def).map(({ at, size, tilt }) => ({ at, tilt, collider: world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)) }));
      const yaw = stairYaw(def, time);
      const f: Flight = { def, pieces, yaw, before: yaw, shown: yaw, moving: stairMoving(def, time), mesh: draw(def) };
      f.mesh?.position.set(...def.pos);
      this.place(f);
      this.show(f, yaw);
      return f;
    });
  }

  private turn = new THREE.Quaternion();
  private lean = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private across = new THREE.Vector3(1, 0, 0);
  private at = new THREE.Vector3();
  private place(f: Flight): void {
    this.turn.setFromAxisAngle(this.up, f.yaw);
    for (const p of f.pieces) {
      this.at.set(...p.at).applyQuaternion(this.turn);
      p.collider.setTranslation({ x: f.def.pos[0] + this.at.x, y: f.def.pos[1] + this.at.y, z: f.def.pos[2] + this.at.z });
      p.collider.setRotation(this.lean.setFromAxisAngle(this.across, p.tilt).premultiply(this.turn));
    }
  }
  private show(f: Flight, yaw: number): void {
    f.shown = yaw;
    if (f.mesh) f.mesh.rotation.y = yaw;
  }

  // Before each physics step: turn the flights to where they are at `time`
  // (the server's clock, ms), and whoever is on one along with it.
  step(time: number, player: PlayerController): void {
    this.riding = null;
    for (const f of this.flights) {
      const yaw = stairYaw(f.def, time);
      const by = yaw - f.yaw;
      const moving = stairMoving(f.def, time);
      if (moving && !f.moving) this.onStart([f.def.pos[0] + Math.sin(f.yaw) * 6, f.def.pos[1] + 3, f.def.pos[2] + Math.cos(f.yaw) * 6]);
      f.moving = moving;
      f.before = f.yaw;
      const on = this.touching(f, player);
      if (by !== 0) {
        f.yaw = yaw;
        this.place(f);
        if (on) {
          const x = player.position.x - f.def.pos[0];
          const z = player.position.z - f.def.pos[2];
          const [c, s] = [Math.cos(by), Math.sin(by)];
          player.carry(x * c + z * s - x, z * c - x * s - z);
        }
      }
      if (on === "riding") this.riding = f;
    }
  }

  // Is the player on this flight, or in its way?
  private touching(f: Flight, player: PlayerController): "riding" | "pushed" | null {
    const p = player.position;
    const reach = REACH * player.size;
    const [x, z] = [p.x - f.def.pos[0], p.z - f.def.pos[2]];
    const [c, s] = [Math.cos(f.yaw), Math.sin(f.yaw)];
    const along = x * s + z * c;
    const side = Math.abs(x * c - z * s);
    if (along < FLIGHT.start - reach || along > f.def.reach + reach || side > FLIGHT.half + FLIGHT.rail + reach) return null;
    const feet = p.y - FEET - f.def.pos[1];
    const floor = stairHeight(f.def, along);
    // Standing on it, or jumping about on it.
    if (along > FLIGHT.start - 0.1 && along < f.def.reach + 0.05 && side < FLIGHT.half + FLIGHT.rail && feet > floor - 0.45 && feet < floor + (player.isGrounded ? 0.6 : 3)) return player.broom || player.flying ? null : "riding";
    if (feet + 2 * FEET * player.size < floor - FLIGHT.thick || feet > floor + FLIGHT.high) return null; // under it, or over it
    if (feet < floor - 0.1) return "pushed"; // its side or its underside runs into you
    return Math.abs(side - FLIGHT.half - FLIGHT.rail / 2) < reach + FLIGHT.rail / 2 && along < f.def.reach - 0.2 ? "pushed" : null; // a banister does
  }

  // Each frame, part-way (alpha) between the last two physics steps: draws the
  // flights there. Returns how far you turned along with the one you're on.
  frame(alpha: number): number {
    let turned = 0;
    for (const f of this.flights) {
      const yaw = f.before + (f.yaw - f.before) * alpha;
      if (f === this.riding) turned = yaw - f.shown;
      if (yaw !== f.shown) this.show(f, yaw);
    }
    return turned;
  }
}
