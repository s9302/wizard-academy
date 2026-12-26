// The stone serpent over Slytherin's door. It slides out of the wall when
// someone stands still in front of it, comes down to look them in the eye,
// sways, lunges to see if they'll jump, and when it's satisfied bows its head
// and lets them in. (Who it looks at, and for how long: the server,
// rooms/Vigil.ts.)
//
// Game-dev note: its neck is one bent tube with a row of bones in it, like the
// willow's branches. Each frame says only where its head would like to be;
// the head moves toward that, slowly or like a whip, and the neck is a curve
// from the hole in the wall to wherever the head has got to. So nothing ever
// jumps, whatever message comes in when.

import * as THREE from "three";
import type { Vec3, VigilMsg } from "../../../shared/src/protocol.ts";
import { lunges, type Vigil } from "../../../shared/src/levels/vigil.ts";

export const NECK = 5.2; // m, as it was modeled (models/snakerins.py)
const BONES = 18;
const HEAD = 1.4; // how much bigger its head is than it was modeled
const CLEAR = 0.75; // m its head stays in front of the wall
const EYES = 0.62; // from the middle of you to your eyes
const LUNGE = { out: 0.2, stay: 0.75, back: 0.9 }; // seconds

const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export type SerpentParts = { neck: THREE.SkinnedMesh; head: THREE.Object3D; jaw: THREE.Object3D };

// Its neck, tied to bones that are set by hand.
export function neck(one: THREE.BufferGeometry, material: THREE.Material): THREE.SkinnedMesh {
  const pos = one.getAttribute("position");
  const bones = new Uint16Array(pos.count * 4);
  const weights = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const at = Math.max(0, Math.min(0.9999, pos.getZ(i) / NECK)) * (BONES - 1);
    const b = Math.floor(at);
    bones.set([b, b + 1], i * 4);
    weights.set([1 - (at - b), at - b], i * 4);
  }
  one.setAttribute("skinIndex", new THREE.BufferAttribute(bones, 4));
  one.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
  const list: THREE.Bone[] = [];
  const rest: THREE.Matrix4[] = [];
  for (let i = 0; i < BONES; i++) {
    list.push(new THREE.Bone());
    rest.push(new THREE.Matrix4().makeTranslation(0, 0, (-NECK * i) / (BONES - 1)));
  }
  const mesh = new THREE.SkinnedMesh(one, material);
  mesh.name = "serpent";
  mesh.bindMode = THREE.DetachedBindMode; // (the bones aren't in the scene; they're where the neck is in the world)
  mesh.bind(new THREE.Skeleton(list, rest), new THREE.Matrix4());
  mesh.receiveShadow = true;
  return mesh;
}

export class Serpent {
  readonly def: Vigil;
  readonly root = new THREE.Group();
  private parts: SerpentParts | null;
  private eyes: THREE.MeshBasicMaterial;
  private tongue = new THREE.Group();
  private lamps: THREE.InstancedMesh;
  private lit = -1;
  // What it's doing: looking at someone, or having just been disappointed.
  private watch: { p: Vec3; from: number; until: number } | null = null;
  private broke: { p: Vec3; at: number } | null = null;
  private done = -1e9; // when it last let someone in
  private stage = 0;
  private wake = 0; // 0 stone .. 1 awake
  private gape = 0;
  // Where its head is, and what it looks at.
  private at = new THREE.Vector3();
  private look = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private aim = new THREE.Vector3();
  private out: THREE.Vector3;
  private hole: THREE.Vector3;
  // It comes out; it lunges; it strikes because you moved; it's satisfied.
  onSound: (what: "wake" | "hiss" | "lunge" | "snap" | "bow", at: Vec3) => void = () => {};

  constructor(def: Vigil, make: () => SerpentParts | null) {
    this.def = def;
    this.out = new THREE.Vector3(Math.sin(def.yaw), 0, Math.cos(def.yaw));
    this.hole = new THREE.Vector3(...def.hole);
    this.parts = make();
    if (this.parts) {
      this.root.add(this.parts.neck);
      this.root.add(this.parts.head);
      this.parts.head.add(this.parts.jaw);
      this.parts.jaw.position.set(0, -0.03, 0.06);
      this.parts.neck.boundingSphere = new THREE.Sphere(this.hole.clone().addScaledVector(this.out, 1.5).add(new THREE.Vector3(0, -1.5, 0)), 4.5);
      this.parts.neck.boundingBox = this.box;
    }
    // Its eyes: glass, with a slit in them.
    this.eyes = new THREE.MeshBasicMaterial({ color: "#000000" });
    const slit = new THREE.MeshBasicMaterial({ color: "#04110a" });
    const ball = new THREE.SphereGeometry(1, 14, 10);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(ball, this.eyes);
      eye.scale.set(0.05, 0.07, 0.085);
      eye.position.set(s * 0.205, 0.115, 0.34);
      const pupil = new THREE.Mesh(ball, slit);
      pupil.scale.set(0.012, 0.056, 0.02);
      pupil.rotation.y = -s * 0.7;
      pupil.position.set(s * 0.236, 0.117, 0.396); // (looking ahead: at you)
      this.parts?.head.add(eye, pupil);
    }
    // Its tongue: forked, and quick.
    const red = new THREE.MeshLambertMaterial({ color: "#5a1420" });
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.3).translate(0, 0, 0.15), red);
    this.tongue.add(stem);
    for (const s of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.007, 0.15).translate(0, 0, 0.075), red);
      tip.position.z = 0.29;
      tip.rotation.y = s * 0.35;
      this.tongue.add(tip);
    }
    this.tongue.position.set(0, -0.02, 0.58);
    this.parts?.head.add(this.tongue);
    // The scales in the arch, that light up while you wait.
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshBasicMaterial(), def.lamps.length);
    const m = new THREE.Matrix4();
    def.lamps.forEach((p, i) => this.lamps.setMatrixAt(i, m.makeScale(Math.abs(this.out.x) > 0.7 ? 0.05 : 0.085, 0.115, Math.abs(this.out.x) > 0.7 ? 0.085 : 0.05).setPosition(...p)));
    this.lamps.computeBoundingSphere();
    this.root.add(this.lamps);
    this.show(0);
    this.rest();
    this.at.copy(this.goal);
    this.look.copy(this.aim);
    this.pose();
  }

  // The space it needs, for occlusion.ts.
  get box(): THREE.Box3 {
    const side = new THREE.Vector3(Math.abs(this.out.z), 0, Math.abs(this.out.x)).multiplyScalar(3);
    const far = this.hole.clone().addScaledVector(this.out, 4.6);
    return new THREE.Box3().setFromPoints([this.hole.clone().add(side), this.hole.clone().sub(side), far.clone().add(side), far.clone().sub(side)]).expandByPoint(this.hole.clone().add(new THREE.Vector3(0, 1.3, 0))).expandByPoint(this.hole.clone().add(new THREE.Vector3(0, -4.4, 0)));
  }

  hear(msg: VigilMsg, now: number): void {
    if (msg.until) {
      this.watch = { p: msg.p, from: msg.from, until: msg.until };
      this.broke = null;
      this.stage = 0;
    } else {
      this.watch = null;
      this.broke = { p: msg.p, at: now };
      this.onSound("snap", this.def.hole);
    }
  }

  // Each frame. now: the server's clock. open: the door is.
  update(now: number, dt: number, open: boolean): void {
    let speed = 3.2; // how fast its head follows
    let gape = 0;
    let wake = 0;
    let lit = 0;
    const w = this.watch;
    if (w && (open || now > w.until + 600)) {
      this.watch = null;
      this.done = now;
    }
    if (this.watch && w) {
      const s = (now - w.from) / 1000;
      const whole = w.until - w.from;
      const t = (now - w.from) / whole;
      const face = this.aim.set(w.p[0], w.p[1] + EYES, w.p[2]);
      wake = 1;
      lit = t * this.def.lamps.length;
      if (this.stage === 0) {
        this.stage = 1;
        if (s < 1) this.onSound("wake", this.def.hole);
      }
      // Out of the wall, then round you from one side to the other.
      const come = smooth(s / 2.2);
      const a = Math.sin(s * 0.62 - 0.4) * 1.05 * smooth((s - 1.6) / 2);
      let far = 1.95 + 0.14 * Math.sin(s * 1.3);
      let high = 0.32 + 0.16 * Math.sin(s * 0.93);
      const near = lunges(whole).map((k) => s - (k * whole) / 1000);
      near.forEach((q, i) => {
        if (q < -0.7 || q > LUNGE.out + LUNGE.stay + LUNGE.back) return;
        if (q < 0) return void (far += 0.42 * smooth((q + 0.7) / 0.6), (high += 0.2 * smooth((q + 0.7) / 0.6)), (speed = 5)); // (it draws back first)
        const held = q < LUNGE.out + LUNGE.stay ? 1 : 1 - smooth((q - LUNGE.out - LUNGE.stay) / LUNGE.back);
        far += (1.24 - far) * held;
        high += (0.02 - high) * held;
        gape = Math.max(gape, held);
        speed = q < LUNGE.out + 0.1 ? 26 : 6;
        if (this.stage < i + 2) {
          this.stage = i + 2;
          this.onSound("lunge", w.p);
        }
      });
      // At last it bows.
      const left = (w.until - now) / 1000;
      if (left < 1.1) {
        high -= 0.5 * smooth((1.1 - left) / 0.8);
        if (this.stage < 9) {
          this.stage = 9;
          this.onSound("bow", w.p);
        }
      }
      const [c, k] = [Math.cos(a), Math.sin(a)];
      const [ox, oz] = [-this.out.x, -this.out.z]; // from you to the wall
      this.goal.set(face.x + (ox * c - oz * k) * far, face.y + high, face.z + (oz * c + ox * k) * far);
      // (With your nose to the wall there's no room between you and it: then
      // it looks down at you from above.)
      const room = this.spot.copy(this.goal).sub(this.hole).dot(this.out);
      if (room < CLEAR) this.goal.addScaledVector(this.out, CLEAR - room).y += (CLEAR - room) * 0.9;
      if (come < 1) this.goal.lerp(this.point(1.3, -0.35), 1 - come);
      if (left < 1.1) this.aim.y -= 1.6 * smooth((1.1 - left) / 0.8);
    } else if (this.broke && now - this.broke.at < 1500) {
      // You moved: snap! And back up it goes.
      const s = (now - this.broke.at) / 1000;
      wake = 1 - smooth((s - 0.6) / 0.9);
      if (s < 0.34) {
        this.aim.set(this.broke.p[0], this.broke.p[1] + EYES, this.broke.p[2]);
        this.goal.copy(this.aim).addScaledVector(this.out, -1.2);
        gape = 1;
        speed = 24;
      } else {
        this.rest();
        speed = 4.5;
      }
    } else {
      // Keeping an eye on whoever goes in, then stone again.
      const s = (now - this.done) / 1000;
      this.rest();
      if (s < 4) this.goal.copy(this.point(1.1, 0.1));
      wake = s < 4 ? 1 : 1 - smooth((s - 4) / 2);
      lit = open ? 99 : 0;
      speed = 2;
      if (wake === 0 && this.wake < 0.002 && this.at.distanceToSquared(this.goal) < 1e-6 && this.lit === Math.floor(lit)) return; // (nothing moves)
    }
    this.at.lerp(this.goal, 1 - Math.exp(-dt * speed));
    this.look.lerp(this.aim, 1 - Math.exp(-dt * speed * 1.3));
    this.gape += (gape - this.gape) * (1 - Math.exp(-dt * 18));
    this.wake += (wake - this.wake) * (1 - Math.exp(-dt * 5));
    // A flick of the tongue every second or so.
    const lick = this.wake > 0.5 ? Math.max(0, Math.sin(now * 0.0043) * 1.6 - 0.75) * (0.8 + 0.2 * Math.sin(now * 0.06)) : 0;
    this.tongue.scale.z = Math.max(0.001, lick);
    this.tongue.visible = lick > 0.01;
    this.tongue.rotation.x = Math.sin(now * 0.05) * 0.22;
    this.show(Math.floor(lit));
    this.pose();
  }

  // A spot in front of the hole: this far out, this much higher.
  private spot = new THREE.Vector3();
  private point(out: number, up: number): THREE.Vector3 {
    return this.spot.copy(this.hole).addScaledVector(this.out, out).add(UP.clone().multiplyScalar(up));
  }
  private rest(): void {
    this.goal.copy(this.point(0.5, -0.03));
    this.aim.copy(this.point(4, -1.7));
  }

  private show(n: number): void {
    if (n === this.lit) return;
    this.lit = n;
    for (let i = 0; i < this.def.lamps.length; i++) this.lamps.setColorAt(i, i < n ? LIT : UNLIT);
    this.lamps.instanceColor!.needsUpdate = true;
  }

  private z = new THREE.Vector3();
  private x = new THREE.Vector3();
  private y = new THREE.Vector3();
  private p = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private c = new THREE.Vector3();
  private pose(): void {
    const { parts, x, y, z, p, a, b, c, at } = this;
    this.eyes.color.set("#0c1f16").lerp(EYE, this.wake);
    if (!parts) return;
    // The head faces what it looks at.
    z.copy(this.look).sub(at).normalize();
    x.crossVectors(UP, z).normalize();
    y.crossVectors(z, x);
    parts.head.matrixAutoUpdate = false;
    parts.head.matrix.makeBasis(x, y, z).scale(BIG).setPosition(at);
    parts.head.matrixWorldNeedsUpdate = true;
    parts.jaw.rotation.x = 0.06 + this.gape * 0.62;
    // The neck: a curve out of the wall, over, and into the back of the head.
    a.copy(this.hole).addScaledVector(this.out, -0.5);
    const far = a.distanceTo(at);
    b.copy(a).addScaledVector(this.out, 0.5 + far * 0.38);
    b.y += 0.12 * far;
    c.copy(at).addScaledVector(z, -(0.12 + far * 0.4));
    c.y += 0.1 * far;
    // (How long it comes out, for the bones' stretch along it.)
    let long = 0;
    const prev = this.goalTmp.copy(a);
    for (let i = 1; i <= 12; i++) {
      bezier(p, a, b, c, at, i / 12);
      long += p.distanceTo(prev);
      prev.copy(p);
    }
    const stretch = long / NECK;
    for (let i = 0; i < BONES; i++) {
      const t = i / (BONES - 1);
      bezier(prev, a, b, c, at, Math.max(0, t - 0.02));
      bezier(p, a, b, c, at, Math.min(1, t + 0.02));
      z.copy(p).sub(prev).normalize();
      x.crossVectors(UP, z);
      if (x.lengthSq() < 0.02) x.crossVectors(this.out, z).negate();
      x.normalize();
      y.crossVectors(z, x);
      bezier(p, a, b, c, at, t);
      parts.neck.skeleton.bones[i].matrixWorld.makeBasis(x, y, this.zs.copy(z).multiplyScalar(stretch)).setPosition(p);
    }
  }
  private goalTmp = new THREE.Vector3();
  private zs = new THREE.Vector3();
}

const BIG = new THREE.Vector3(HEAD, HEAD, HEAD);
const UP = new THREE.Vector3(0, 1, 0);
const EYE = new THREE.Color("#a8f06a").multiplyScalar(1.25);
const LIT = new THREE.Color("#5fffa8").multiplyScalar(1.6);
const UNLIT = new THREE.Color("#12281d");

function bezier(into: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, t: number): void {
  const u = 1 - t;
  const [i, j, k, l] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  into.set(a.x * i + b.x * j + c.x * k + d.x * l, a.y * i + b.y * j + c.y * k + d.y * l, a.z * i + b.z * j + c.z * k + d.z * l);
}
