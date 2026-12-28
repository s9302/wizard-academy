// The battle royale's storm: a tall wall of clouds around the safe circle, and
// a white ring on the ground showing where the next circle will be.

import * as THREE from "three";
import { stormCircle } from "../../../shared/src/combat.ts";
import type { Level } from "../../../shared/src/levels/types.ts";
import type { ZoneState } from "../../../shared/src/protocol.ts";
import { magic, type MagicMesh, place } from "../graphics/magic.ts";

const WALL_HEIGHT = 40;

export class Storm {
  private zone: ZoneState | null = null;
  private wall: MagicMesh;
  private next: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

  constructor(scene: THREE.Scene) {
    this.wall = magic("storm", { color: "#8a4bff", size: 1, height: WALL_HEIGHT });
    this.next = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1, 96),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }),
    );
    this.next.rotation.x = -Math.PI / 2;
    this.next.position.y = 0.08;
    this.wall.visible = this.next.visible = false;
    scene.add(this.wall, this.next);
  }

  set(zone: ZoneState | null): void {
    this.zone = zone;
  }

  // Over a map in the air, it reaches from the clouds to as high as you can fly.
  private foot = -2;
  private tall = WALL_HEIGHT;
  setLevel(level: Level): void {
    const { air } = level;
    this.foot = air ? air.low - 6 : -2;
    this.tall = air ? air.top + 12 - this.foot : WALL_HEIGHT;
    this.wall.material.uniforms.size.value.y = this.tall;
    this.next.position.y = air ? (air.low + air.top) / 2 : 0.08;
  }

  // The safe circle right now, or null if there's no storm.
  circle(now: number): [number, number, number] | null {
    return this.zone ? stormCircle(this.zone, now) : null;
  }

  // The circle it's closing into (radius 0: a point, at the very end), or null
  // if it won't get any smaller.
  closingInto(now: number): [number, number, number] | null {
    const c = this.circle(now);
    return c && this.zone && this.zone.to[2] < c[2] - 0.1 ? this.zone.to : null;
  }

  // Damage per second outside the circle, this stage.
  get dps(): number {
    return this.zone?.dps ?? 0;
  }

  // What the storm is doing and how long until that changes.
  timing(now: number): { phase: "hold" | "shrink" | "final"; msLeft: number } | null {
    const z = this.zone;
    if (!z) return null;
    if (z.endsAt <= z.shrinkAt && now >= z.endsAt) return { phase: "final", msLeft: 0 };
    if (now < z.shrinkAt) return { phase: "hold", msLeft: z.shrinkAt - now };
    return { phase: "shrink", msLeft: Math.max(0, z.endsAt - now) };
  }

  update(now: number): void {
    const c = this.circle(now);
    this.wall.visible = !!c;
    this.next.visible = (this.closingInto(now)?.[2] ?? 0) > 0;
    if (!c || !this.zone) return;
    const r = Math.max(c[2], 0.05);
    this.wall.position.set(c[0], this.foot, c[1]);
    this.wall.scale.set(r, this.tall, r);
    place(this.wall);
    const [nx, nz, nr] = this.zone.to;
    this.next.position.x = nx;
    this.next.position.z = nz;
    this.next.scale.set(nr, nr, 1);
  }
}
