// How the flying ones move: the imp, the witch on her broom, the dragons, and
// the two that float in their robes (the Storm Wraith and the Lich).
//
// Game-dev notes:
// - Something that flies leans into where it's going, like a helicopter: nose
//   down to speed up, tipped over to go sideways. Without that it looks like
//   it's hanging from a wire.
// - Wings push hardest on the way down, so that's the quicker half of a beat,
//   and the body rises with it. They only work as hard as they have to: hard to
//   climb or hang still, hardly at all to glide.

import * as THREE from "three";
import { type Attacks, type Channel, Creature, type Doing, Feet, type Joints, Posture, shortfall, Space, stand, type Stance, Tail, type Veil } from "./creature.ts";
import { clamp, easing, mix, smooth, Spring } from "./ease.ts";

const TAU = Math.PI * 2;

// ---- Fire Imp ----

const IMP_ATTACKS: Attacks = {
  // Winding up like a pitcher, and the throw.
  throw: {
    up: { rx: 2.7, ry: -0.5, rz: 0.35, re: 1.3, lx: 1.2, ly: 0.2, le: 0.5, cx: 0.28, cy: -0.55 },
    hit: { rx: 1.35, ry: 0.45, rz: 0, re: 0.05, lx: -0.5, lz: 0.4, le: 0.7, cx: -0.4, cy: 0.5, go: 0.15 },
  },
};
const IMP_REST: Stance = { rx: 0.55, ry: -0.15, rz: 0.35, re: 0.95, lx: 0.15, lz: 0.45, le: 0.75, cx: -0.08 };

export class Imp extends Creature {
  private pose = new Posture(this.act, IMP_ATTACKS, IMP_REST);
  private beat = 0;
  private tail: Tail;
  private legs = new Spring(60, 6);
  private flame = 1;

  constructor(joints: Joints) {
    super(joints, 420);
    this.tail = new Tail([joints.tail1, joints.tail2, joints.tail3], 10);
  }

  protected move(d: Doing): void {
    const { act, j, t } = this;
    const { dt } = d;
    this.pose.step(dt);
    const P = (ch: Channel, sway = 0) => this.pose.get(ch, sway);
    const work = clamp(0.8 + this.climb * 0.12 + this.speed * 0.05 + act.up * 0.3, 0.5, 1.4);
    this.beat += dt * 4.6 * work;
    const a = TAU * this.beat;
    const b = j.body;
    b.position.set(0, 0.09 * Math.sin(t * 2.4) - 0.03 * Math.cos(a - 0.6) - act.up * 0.06, -P("go"));
    b.rotation.set(clamp(-this.fwd * 0.07 - this.pushF * 0.02, -0.42, 0.42) + act.mix(0, 0.14, -0.22) + this.jolt.x * 0.7, 0, clamp(-this.right * 0.08 - this.pushR * 0.02, -0.5, 0.5) + this.turn * 0.05);
    j.chest.rotation.set(P("cx"), P("cy"), 0);
    j.head.rotation.set(-(b.rotation.x + j.chest.rotation.x) * 0.8 + this.jolt.x * 0.5, -j.chest.rotation.y * 0.8, -b.rotation.z * 0.7 + 0.08 * Math.sin(t * 1.4));
    j.jaw.rotation.x = -(0.05 + 0.3 * act.up + 0.6 * act.hit);
    const loose = Math.sin(t * 2.1) * 0.08;
    j.armR.rotation.set(P("rx", loose), P("ry"), P("rz"));
    j.armL.rotation.set(P("lx", -loose), -P("ly"), -P("lz"));
    j.elbowR.rotation.x = Math.max(0, P("re"));
    j.elbowL.rotation.x = Math.max(0, P("le"));
    // Legs dangle, and swing behind when it sets off.
    const swing = this.legs.step(-this.fwd * 0.12 - this.pushF * 0.03, dt);
    for (const [n, k] of [["L", 1], ["R", -1]] as const) {
      j[`leg${n}`].rotation.set(0.35 + swing + 0.1 * Math.sin(t * 2.7 + k), 0, -b.rotation.z * 0.5);
      j[`knee${n}`].rotation.x = -0.75 + 0.14 * Math.sin(t * 2.7 + k + 1) + swing * 0.5;
    }
    // Wings beat back and forth behind it, the tips a moment later.
    for (const [n, s] of [["L", -1], ["R", 1]] as const) {
      j[`wing${n}`].rotation.set(0, s * (0.25 - 0.62 * Math.cos(a)), s * (0.12 + 0.14 * Math.sin(a)));
      j[`tip${n}`].rotation.y = -0.1 - 0.55 * Math.cos(a - 1.1);
    }
    this.tail.update(dt, 0.32 - this.climb * 0.03 + swing * 0.2, -this.turn * 0.1, 0.24, t * 3);
    // The fire swells as it winds up; thrown, it takes a moment to light again.
    const since = act.since(d.now);
    this.flame = since > 0.05 && since < 0.3 ? 0 : this.flame + (1 - this.flame) * easing(3, dt);
    j.fire.scale.setScalar(Math.max(0.001, this.flame * (1 + act.up * (0.9 + 0.2 * Math.sin(t * 40)) + 0.07 * Math.sin(t * 21))));
  }

  fall(ms: number, floor: number, thick: number): void {
    const over = tumble(this.j, ms, floor, thick, 1);
    // Flat on its face.
    this.j.chest.rotation.set(0, 0, 0);
    this.j.head.rotation.set(0.5 * over, 0.5 * over, 0);
    snuff(this.j, ms);
  }
}

// Out of the sky, turning over, and onto its face with a small bounce. Returns
// how far over it is (0..1). dive: how steeply it comes down head first, for
// one that lands on its belly instead.
function tumble(j: Joints, ms: number, floor: number, thick: number, way: number, dive = 0): number {
  const s = ms / 1000;
  const far = Math.max(0.05, -floor - thick);
  const land = Math.max(0.3, Math.sqrt(far / 9)); // when it gets there (s)
  const after = clamp((s - land) / 0.28, 0, 1);
  const over = smooth(s / land);
  j.body.position.set(0, -far * Math.min(1, (s / land) ** 2) + Math.min(0.16, far * 0.1) * 4 * after * (1 - after), 0);
  if (dive) j.body.rotation.set(-dive * Math.sin(over * Math.PI) - 0.05 * over, 0.4 * over * way, (0.75 * Math.sin(over * Math.PI) + 0.24 * over) * way);
  else j.body.rotation.set(-1.45 * over, 0.5 * over * way, 0.5 * Math.sin(over * Math.PI) * way);
  return over;
}

// Whatever burned in its hand (or jaws) goes out.
function snuff(j: Joints, ms: number): void {
  j.fire?.scale.setScalar(Math.max(0.001, Math.min(j.fire.scale.x, 1 - ms / 140)));
}

// ---- Witch ----

const WITCH_ATTACKS: Attacks = {
  throw: {
    up: { rx: 2.75, ry: -0.3, rz: 0.3, re: 0.9, cx: 0.22, cy: -0.5, cz: 0 },
    hit: { rx: 1.45, ry: 0.35, rz: 0, re: 0.05, cx: -0.3, cy: 0.45 },
  },
};
const WITCH_REST: Stance = { rx: 0.75, ry: -0.35, rz: 0.3, re: 1.05, lx: 0.42, ly: 0.32, lz: 0, le: 0.3, cx: -0.16 };

export class Witch extends Creature {
  private pose = new Posture(this.act, WITCH_ATTACKS, WITCH_REST);
  private hat = new Spring(90, 7);
  private hatR = new Spring(90, 7);
  private hex = 1;
  private bank = 0;

  constructor(joints: Joints) {
    super(joints, 480);
  }

  protected move(d: Doing): void {
    const { act, j, t } = this;
    const { dt } = d;
    this.pose.step(dt);
    const P = (ch: Channel, sway = 0) => this.pose.get(ch, sway);
    const b = j.body;
    this.bank += (clamp(-this.right * 0.1 + this.turn * 0.16 - this.pushR * 0.02, -0.6, 0.6) - this.bank) * easing(5, dt);
    b.position.set(0.05 * Math.sin(t * 0.9), 0.12 * Math.sin(t * 1.7) + 0.03 * Math.sin(t * 3.9), 0);
    // The broom's nose dips to speed up and rises to climb or stop.
    b.rotation.set(clamp(-this.pushF * 0.035 - this.fwd * 0.03 + this.climb * 0.12, -0.4, 0.4) + 0.05 * Math.sin(t * 1.7 + 0.8) + act.mix(0, 0.2, -0.1), 0, this.bank + 0.04 * Math.sin(t * 1.2));
    j.hips.rotation.set(0, 0, 0);
    j.chest.rotation.set(P("cx") - clamp(this.fwd * 0.04, -0.12, 0.25) + this.jolt.x * 0.6, P("cy"), -this.bank * 0.35);
    j.head.rotation.set(-(b.rotation.x + j.chest.rotation.x) * 0.85 + this.jolt.x * 0.5, -j.chest.rotation.y * 0.8 + 0.12 * Math.sin(t * 0.7) * (1 - act.up), -b.rotation.z * 0.6);
    j.armR.rotation.set(P("rx", 0.06 * Math.sin(t * 1.9)), P("ry"), P("rz"));
    j.elbowR.rotation.x = Math.max(0, P("re", 0.08 * Math.sin(t * 2.3)));
    j.armL.rotation.set(P("lx") - j.chest.rotation.x * 0.6, -P("ly") - j.chest.rotation.y * 0.7, 0); // (keeps hold of the broom)
    j.elbowL.rotation.x = P("le");
    // Legs trail; the hat's tip flops about.
    const trail = clamp(this.fwd * 0.07 + this.pushF * 0.02, -0.3, 0.5);
    for (const [n, k] of [["L", 0], ["R", 1.3]] as const) {
      j[`leg${n}`].rotation.set(0.75 - trail * 0.6, 0, (n === "L" ? -1 : 1) * 0.12);
      j[`knee${n}`].rotation.x = -1.15 - trail + 0.12 * Math.sin(t * 2.2 + k);
    }
    const flop = this.hat.step(clamp(this.fwd * 0.08 + this.pushF * 0.05, -0.5, 0.9) - this.climb * 0.04, dt);
    const side = this.hatR.step(clamp(this.right * 0.07 - this.turn * 0.12, -0.6, 0.6), dt);
    j.hat.rotation.set(0.12 + flop * 0.35, 0, side * 0.3);
    j.tip.rotation.set(0.42 + flop, 0, side);
    const since = act.since(d.now);
    this.hex = since > 0.05 && since < 0.35 ? 0 : this.hex + (1 - this.hex) * easing(3, dt);
    j.fire.scale.setScalar(Math.max(0.001, this.hex * (1 + act.up * (1.1 + 0.2 * Math.sin(t * 40)) + 0.08 * Math.sin(t * 9))));
    j.fire.rotation.y += dt * 3;
  }

  fall(ms: number, floor: number, thick: number): void {
    const { j } = this;
    const over = tumble(j, ms, floor, thick, -1);
    snuff(j, ms);
    // Off her broom: it lands flat beside her.
    j.broom.rotation.set(1.45 * over, 0.7 * over, 0);
    j.broom.position.set(0.55 * over, -0.35, -0.2 * over);
    j.head.rotation.set(0.45 * over, -0.6 * over, 0);
    j.armL.rotation.set(1.9 * over, 0, -0.5 * over);
    j.armR.rotation.set(2.3 * over, 0, 0.35 * over);
    for (const n of ["L", "R"]) {
      j[`leg${n}`].rotation.x = 0.75 * (1 - over);
      j[`knee${n}`].rotation.x = -1.15 * (1 - over) - 0.15;
    }
  }
}

// ---- Dragons ----

export type Wings = {
  size: number; // how far it bobs with each beat (m)
  beat: number; // beats a second, working normally
  open: [number, number]; // how far the wings swing up and down: gliding, working hard (radians)
  fold: THREE.Vector3; // the line the outer half of a (right) wing folds along
  neck: number[]; // each piece of the neck, as it's carried (then the head)
  tailAt: number; // how far each piece of the tail hangs
  far: number; // meters a second it takes to be flying along (not hanging in the air)
  // Legs to land on.
  land?: { floor: number; homes: [number, number][]; bones: { upper: number; lower: number; sole: number } };
};

// A direction for a (right) wing's arm to point in, and one for its sail to
// hang in, as a rotation.
function pointing(arm: [number, number, number], sail: [number, number, number]): THREE.Quaternion {
  const x = new THREE.Vector3(...arm).normalize();
  const z = new THREE.Vector3(...sail);
  z.addScaledVector(x, -z.dot(x)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
}
// Folded: the arm up and back, the outer half back down along its side.
const FOLDED = pointing([0.42, 0.62, 0.66], [0.1, -0.85, 0.5]);
const FOLDED_TIP = FOLDED.clone().invert().multiply(pointing([0.02, -0.4, 0.92], [0.12, -0.95, -0.25]));

export class Dragon extends Creature {
  private o: Wings;
  private beat = Math.random();
  private work = 0.6;
  private bank = 0;
  private nose = 0;
  private neck: THREE.Object3D[] = [];
  private tail: Tail;
  private feet: Feet | null;
  private down = 0; // 0 flying .. 1 on its feet
  private legs: { leg: THREE.Object3D; knee: THREE.Object3D; front: boolean }[];
  private space = new Space();
  private flame = 0;
  private dive = 0;
  private bump = new Spring(90, 11);
  private spots = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private q = new THREE.Quaternion();
  private flare = 0;

  constructor(joints: Joints, o: Wings) {
    super(joints, 600);
    this.o = o;
    for (let i = 1; joints[`neck${i}`]; i++) this.neck.push(joints[`neck${i}`]);
    const tail: THREE.Object3D[] = [];
    for (let i = 1; joints[`tail${i}`]; i++) tail.push(joints[`tail${i}`]);
    this.tail = new Tail(tail, 5);
    this.feet = o.land ? new Feet(o.land.homes, o.land.floor, 1) : null;
    this.legs = ["FL", "FR", "BL", "BR"].map((n) => ({ leg: joints[`leg${n}`], knee: joints[`knee${n}`], front: n[0] === "F" }));
  }

  protected move(d: Doing): void {
    const { act, j, t, o } = this;
    const { dt } = d;
    const land = o.land;

    // On the ground, or in the air? Coming down on it, it brakes at the last
    // moment: chest up, wings wide, feet first.
    let ground = 0;
    let brake = 0;
    if (land) {
      const below = d.ground?.(d.x, d.y + land.floor, d.z, 1, 8) ?? null;
      const high = below === null ? Infinity : d.y + land.floor - below;
      if (high < 0.35 && this.climb > -4) ground = 1;
      else if (this.climb < -2) brake = smooth((0.55 - high / -this.climb) / 0.35);
    }
    this.flare += (brake - this.flare) * easing(brake > this.flare ? 16 : 4, dt);
    const { flare } = this;
    if (ground && this.down < 0.02) {
      this.feet!.reset();
      this.bump.v -= 6;
    }
    this.down += (ground - this.down) * easing(ground ? 9 : 3.5, dt);
    const { down } = this;
    const fly = 1 - down;
    this.bump.step(0, dt);

    // Wings, as hard as they have to work.
    const rise = clamp(this.climb / 3.5, -1, 1);
    const along = smooth(this.speed / o.far);
    const want = clamp(0.62 + 0.55 * rise - 0.28 * along + 0.25 * act.up, 0.06, 1.2);
    this.work += (want - this.work) * easing(3, dt);
    this.dive += (smooth((-this.climb - 3) / 5) * (1 - brake) - this.dive) * easing(brake ? 14 : 5, dt);
    const { work, dive } = this;
    this.beat += dt * o.beat * mix(0.55, 1.35, work);
    const a = TAU * this.beat;
    const s = a + 0.4 * (1 - Math.cos(a)); // (down faster than up)
    const wide = mix(o.open[0], o.open[1], work);
    const lift = mix(0.1, 0.24, 1 - work); // gliding, they're held up a little
    const inner = mix(mix(lift + wide * Math.cos(s), 0.55, dive * 0.8), 0.5, flare);
    const outer = mix(mix(0.06 + wide * 0.85 * Math.cos(s - 1.15) - 0.25 * work * Math.max(0, -Math.sin(s)), -1.15, dive * 0.8), -0.12, flare);
    for (const [n, side] of [["L", -1], ["R", 1]] as const) {
      const [wing, tip] = [j[`wing${n}`], j[`tip${n}`]];
      wing.rotation.set(-0.16 * work * Math.sin(s) - 0.12 * dive + 0.75 * flare, side * (0.1 * Math.sin(s) - 0.4 * dive + 0.15 * flare), side * (inner - this.bank * side * 0.15));
      tip.quaternion.setFromAxisAngle(o.fold, outer);
      if (!land) continue;
      // On the ground they fold up along its sides, the sails closed.
      const shut = smooth(down);
      const q = this.q.copy(FOLDED);
      if (side < 0) q.set(q.x, -q.y, -q.z, q.w); // (mirrored)
      wing.quaternion.slerp(q, shut);
      wing.rotation.x += 0.04 * Math.sin(t * 1.1 + side) * shut;
      tip.quaternion.slerp(FOLDED_TIP, shut);
      j[`sail${n}`].scale.z = mix(1, 0.4, shut);
      j[`fan${n}`].scale.z = mix(1, 0.3, shut);
    }

    // The body, leaning into where it's going.
    const lean = clamp(-this.right * 0.05 + this.turn * 0.22 - this.pushR * 0.03, -0.62, 0.62);
    this.bank += (lean * fly - this.bank) * easing(3.2, dt);
    const nose = mix(clamp(0.24 * (1 - along) + 0.3 * rise - 0.55 * dive - this.pushF * 0.02, -0.75, 0.6), 0.5, brake) * fly;
    this.nose += (nose - this.nose) * easing(brake ? 11 : ground ? 7 : 3.5, dt);
    const b = j.body;
    const breath = Math.sin(t * 1.4);
    b.position.set(0, -o.size * Math.cos(s - 0.6) * work * fly + this.bump.x * 0.5 * o.size + (0.02 * breath - act.mix(0, 0.1, 0.06)) * o.size * down, act.mix(0, 0.5, -0.5) * o.size);
    b.rotation.set(this.nose + 0.035 * Math.sin(s) * work * fly + act.mix(0, 0.1, -0.08) + this.jolt.x * 0.25, 0, this.bank);
    j.chest.rotation.set(0, 0, 0);

    // The neck: drawn back like a snake's, then thrown forward; else it keeps
    // the head level and turns before the rest does.
    const breathes = act.kind === "breath";
    const strike = breathes ? 1 : 0.4;
    const n = this.neck.length;
    for (const [i, joint] of this.neck.entries()) {
      const last = i / Math.max(1, n - 1);
      const back = mix(0.75, -0.35, last) * strike;
      const out = mix(-0.22, -0.12, last) * strike;
      const x = o.neck[i] - (i === 0 ? b.rotation.x * 0.8 : 0) + act.mix(0, back, out) + 0.03 * Math.sin(t * 1.2 - i) + down * (i === 0 ? 0.2 : 0);
      const y = clamp(this.turn * 0.12, -0.3, 0.3) + 0.05 * Math.sin(t * 0.6 - i * 0.7);
      joint.rotation.x += (x - joint.rotation.x) * easing(20 - i * 4, dt);
      joint.rotation.y += (y - joint.rotation.y) * easing(7 - i, dt);
      joint.rotation.z = (-b.rotation.z * 0.7) / n;
    }
    j.head.rotation.x += (o.neck[n] + act.mix(0, -0.45 * strike, 0.12) + this.jolt.x * 0.6 - j.head.rotation.x) * easing(18, dt);
    j.jaw.rotation.x = -act.mix(0.05 + 0.03 * breath, breathes ? 0.32 : 0.45, breathes ? 0.85 : 0.3);
    this.tail.update(dt, o.tailAt - this.nose * 0.12 + rise * 0.07 * fly + this.bump.x * 0.1, -this.turn * 0.13, 0.05 + 0.05 * fly, t * 1.7);

    // Fire in its jaws.
    this.flame += ((act.up > 0.05 && breathes ? 0.35 + act.up * 1.3 : 0) - this.flame) * easing(act.up > 0.05 ? 12 : 9, dt);
    if (j.fire) j.fire.scale.setScalar(Math.max(0.001, this.flame * (1 + 0.15 * Math.sin(t * 40))));

    // Legs: tucked up, reaching for the ground when it comes down, planted on it.
    const dangle = Math.max(0.25 * (1 - along), dive, flare);
    for (const [i, { leg, knee, front }] of this.legs.entries()) {
      leg.rotation.set(mix(front ? 0.9 : -0.75, front ? 0.45 : -0.2, dangle) + 0.05 * Math.sin(s + i), 0, 0);
      knee.rotation.set(mix(front ? -1.9 : 1.6, front ? -0.8 : 0.6, dangle), 0, 0);
    }
    if (land && this.feet && down > 0.02) {
      this.feet.update(d, { cadence: 0.9, duty: 0.6, lift: 0.3, turns: [0, 0.5, 0.5, 0] }, this.turn);
      this.space.of(b, j.chest);
      const short = shortfall(this.space, this.legs.map(({ leg }, i) => ({ leg, spot: this.feet!.spots[i], load: 1 })), land.bones.upper + land.bones.lower, land.bones.sole);
      if (short > 0) {
        b.position.y -= short;
        this.space.of(b, j.chest);
      }
      for (const [i, { leg, knee, front }] of this.legs.entries()) {
        const [q, k] = [this.q.copy(leg.quaternion), knee.rotation.x];
        stand(this.space, leg, knee, null, this.spots[i].copy(this.feet.spots[i]), land.bones, 0, front);
        leg.quaternion.slerp(q, 1 - down);
        knee.rotation.set(mix(k, knee.rotation.x, down), 0, 0);
      }
    }
  }

  fall(ms: number, floor: number, thick: number): void {
    // Head first out of the sky, wings trailing behind, and down on its belly.
    const { j } = this;
    const over = tumble(j, ms, floor, thick, 1, 0.9);
    snuff(j, ms);
    const flat = smooth((over - 0.75) / 0.25);
    for (const [n, side] of [["L", -1], ["R", 1]] as const) {
      // (Tipped to its left, so that wing lies lower.)
      j[`wing${n}`].rotation.set(0, side * -0.35 * over, side * mix(1.15 * over, side < 0 ? 0.12 : -0.2, flat));
      j[`tip${n}`].quaternion.setFromAxisAngle(this.o.fold, mix(0.45 * over, side < 0 ? -0.1 : -0.12, flat));
    }
    const n = this.neck.length;
    const k = easing(13, this.passed(ms));
    for (const [i, joint] of this.neck.entries()) {
      const want = mix(0.1, i === 0 ? -0.42 : i === n - 1 ? 0.3 : 0.06, flat);
      joint.rotation.x += (want - joint.rotation.x) * k;
      joint.rotation.y += ((flat * 0.7) / n - joint.rotation.y) * k;
    }
    j.head.rotation.x += (0.05 - j.head.rotation.x) * k;
    j.jaw.rotation.x = -0.25 * over;
    for (const [i, { leg, knee, front }] of this.legs.entries()) {
      leg.rotation.set(mix(front ? 0.6 : -0.4, front ? 1.2 : -1.1, flat), 0, (i % 2 ? 1 : -1) * 0.5 * flat);
      knee.rotation.set(mix(front ? -1 : 0.9, front ? -0.9 : 1.5, flat), 0, 0);
    }
  }
}

export const youngDragon = (joints: Joints): Dragon =>
  new Dragon(joints, {
    size: 0.17,
    beat: 1.35,
    open: [0.14, 0.62],
    fold: new THREE.Vector3(-0.15, -0.47, 1.67).normalize(),
    neck: [0.52, -0.02, -0.18, -0.42],
    tailAt: 0.03,
    far: 5,
  });

export const wyrm = (joints: Joints): Dragon =>
  new Dragon(joints, {
    size: 0.4,
    beat: 0.72,
    open: [0.1, 0.52],
    fold: new THREE.Vector3(0, 0, 1),
    neck: [0.42, 0.1, -0.1, -0.5],
    tailAt: 0.035,
    far: 9,
    land: { floor: -2.2, homes: [[-1.05, -1.35], [1.05, -1.35], [-1.05, 1.35], [1.05, 1.35]], bones: { upper: 0.78, lower: 0.72, sole: 0.16 } },
  });

// ---- Floating in a robe ----

// ghost: there's nothing in the robe.
export type Robe = { veil: Veil; rest: Stance; attacks: Attacks; wrist?: THREE.Object3D; ghost?: boolean };

export class Floater extends Creature {
  private o: Robe;
  private pose: Posture;
  private armR = new Spring(40, 7);
  private armL = new Spring(34, 6);

  constructor(joints: Joints, o: Robe) {
    super(joints, 600);
    this.o = o;
    this.pose = new Posture(this.act, o.attacks, o.rest);
  }

  protected move(d: Doing): void {
    const { act, j, t, o } = this;
    const { dt } = d;
    this.pose.step(dt);
    const P = (ch: Channel, sway = 0) => this.pose.get(ch, sway);
    const b = j.body;
    b.scale.setScalar(1);
    this.fade(1);
    b.position.set(0.06 * Math.sin(t * 0.7), 0.05 * Math.sin(t * 1.15) - P("sink"), -P("go"));
    b.rotation.set(clamp(-this.fwd * 0.055 - this.pushF * 0.02, -0.32, 0.3) + 0.025 * Math.sin(t * 0.9), 0, clamp(-this.right * 0.06 - this.pushR * 0.02, -0.34, 0.34) + 0.03 * Math.sin(t * 0.63));
    j.chest.rotation.set(P("cx") + this.jolt.x * 0.4 + 0.03 * Math.sin(t * 1.15 + 0.7), P("cy") + clamp(this.turn * 0.1, -0.25, 0.25), P("cz"));
    const tip = b.rotation.x + j.chest.rotation.x;
    j.head.rotation.set(clamp(-tip * 0.8, -0.6, 0.6) + this.jolt.x * 0.6, clamp(this.turn * 0.16, -0.4, 0.4) - j.chest.rotation.y * 0.6, -b.rotation.z * 0.5 + 0.06 * Math.sin(t * 0.8));
    if (j.jaw) j.jaw.rotation.x = -(0.04 + 0.35 * Math.max(act.up * 0.6, act.hit));
    // Arms drift after the rest of it.
    const back = clamp(-this.fwd * 0.06 - this.pushF * 0.03, -0.5, 0.5);
    const [r, l] = [this.armR.step(back, dt), this.armL.step(back, dt)];
    const still = 1 - Math.max(act.up, act.hit);
    j.armR.rotation.set(P("rx", (r + 0.07 * Math.sin(t * 1.2)) * still), P("ry"), P("rz", 0.05 * Math.sin(t * 0.8 + 1)));
    j.armL.rotation.set(P("lx", (l + 0.08 * Math.sin(t * 1.05 + 2)) * still), -P("ly"), -P("lz", 0.05 * Math.sin(t * 0.9)));
    j.elbowR.rotation.x = Math.max(0, P("re", 0.08 * Math.sin(t * 1.5)));
    j.elbowL.rotation.x = Math.max(0, P("le", 0.1 * Math.sin(t * 1.35 + 1)));
    if (o.wrist) o.wrist.rotation.x = -Math.PI / 2 - P("rw");
    o.veil.update(dt, this.right, this.fwd, this.turn, t);
    if (j.ring) {
      j.ring.rotation.y += dt * (0.6 + 2.5 * act.up);
      j.ring.position.y = 0.06 * Math.sin(t * 1.3) + act.up * 0.25;
    }
  }

  // Arms flung out, head thrown back; then the ghost is torn upwards and
  // away, while the one with bones folds up and sinks into its robe.
  fall(ms: number, floor: number): void {
    const { j, o } = this;
    const b = j.body;
    const cry = smooth(ms / 260);
    const go = smooth((ms - 420) / 1300);
    const shake = 0.05 * Math.sin(ms / 21) * cry * (1 - go);
    const back = o.ghost ? 1 : 1 - go;
    b.position.set(shake, o.ghost ? 2.2 * go * go : floor * 0.62 * go, 0);
    b.rotation.set(0.12 * cry * back - (o.ghost ? 0 : 0.3 * go), 0.6 * go * go * (o.ghost ? 3 : 0.4), shake);
    b.scale.set(o.ghost ? 1 - 0.55 * go : 1 + 0.12 * go, o.ghost ? 1 + 0.5 * go : 1 - 0.68 * go, o.ghost ? 1 - 0.55 * go : 1 + 0.12 * go);
    const ease = easing(12, this.passed(ms));
    const to = (joint: THREE.Object3D, x: number, z: number) => {
      joint.rotation.x += (x - joint.rotation.x) * ease;
      joint.rotation.y -= joint.rotation.y * ease;
      joint.rotation.z += (z - joint.rotation.z) * ease;
    };
    to(j.chest, 0.3 * back - 0.5 * (1 - back), 0);
    to(j.head, 0.55 * back - 0.6 * (1 - back), 0);
    to(j.armR, 1.9 * back, 1.1 * back + 0.2);
    to(j.armL, 1.9 * back, -1.1 * back - 0.2);
    to(j.elbowR, 0.2, 0);
    to(j.elbowL, 0.2, 0);
    if (j.jaw) j.jaw.rotation.x = -0.5 * cry;
    this.fade(1 - (o.ghost ? go : smooth((ms - 1300) / 900)));
  }

  // How much of it can be seen (1: all of it).
  private solid = 1;
  private skins: { m: THREE.Material; opacity: number; transparent: boolean }[] | null = null;
  private fade(solid: number): void {
    if (solid === this.solid) return;
    this.solid = solid;
    if (!this.skins) {
      const all = new Set<THREE.Material>();
      this.j.body.traverse((x) => x instanceof THREE.Mesh && all.add(x.material as THREE.Material));
      this.skins = [...all].map((m) => ({ m, opacity: m.opacity, transparent: m.transparent }));
    }
    for (const { m, opacity, transparent } of this.skins) {
      if (m.transparent !== (transparent || solid < 1)) m.needsUpdate = true;
      m.transparent = transparent || solid < 1;
      m.opacity = opacity * solid;
    }
  }
}

export const WRAITH: Pick<Robe, "rest" | "attacks" | "ghost"> = {
  ghost: true,
  rest: { rx: 0.35, rz: 0.3, re: 0.7, lx: 0.3, lz: 0.32, le: 0.75, cx: -0.1 },
  attacks: {
    slam: {
      up: { rx: 2.7, rz: 0.4, re: 0.35, lx: 2.7, lz: 0.4, le: 0.35, cx: 0.28, sink: -0.3 },
      hit: { rx: 0.95, rz: 0.15, re: 0.1, lx: 0.95, lz: 0.15, le: 0.1, cx: -0.5, sink: 0.35, go: 0.3 },
    },
    // A handful of storm orbs, pushed at you.
    cast: {
      up: { rx: 1.0, ry: 0.4, re: 2.0, lx: 1.0, ly: 0.4, le: 2.0, cx: 0.15 },
      hit: { rx: 1.55, ry: 0.05, rz: 0.05, re: 0.05, lx: 1.55, ly: 0.05, lz: 0.05, le: 0.05, cx: -0.2, go: 0.35 },
    },
    // One arm to the sky, for the lightning.
    call: {
      up: { rx: 2.4, re: 0.8, cx: 0.15 },
      hit: { rx: 2.95, rz: 0.12, re: 0.05, lx: 0.2, lz: 0.6, cx: 0.22, cy: -0.2, sink: -0.2 },
    },
  },
};

export const LICH: Pick<Robe, "rest" | "attacks"> = {
  // The staff upright in its right hand, a soul in its left.
  rest: { rx: 0.55, ry: -0.1, rz: 0.28, re: 1.02, rw: 0, lx: 0.7, ly: -0.1, lz: 0.3, le: 1.0, cx: -0.06 },
  attacks: {
    cast: {
      up: { rx: 2.2, ry: 0.1, rz: 0.2, re: 0.9, rw: -0.3, lx: 2.1, lz: 0.35, le: 0.7, cx: 0.2, sink: -0.25 },
      hit: { rx: 1.35, ry: 0.15, rz: 0.05, re: 0.15, rw: 0.55, lx: 1.45, ly: 0.1, lz: 0.05, le: 0.05, cx: -0.22, cy: 0.2, go: 0.3 },
    },
    call: {
      up: { rx: 2.6, rz: 0.15, re: 0.4, rw: -1.35, lx: 1.9, lz: 0.7, le: 0.5, cx: 0.22, sink: -0.35 },
      hit: { rx: 2.85, rz: 0.1, re: 0.08, rw: -1.5, lx: 2.5, lz: 0.9, le: 0.1, cx: 0.3, sink: -0.5 },
    },
    slam: {
      up: { rx: 2.6, re: 0.5, rw: -1.2, lx: 1.2, lz: 0.6, le: 0.6, cx: 0.22, sink: -0.3 },
      hit: { rx: 1.0, re: 0.3, rw: 0.2, lx: 0.9, lz: 0.5, le: 0.3, cx: -0.35, sink: 0.25, go: 0.2 },
    },
  },
};

// Hands folded over nothing; then they do the talking.
export const MAGISTER: Pick<Robe, "rest" | "attacks"> = {
  rest: { rx: 0.62, ry: 0.35, rz: 0.12, re: 1.25, lx: 0.62, ly: 0.35, lz: 0.12, le: 1.25, cx: -0.04 },
  attacks: {
    // The ember lance: drawn back like a spear, long enough to see it coming.
    lance: {
      up: { rx: 2.05, ry: -0.55, rz: 0.75, re: 1.55, lx: 1.55, ly: 0.1, lz: 0.05, le: 0.05, cx: 0.22, cy: -0.75, sink: -0.25 },
      hit: { rx: 1.6, ry: 0.25, rz: 0, re: 0, lx: -0.5, lz: 0.6, le: 0.5, cx: -0.4, cy: 0.6, go: 0.6 },
    },
    cast: {
      up: { rx: 1.1, ry: 0.4, re: 2.0, lx: 1.1, ly: 0.4, le: 2.0, cx: 0.16, sink: -0.15 },
      hit: { rx: 1.5, rz: 0.55, re: 0.05, lx: 1.5, lz: 0.55, le: 0.05, cx: -0.18, go: 0.3 },
    },
    call: {
      up: { rx: 2.3, rz: 0.5, re: 0.6, lx: 2.3, lz: 0.5, le: 0.6, cx: 0.25, sink: -0.4 },
      hit: { rx: 2.8, rz: 0.75, re: 0.05, lx: 2.8, lz: 0.75, le: 0.05, cx: 0.32, sink: -0.55 },
    },
    slam: {
      up: { rx: 2.75, rz: 0.2, re: 0.4, lx: 2.75, lz: 0.2, le: 0.4, cx: 0.25, sink: -0.45 },
      hit: { rx: 0.7, rz: 0.2, re: 0.05, lx: 0.7, lz: 0.2, le: 0.05, cx: -0.5, sink: 0.4, go: 0.2 },
    },
  },
};
