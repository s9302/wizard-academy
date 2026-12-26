// The Hollow Magister's mask: five pieces (models/vault.py) that break off one
// by one as he loses health. Behind it is a fire, which grows as they go, until
// it's all there is.

import * as THREE from "three";
import { MASK_BREAKS, maskGone } from "../../../shared/src/bosses.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import type { Beast } from "../graphics/beast.ts";
import { debris, flames, flash, sparks } from "../graphics/effects.ts";
import { clamp, mix } from "../motion/ease.ts";

// His fire, hot to cool.
export const COLD: [core: string, edge: string] = ["#b9ffc4", "#16d85c"];

const FALL_S = 0.95; // about as long as it takes to the floor
const GONE = 0.001;
type Shard = { joint: THREE.Object3D; home: THREE.Vector3; going: THREE.Vector3; spin: THREE.Vector3; fell: number }; // fell: seconds ago (-1: it's still on)

export class Mask {
  private readonly shards: Shard[];
  private readonly mask: THREE.Object3D;
  private readonly fire: THREE.Object3D;
  private big = 1; // the fire
  private flare = 0;
  private gone = 0;

  constructor(joints: Beast["joints"]) {
    this.mask = joints.mask;
    this.fire = joints.fire;
    this.shards = MASK_BREAKS.map((_, i) => ({ joint: joints[`shard${i}`], home: joints[`shard${i}`].position.clone(), going: new THREE.Vector3(), spin: new THREE.Vector3(), fell: -1 }));
  }

  // part: how much of his health is left (1: he's asleep, and it's whole).
  // quiet: he was like this when we got here.
  update(part: number, dt: number, quiet = false): void {
    const gone = maskGone(part);
    this.shards.forEach((s, i) => {
      if (i >= gone) s.fell = -1;
      else if (s.fell < 0) this.breakOff(s, quiet);
      else s.fell += dt;
      this.place(s);
    });
    this.gone = gone;
    const share = gone / this.shards.length;
    // What's left of it hangs crooked.
    const ease = Math.min(1, dt * 5);
    this.mask.rotation.z = mix(this.mask.rotation.z, 0.24 * share, ease);
    this.mask.rotation.x = mix(this.mask.rotation.x, -0.1 * share, ease);
    this.flare = Math.max(0, this.flare - dt * 1.8);
    this.big = mix(this.big, 1 + 0.55 * share + (gone === this.shards.length ? 0.35 : 0), ease);
    this.fire.scale.setScalar(this.big * (1 + 0.7 * this.flare));
    // It licks out through the holes.
    if (Math.random() < share * 26 * dt) {
      const at = this.fire.getWorldPosition(new THREE.Vector3()).toArray();
      flames([at[0], at[1] + 0.1, at[2]], ...COLD, { count: 1, spread: 0.35 * this.big, speed: 0.4, up: 1.1, size: 0.3 + 0.25 * share, life: 0.5 });
    }
  }

  get bare(): boolean {
    return this.gone === this.shards.length;
  }

  private breakOff(s: Shard, quiet: boolean): void {
    s.fell = quiet ? FALL_S : 0;
    if (quiet) return;
    // Off to its own side, and down past his shoulder.
    s.going.set(s.home.x * 6 + (Math.random() - 0.5), 1.6 + Math.random(), -1.6 - Math.random());
    s.spin.randomDirection().multiplyScalar(7);
    this.flare = 1;
    const at = s.joint.getWorldPosition(new THREE.Vector3()).toArray() as Vec3;
    debris(at, "#e0a544", "#8a5a2a", { count: 9, speed: 2.6, up: 2.4, size: 0.07 });
    sparks(at, ...COLD, { count: 18, speed: 4, up: 1.5 });
    flash(at, COLD[0], 1.4, 45, 420);
    sound.play("glass", { at, rate: 0.6 });
  }

  private place({ joint, home, going, spin, fell }: Shard): void {
    const t = clamp(fell, 0, FALL_S);
    joint.visible = fell < FALL_S;
    joint.position.copy(home).addScaledVector(going, t);
    joint.position.y -= 6 * t * t;
    joint.rotation.set(spin.x * t, spin.y * t, spin.z * t);
    joint.scale.setScalar(joint.visible ? 1 : GONE);
  }
}
