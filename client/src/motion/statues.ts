// How the Warden's Vault's own creatures move: chessmen (no legs, no joints:
// they grind over the board, lean into it, and bring their whole weight down
// on you) and the hearts of the briar.

import { type Attacks, type Channel, Creature, type Doing, type Joints, Posture } from "./creature.ts";
import { clamp, easing, mix, smooth } from "./ease.ts";

// heavy: 0 a pawn .. 1 a king. low: from its middle to its foot (m).
export class Chessman extends Creature {
  private heavy: number;
  private low: number;
  private lean = { x: 0, z: 0 };

  constructor(joints: Joints, heavy: number, low: number) {
    super(joints, 380 + 300 * heavy);
    this.heavy = heavy;
    this.low = low;
  }

  protected move(d: Doing): void {
    const { act, t, heavy } = this;
    const b = this.j.body;
    const k = easing(mix(9, 5, heavy), d.dt);
    // It tips back as it sets off, and forward as it stops.
    this.lean.x += (clamp(this.pushF * 0.03 - this.fwd * 0.012, -0.22, 0.22) - this.lean.x) * k;
    this.lean.z += (clamp(this.pushR * 0.025, -0.16, 0.16) - this.lean.z) * k;
    const grind = Math.min(1, this.speed / 2) * 0.018;
    // (Up on the back of its foot; then down, on whoever is in front of it.)
    const cast = act.kind === "throw";
    const tip = this.lean.x + act.up * (cast ? 0.2 : mix(0.42, 0.3, heavy)) - act.hit * (cast ? 0.24 : 0.52) + this.jolt.x * 0.35;
    b.rotation.set(tip + grind * Math.sin(t * 31), cast ? act.up * 0.9 * Math.sin(t * 20) * 0.15 : 0, this.lean.z + grind * Math.sin(t * 27 + 1));
    // It turns about its foot, not its middle.
    const lift = Math.abs(Math.sin(tip)) * 0.45 + (cast ? act.up * 0.35 : 0) + act.hit * 0.1;
    b.position.set(0, this.low * (Math.cos(tip) - 1) + lift, -this.low * Math.sin(tip) - act.hit * (cast ? 0.1 : 0.7));
  }

  // It breaks off its foot and goes over backwards, then to bits.
  fall(ms: number, floor: number, thick: number): void {
    const b = this.j.body;
    const k = clamp(ms / 520, 0, 1);
    const over = k * k * (Math.PI / 2) - (k >= 1 ? 0.06 * Math.sin(clamp((ms - 520) / 180, 0, 1) * Math.PI) : 0);
    b.rotation.set(over, 0, 0.12 * smooth(k));
    b.position.set(0, (floor + thick) * Math.sin(over), 0);
  }
}

const SPIT: Attacks = {
  // (cx: the bud; go: how far its leaves are open)
  throw: { up: { cx: 0.5, go: 0.35, sink: 0.12 }, hit: { cx: -0.75, go: 1, sink: -0.05 } },
};

export class Briar extends Creature {
  private pose = new Posture(this.act, SPIT, { cx: 0, go: 0.12, sink: 0 });

  constructor(joints: Joints) {
    super(joints, 700);
  }

  protected move(d: Doing): void {
    const { act, j, t } = this;
    this.pose.step(d.dt);
    const P = (ch: Channel, sway = 0) => this.pose.get(ch, sway);
    const shiver = act.up * 0.05 * Math.sin(t * 44) + this.jolt.x * 0.3;
    const bend = P("cx", 0.06 * Math.sin(t * 1.1));
    j.body.rotation.set(0, 0, 0);
    j.body.position.set(0, 0, 0);
    j.stalk.rotation.set(bend * 0.45 + shiver, 0, 0.08 * Math.sin(t * 0.8) + shiver);
    j.stalk.scale.setScalar(1);
    j.head.rotation.set(bend * 0.7 - 0.35, 0.12 * Math.sin(t * 0.7), 0);
    j.head.scale.setScalar(1 + 0.05 * Math.sin(t * 3) + act.up * 0.14 + 0.1 * this.jolt.x);
    const open = P("go", 0.05 * Math.sin(t * 1.3)) + this.jolt.x * 0.3;
    for (let i = 0; i < 5; i++) {
      // (Each leaf folds outwards.)
      const a = (i / 5) * Math.PI * 2;
      j[`petal${i}`].rotation.set(Math.cos(a) * open * 1.15, 0, -Math.sin(a) * open * 1.15);
    }
    for (let i = 0; i < 6; i++) {
      const v = j[`vine${i}`];
      const lift = 0.05 * Math.sin(t * 1.6 + i * 1.7) + act.up * 0.22 + act.hit * -0.04;
      const a = (i / 6) * Math.PI * 2 + 0.4;
      v.rotation.set(-Math.cos(a) * Math.max(0, lift), 0.12 * Math.sin(t * 1.2 + i * 2.1), Math.sin(a) * Math.max(0, lift));
    }
  }

  // It wilts: the stalk folds, the leaves drop open, the light goes out of it.
  fall(ms: number): void {
    const { j } = this;
    const k = smooth(ms / 900);
    j.stalk.rotation.set(-1.35 * k, 0, 0.25 * k);
    j.head.rotation.set(-0.9 * k, 0, 0);
    j.head.scale.setScalar(1 - 0.35 * k);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      j[`petal${i}`].rotation.set(Math.cos(a) * 1.7 * k, 0, -Math.sin(a) * 1.7 * k);
    }
  }
}
