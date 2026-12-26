// Draws Rogue copies (Mirror Images): each one is a full avatar of the Rogue
// who made it, name tag and all, running where the server says it is.

import * as THREE from "three";
import { CREATURE_DELAY_MS } from "../../../shared/src/constants.ts";
import { segmentHitsPlayer } from "../../../shared/src/levels/geometry.ts";
import type { DecoyState } from "../../../shared/src/protocol.ts";
import { animateAvatar, disposeAvatar, setAvatarHealth } from "../Avatar.ts";
import { blink } from "../graphics/effects.ts";
import { Track } from "../motion/Track.ts";
import type { ServerClock } from "../ServerClock.ts";

type View = { owner: number; avatar: THREE.Group; track: Track<null> };

export class Decoys {
  private scene: THREE.Scene;
  private clock: ServerClock;
  private makeAvatar: (owner: number) => THREE.Group | null;
  private healthOf: (owner: number) => { hp: number; shield: number }; // fractions 0..1
  private views = new Map<number, View>();

  constructor(scene: THREE.Scene, clock: ServerClock, makeAvatar: (owner: number) => THREE.Group | null, healthOf: (owner: number) => { hp: number; shield: number }) {
    this.scene = scene;
    this.clock = clock;
    this.makeAvatar = makeAvatar;
    this.healthOf = healthOf;
  }

  // The owner's health changed: their copies' bars match (so they don't give themselves away).
  setHealth(owner: number, hp: number, shield: number): void {
    for (const v of this.views.values()) if (v.owner === owner) setAvatarHealth(v.avatar, hp, shield);
  }

  // time: when they were there (server clock).
  set(list: DecoyState[], time: number): void {
    const seen = new Set<number>();
    for (const d of list) {
      seen.add(d.id);
      let v = this.views.get(d.id);
      if (!v) {
        const avatar = this.makeAvatar(d.owner);
        if (!avatar) continue;
        avatar.position.set(...d.p);
        const h = this.healthOf(d.owner);
        setAvatarHealth(avatar, h.hp, h.shield);
        this.scene.add(avatar);
        v = { owner: d.owner, avatar, track: new Track() };
        this.views.set(d.id, v);
      }
      v.track.push(time, d.p, d.ry, null);
    }
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      blink(v.avatar.position.toArray());
      this.scene.remove(v.avatar);
      disposeAvatar(v.avatar);
      this.views.delete(id);
    }
  }

  // How far along a ray (from, unit dir) it first passes through one, or null.
  firstAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number): number | null {
    let best: number | null = null;
    const to = from.clone().addScaledVector(dir, range).toArray();
    for (const { avatar } of this.views.values()) {
      const t = segmentHitsPlayer(from.toArray(), to, avatar.position.toArray(), 0.1);
      if (t !== null && (best === null || t < best)) best = t;
    }
    return best === null ? null : best * range;
  }

  forEach(fn: (owner: number, at: THREE.Vector3) => void): void {
    for (const v of this.views.values()) fn(v.owner, v.avatar.position);
  }

  update(): void {
    const now = performance.now();
    const time = this.clock.now() - CREATURE_DELAY_MS;
    for (const v of this.views.values()) {
      const pose = v.track.pose(time);
      if (!pose) continue;
      v.avatar.position.set(pose.x, pose.y, pose.z);
      v.avatar.rotation.y = pose.yaw;
      animateAvatar(v.avatar, now, { vx: pose.vx, vy: pose.vy, vz: pose.vz });
    }
  }

  clear(): void {
    this.set([], 0);
  }
}
