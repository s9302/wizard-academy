// The Thumping Willow's branches: they sway, rear up, and come down on you.
//
// Game-dev notes:
// - The server says which branch lands where, and when (rooms/Willow.ts).
//   Everything in between follows from the clock, so it's the same blow on
//   everyone's screen, however late the message came in.
// - A branch is one bent tube with a row of bones in it. Its shape is a curve
//   from the trunk to its fist, and the curve bulges by just as much as it
//   takes to keep the branch as long as it is.
// - Its leaves have bones of their own, that go where the branch goes but stay
//   upright: that way they always hang down, and trail behind a little.
// - Whether it hit you is decided here, on your own computer, like everything
//   about how you move: what you saw is what you get.

import * as THREE from "three";
import { PLAYER_RADIUS } from "../../../shared/src/constants.ts";
import type { Vec3, WhipMsg } from "../../../shared/src/protocol.ts";
import { BLOW, FIST, WHIP, type Willow as Tree } from "../../../shared/src/levels/willow.ts";

export const BONES = 12; // per branch: this many for its wood, and as many for its leaves
const FEET = 0.9; // from the middle of you to your feet
const LANDS = 0.62; // m above the ground: the middle of a fist that's hit it
const LATE = 350; // ms: later than this (the game was stuck), a blow has missed
const SPARED = 700; // ms you can't be hit again
const TRUNK = 2.6; // m: closer to its middle, you're inside the tree, or in its doorway

// How a branch is held: which way (radians), how high its fist is, seen from
// where it leaves the trunk (radians), and how far off (m).
type Pose = { yaw: number; lean: number; far: number };
type Limb = {
  out: THREE.Vector3; // where it leaves the trunk, from the middle of the mesh
  held: Pose; // right now
  from: Pose; // when its blow began, or was called off
  blow: { to: Vec3; at: number; down: Pose; stage: number } | null;
  freed: number; // when it was called off
  trail: THREE.Vector3[]; // where its leaves would like to be
};

const REARED = { lean: 1.02, far: 7.7 };
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from)); // the short way round
const blend = (a: Pose, b: Pose, k: number): Pose => ({ yaw: a.yaw + turn(a.yaw, b.yaw) * k, lean: mix(a.lean, b.lean, k), far: mix(a.far, b.far, k) });

// The curve of a branch held like this: x outward, y up, from where it leaves
// the trunk; BONES spots along it, evenly spaced. Returns its length (a bit
// more than usual, if it has to stretch).
const PARTS = 24;
const px = new Float32Array(PARTS + 1);
const py = new Float32Array(PARTS + 1);
export function curve(p: { lean: number; far: number }, x: Float32Array, y: Float32Array): number {
  const long = Math.max(WHIP.long, p.far * 1.004);
  const slack = long / p.far;
  // It leaves the trunk higher than straight at the fist, and comes down on it.
  const bow = Math.min(1.5, Math.sqrt(6 * (slack - 1)) * 0.9);
  const lift = Math.min(0.3, (slack - 1) * 0.4);
  const [a, b] = [p.lean + bow + lift, p.lean - bow + lift];
  const [ex, ey] = [Math.cos(p.lean) * p.far, Math.sin(p.lean) * p.far];
  const [ax, ay, bx, by] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  const draw = (k: number): number => {
    let sum = 0;
    for (let i = 0; i <= PARTS; i++) {
      const t = i / PARTS;
      const u = 1 - t;
      const [c1, c2, c3] = [3 * u * u * t, 3 * u * t * t, t * t * t];
      px[i] = c1 * ax * k + c2 * (ex - bx * k) + c3 * ex;
      py[i] = c1 * ay * k + c2 * (ey - by * k) + c3 * ey;
      if (i) sum += Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
    }
    return sum;
  };
  let [lo, hi] = [0, long * 1.5];
  for (let i = 0; i < 13; i++) {
    const k = (lo + hi) / 2;
    if (draw(k) < long) lo = k;
    else hi = k;
  }
  const whole = draw((lo + hi) / 2);
  let [i, gone] = [1, 0];
  for (let n = 0; n < BONES; n++) {
    const want = (whole * n) / (BONES - 1);
    let step = Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
    while (i < PARTS && gone + step < want) {
      gone += step;
      i++;
      step = Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
    }
    const k = Math.min(1, (want - gone) / (step || 1));
    x[n] = mix(px[i - 1], px[i], k);
    y[n] = mix(py[i - 1], py[i], k);
  }
  return whole;
}

// Its branches as one mesh: `one` (lying along +z), as many times as it has
// branches, each corner tied to the two nearest bones. foliage: the pattern
// number of leaves (aSurf.x).
export function branches(one: THREE.BufferGeometry, material: THREE.Material, count: number, foliage: number): THREE.SkinnedMesh {
  const n = one.getAttribute("position").count;
  const g = new THREE.BufferGeometry();
  const times = <T extends THREE.TypedArray>(a: T): T => {
    const all = new (a.constructor as new (n: number) => T)(a.length * count);
    for (let i = 0; i < count; i++) all.set(a as never, a.length * i);
    return all;
  };
  for (const [name, a] of Object.entries(one.attributes)) {
    if (a instanceof THREE.InterleavedBufferAttribute) g.setAttribute(name, new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(times(a.data.array), a.data.stride), a.itemSize, a.offset, a.normalized));
    else g.setAttribute(name, new THREE.BufferAttribute(times((a as THREE.BufferAttribute).array), a.itemSize, a.normalized));
  }
  const bones = new Uint16Array(n * count * 4);
  const weights = new Float32Array(n * count * 4);
  const pos = one.getAttribute("position");
  const surf = one.getAttribute("aSurf");
  for (let i = 0; i < n * count; i++) {
    const v = i % n;
    const at = Math.max(0, Math.min(1, pos.getZ(v) / WHIP.long)) * (BONES - 1);
    const b = Math.min(BONES - 2, Math.floor(at));
    const first = (Math.floor(i / n) * 2 + (surf.getX(v) === foliage ? 1 : 0)) * BONES;
    bones[i * 4] = first + b;
    bones[i * 4 + 1] = first + b + 1;
    weights[i * 4] = 1 - (at - b);
    weights[i * 4 + 1] = at - b;
  }
  g.setAttribute("skinIndex", new THREE.BufferAttribute(bones, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
  const index = one.index!;
  const all = new Uint32Array(index.count * count);
  for (let i = 0; i < all.length; i++) all[i] = index.getX(i % index.count) + Math.floor(i / index.count) * n;
  g.setIndex(new THREE.BufferAttribute(all, 1));
  one.dispose();

  const rest: THREE.Matrix4[] = [];
  const list: THREE.Bone[] = [];
  for (let i = 0; i < count * 2 * BONES; i++) {
    rest.push(new THREE.Matrix4().makeTranslation(0, 0, (-WHIP.long * (i % BONES)) / (BONES - 1)));
    list.push(new THREE.Bone());
  }
  const mesh = new THREE.SkinnedMesh(g, material);
  mesh.name = "willow branches";
  mesh.bindMode = THREE.DetachedBindMode; // (the bones aren't in the scene: they're set by hand, in the mesh's own terms)
  mesh.bind(new THREE.Skeleton(list, rest), new THREE.Matrix4());
  // Whatever they do, they stay within this.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 12.5);
  mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-11.5, -6, -11.5), new THREE.Vector3(11.5, 10, 11.5));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export class Willow {
  readonly tree: Tree;
  readonly mesh: THREE.SkinnedMesh | null;
  readonly limbs: Limb[];
  private last = 0;
  private calm = 0; // 0 awake .. 1 holding still
  private spared = 0;
  // A branch creaks back; it comes down; it hits something here.
  onRear: (at: Vec3) => void = () => {};
  onSwing: (at: Vec3) => void = () => {};
  onThump: (at: Vec3, ground: boolean) => void = () => {};
  onHit: (away: [number, number]) => void = () => {};

  // draw: makes its branches (nothing, in the tests).
  constructor(tree: Tree, draw: (count: number) => THREE.SkinnedMesh | null = () => null) {
    this.tree = tree;
    this.mesh = draw(tree.limbs.length);
    this.mesh?.position.set(tree.pos[0], tree.pos[1] + WHIP.up, tree.pos[2]);
    this.limbs = tree.limbs.map((yaw, i) => {
      const held = this.idle(i, 0);
      return { out: new THREE.Vector3(Math.sin(yaw) * WHIP.out, 0, Math.cos(yaw) * WHIP.out), held, from: held, blow: null, freed: -1e9, trail: [] };
    });
    this.pose(0);
  }

  // What the space they need is, for occlusion.ts.
  get box(): THREE.Box3 {
    const [x, y, z] = this.tree.pos;
    return new THREE.Box3(new THREE.Vector3(x - 11.5, y, z - 11.5), new THREE.Vector3(x + 11.5, y + 15, z + 11.5));
  }

  strike(msg: WhipMsg, now: number): void {
    const l = this.limbs[msg.limb];
    if (!l || now > msg.at + BLOW.rest * 1000) return;
    const { pos } = this.tree;
    // Where that is from the branch's own shoulder.
    const x = msg.to[0] - pos[0] - l.out.x;
    const z = msg.to[2] - pos[2] - l.out.z;
    const y = Math.max(msg.to[1] - pos[1], LANDS) - WHIP.up;
    const flat = Math.hypot(x, z);
    l.from = l.held;
    l.blow = { to: msg.to, at: msg.at, down: { yaw: Math.atan2(x, z), lean: Math.atan2(y, flat), far: Math.min(WHIP.long * 1.12, Math.hypot(flat, y)) }, stage: 0 };
  }

  // Each frame. me: where you are (null: you can't be hit). still: its knot's
  // been pressed. size: how big you are.
  update(now: number, dt: number, me: Vec3 | null, still: boolean, size = 1): void {
    this.calm += ((still ? 1 : 0) - this.calm) * Math.min(1, dt * 2.5);
    const before = this.last && now - this.last < LATE ? this.last : now;
    this.last = now;
    for (let i = 0; i < this.limbs.length; i++) {
      const l = this.limbs[i];
      const b = l.blow;
      if (b && still && now < b.at) {
        l.blow = null; // (just in time)
        l.from = l.held;
        l.freed = now;
      } else if (b) {
        this.stages(l, b, now);
        // Did it get you, anywhere between the last frame and this one?
        if (me && now > b.at - BLOW.slam * 600 && before < b.at + 100 && now > this.spared) {
          for (let t = Math.min(now, b.at + 100); t >= before - 1; t -= 16) if (this.touches(l, this.held(i, t), me, size)) return this.hit(me, now), this.finish(now, dt);
        }
        if (now > b.at + (BLOW.rest + BLOW.back) * 1000) l.blow = null;
      }
    }
    this.finish(now, dt);
  }

  private finish(now: number, dt: number): void {
    for (let i = 0; i < this.limbs.length; i++) this.limbs[i].held = this.held(i, now);
    this.pose(dt);
  }

  // Its sounds and its dust, each once.
  private stages(l: Limb, b: NonNullable<Limb["blow"]>, now: number): void {
    const { pos } = this.tree;
    if (b.stage === 0) {
      b.stage = 1;
      if (now < b.at - BLOW.slam * 1000) this.onRear([pos[0] + l.out.x * 2, pos[1] + WHIP.up + 3, pos[2] + l.out.z * 2]);
    }
    if (b.stage === 1 && now > b.at - BLOW.slam * 1000 - 60) {
      b.stage = 2;
      if (now < b.at) this.onSwing([(pos[0] + b.to[0]) / 2, pos[1] + WHIP.up, (pos[2] + b.to[2]) / 2]);
    }
    if (b.stage === 2 && now >= b.at) {
      b.stage = 3;
      if (now < b.at + LATE) this.onThump(b.to, b.to[1] < pos[1] + 0.5);
    }
  }

  private hit(me: Vec3, now: number): void {
    this.spared = now + SPARED;
    const [x, z] = [me[0] - this.tree.pos[0], me[2] - this.tree.pos[2]];
    const far = Math.hypot(x, z) || 1;
    this.onHit([x / far, z / far]);
  }

  private bx = new Float32Array(BONES);
  private by = new Float32Array(BONES);

  private touches(l: Limb, p: Pose, me: Vec3, size: number): boolean {
    const { pos } = this.tree;
    const feet = me[1] - FEET;
    if (feet < pos[1] - 0.6 || Math.hypot(me[0] - pos[0], me[2] - pos[2]) < TRUNK) return false;
    // The ground shakes where the fist lands: jump, or be thrown.
    const b = l.blow!;
    if (p.lean === b.down.lean && b.to[1] < pos[1] + 0.5 && feet < pos[1] + 1 && Math.hypot(me[0] - b.to[0], me[2] - b.to[2]) < FIST) return true;
    curve(p, this.bx, this.by);
    const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
    for (let i = 4; i < BONES * 2 - 1; i++) {
      const [a, k] = [Math.floor(i / 2), (i % 2) / 2];
      const out = mix(this.bx[a], this.bx[Math.min(BONES - 1, a + 1)], k);
      const y = pos[1] + WHIP.up + mix(this.by[a], this.by[Math.min(BONES - 1, a + 1)], k);
      const up = Math.max(0, y - feet - 1.6 * size, feet + 0.2 - y);
      const near = Math.hypot(pos[0] + l.out.x + s * out - me[0], up, pos[2] + l.out.z + c * out - me[2]);
      if (near < (i > BONES * 2 - 5 ? 1.15 : 0.7) + PLAYER_RADIUS * (size - 1)) return true;
    }
    return false;
  }

  // How branch i is held when nothing's going on.
  private idle(i: number, now: number): Pose {
    const t = now / 1000;
    const loose = 1 - 0.85 * this.calm;
    return {
      yaw: this.tree.limbs[i] + loose * (0.16 * Math.sin(t * 0.47 + i * 2.1) + 0.05 * Math.sin(t * 1.31 + i)),
      lean: mix(0.24, 0.02, this.calm) + loose * 0.11 * Math.sin(t * 0.71 + i * 1.7) + 0.05 * Math.sin(i * 2.6),
      far: mix(5.3, 5.0, this.calm) + loose * 0.4 * Math.sin(t * 0.59 + i * 2.9) + 0.3 * Math.sin(i * 1.9),
    };
  }

  private held(i: number, now: number): Pose {
    const l = this.limbs[i];
    const idle = this.idle(i, now);
    const b = l.blow;
    if (!b) return blend(l.from, idle, smooth((now - l.freed) / 1400));
    const up = { yaw: b.down.yaw, ...REARED };
    const s = (now - b.at) / 1000; // before or after it lands
    if (s < -BLOW.slam) {
      const t = 1 + (s + BLOW.slam) / BLOW.lift;
      // Up, and then a little further still, trembling.
      const p = blend(l.from, up, smooth(t / 0.8));
      const tense = smooth((t - 0.6) / 0.4);
      p.lean += tense * (0.1 + 0.012 * Math.sin(now * 0.05));
      return p;
    }
    if (s < 0) {
      const t = 1 + s / BLOW.slam;
      const p = blend({ ...up, lean: up.lean + 0.1 }, b.down, t ** 2.2);
      p.far += 0.9 * Math.sin(Math.PI * t) * t; // (reaching out as it falls)
      p.far = Math.min(p.far, WHIP.long * 1.12);
      return p;
    }
    if (s < 0.03) return b.down;
    if (s < BLOW.rest) {
      const t = s - 0.03;
      return { ...b.down, lean: b.down.lean + 0.09 * Math.exp(-6 * t) * Math.abs(Math.sin(t * 13)) };
    }
    return blend(b.down, idle, smooth((s - BLOW.rest) / BLOW.back));
  }

  // Puts the bones where the branches are.
  private spot = new THREE.Vector3();
  private pose(dt: number): void {
    const { mesh } = this;
    if (!mesh) return;
    const lag = dt > 0 ? 1 - Math.exp(-dt / 0.16) : 1;
    for (let n = 0; n < this.limbs.length; n++) {
      const l = this.limbs[n];
      const { bx, by, spot } = this;
      const stretch = curve(l.held, bx, by) / WHIP.long;
      const [s, c] = [Math.sin(l.held.yaw), Math.cos(l.held.yaw)];
      for (let i = 0; i < BONES; i++) {
        spot.set(l.out.x + s * bx[i], by[i], l.out.z + c * bx[i]);
        // The wood points the way the curve runs.
        const [a, b] = [Math.max(0, i - 1), Math.min(BONES - 1, i + 1)];
        const run = Math.hypot(bx[b] - bx[a], by[b] - by[a]) || 1;
        const [f, u] = [(bx[b] - bx[a]) / run, (by[b] - by[a]) / run]; // forward, up
        mesh.skeleton.bones[n * 2 * BONES + i].matrixWorld.set(
          c, -s * u, s * f * stretch, spot.x,
          0, f, u * stretch, spot.y,
          -s, -c * u, c * f * stretch, spot.z,
          0, 0, 0, 1,
        );
        // Its leaves hang down, trail behind, and lie flat on the ground.
        const t = (l.trail[i] ??= spot.clone());
        t.lerp(spot, lag);
        const k = 0.6 * Math.min(1, 1.8 / (Math.hypot(spot.x - t.x, spot.z - t.z) || 1));
        const [dx, dy, dz] = [(spot.x - t.x) * k, Math.max(-0.7, Math.min(0.25, (spot.y - t.y) * 0.4)), (spot.z - t.z) * k];
        const room = Math.max(0.12, Math.min(1, (spot.y + WHIP.up) / 2.4));
        const wide = 1 + (1 - room) * 0.9;
        mesh.skeleton.bones[(n * 2 + 1) * BONES + i].matrixWorld.set(
          c * wide, dx, s * wide, spot.x,
          0, (1 + dy) * room, 0, spot.y,
          -s * wide, dz, c * wide, spot.z,
          0, 0, 0, 1,
        );
      }
    }
  }
}
