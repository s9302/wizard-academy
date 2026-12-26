// How the Basilisk moves: twenty meters of snake.
//
// A snake's body goes where its head went. So this remembers the path its head
// took over the floor (with a wave to either side put into it as it's laid
// down, which is what makes it look like slithering: the wave stays where it
// is, and the body slides along it), and puts every joint of the spine on that
// path, each a bit further back than the last. Only its neck is off the
// ground: a curve from the floor up to the head, and what the head does
// (rear up, lunge, sweep) is all in where that curve ends.
//
// The joints all hang straight from the body (models/monsters.py), so each is
// simply put where it belongs, turned the way the spine goes there.

import * as THREE from "three";
import { BASILISK, BOSSES } from "../../../shared/src/bosses.ts";
import type { Pipe } from "../../../shared/src/levels/types.ts";
import { Creature, type Doing, type Joints } from "./creature.ts";
import { clamp, easing, mix, smooth, table } from "./ease.ts";

// Where its head is, from where the server has it: forward, up (from its
// middle, 1.7 m), tipped down, the jaw open.
type Hold = { go: number; up: number; tip: number; jaw: number };
const REST: Hold = { go: 0, up: 1.2, tip: 0.12, jaw: 0.05 };
const HOLDS: Record<string, { up: Hold; hit: Hold }> = {
  // Its head comes down like a hammer.
  slam: { up: { go: -1.2, up: 2.9, tip: 0.3, jaw: 0.3 }, hit: { go: 2.2, up: -0.95, tip: 0.25, jaw: 0.15 } },
  // Coiled back; then the bite (all the way there).
  leap: { up: { go: -2.4, up: 1.3, tip: -0.05, jaw: 0.75 }, hit: { go: 0.8, up: -0.55, tip: 0.1, jaw: 1.05 } },
  breath: { up: { go: -1.1, up: 2, tip: -0.15, jaw: 0.5 }, hit: { go: 1.2, up: 0.7, tip: 0.12, jaw: 0.95 } },
  call: { up: { go: -0.6, up: 2.6, tip: -0.35, jaw: 0.4 }, hit: { go: 0.6, up: 0.5, tip: 0.3, jaw: 0.8 } },
  gaze: { up: { go: -0.7, up: 1.7, tip: 0.05, jaw: 0.12 }, hit: { go: 0.7, up: 1.2, tip: 0.15, jaw: 0.35 } },
};

// How high its middle is where it lies on the floor, by how far down its body.
const lies = table([[0, 0.42], [2.5, 0.64], [5, 0.78], [9, 0.78], [13, 0.56], [17, 0.22], [19.5, 0.07]]);
const LIFTED = 5.6; // so much of it can be off the ground (m)
const WAVE = 0.95; // m to either side
const WAVES = 0.62; // radians per meter
const STEP = 0.3; // m between remembered spots

type Spot = { x: number; y: number; z: number; sx: number; sz: number; wave: number; calm: number };

const v = new THREE.Vector3();
const head = new THREE.Vector3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const m = new THREE.Matrix4();
const HEIGHT = BOSSES.basilisk.height;

export class Serpent extends Creature {
  blind = false; // Fawkes has been at its eyes
  open = 0; // its eyes: 0 as always .. 1 wide open (don't look)
  // Spots along its body, in the world (for where your shots go).
  readonly along: THREE.Vector3[];
  private readonly spine: THREE.Object3D[];
  private readonly gap: number;
  private readonly pipes: Pipe[];
  private been: Spot[] = []; // newest first
  private gone = 0; // how far it has come (m)
  private at = { x: 0, y: 0, z: 0, yaw: 0 };
  private floor: number | null = null;
  private hold: Hold = { ...REST };
  private calm = 0; // no waves (in a pipe)
  private line: THREE.Vector3[] = []; // its middle, from the head back
  private far: number[] = []; // how far along it each of those is
  private side = new THREE.Vector3(1, 0, 0);
  private openUntil = 0;

  constructor(joints: Joints, spine: { joints: number; gap: number }, pipes: Pipe[] = []) {
    super(joints, 700);
    this.gap = spine.gap;
    this.spine = Array.from({ length: spine.joints }, (_, i) => joints[`spine${i}`]);
    this.along = this.spine.map(() => new THREE.Vector3());
    this.pipes = pipes;
  }

  override land(now: number): boolean {
    const gaze = this.act.kind === "gaze";
    const landed = super.land(now);
    if (landed && gaze) this.openUntil = now + BASILISK.gazeMs;
    return landed;
  }

  // Is it staring right now?
  staring(now: number): boolean {
    return now < this.openUntil;
  }

  // 0 out in the open .. 1 stretched out flat, in (or going into) a pipe.
  private inPipe(x: number, z: number): number {
    let flat = 0;
    for (const p of this.pipes) {
      const [s, k] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      const [dx, dz] = [x - p.pos[0], z - p.pos[2]];
      const out = dx * s + dz * k;
      if (Math.abs(dx * k - dz * s) < 1.9) flat = Math.max(flat, 1 - smooth((out - 1.5) / 2.5));
    }
    return flat;
  }

  // Lying straight back from here.
  private lay(x: number, z: number, yaw: number, floor: number): void {
    this.been.length = 0;
    const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
    for (let i = 0; i * STEP < BASILISK.long + 3; i++) {
      const [px, pz] = [x + s * i * STEP, z + k * i * STEP];
      this.been.push(this.spot(px, floor, pz, k, -s, this.gone - i * STEP, this.inPipe(px, pz)));
    }
  }

  private spot(x: number, floor: number, z: number, sx: number, sz: number, gone: number, flat: number): Spot {
    return { x, y: mix(floor, floor + HEIGHT - 0.8, flat), z, sx, sz, wave: Math.sin(gone * WAVES), calm: 1 - flat };
  }

  protected move(d: Doing): void {
    const { been, at } = this;
    if (this.floor === null) this.floor = d.y - HEIGHT;
    const under = d.ground?.(d.x, d.y, d.z, 0.4, 5) ?? null;
    if (under !== null) this.floor += (under - this.floor) * easing(20, d.dt);
    const flat = this.inPipe(d.x, d.z);
    const last = been[0];
    const moved = last ? Math.hypot(d.x - last.x, d.z - last.z) : Infinity;
    if (moved > 4) this.lay(d.x, d.z, d.yaw, this.floor);
    else if (moved > STEP) {
      const [dx, dz] = [(d.x - last.x) / moved, (d.z - last.z) / moved];
      // (Several, if it came far this frame.)
      const n = Math.max(1, Math.round(moved / STEP));
      const from = { ...last };
      for (let i = 1; i <= n; i++) {
        this.gone += moved / n;
        been.unshift(this.spot(mix(from.x, d.x, i / n), this.floor, mix(from.z, d.z, i / n), -dz, dx, this.gone, flat));
      }
      been.length = Math.min(been.length, Math.ceil((BASILISK.long + 4) / STEP) + 6);
    }
    [at.x, at.y, at.z, at.yaw] = [d.x, d.y, d.z, d.yaw];
    this.calm += (flat - this.calm) * easing(10, d.dt);

    // What its head is doing.
    const { act, t } = this;
    const how = HOLDS[act.kind];
    if (act.kind === "leap" && d.y - this.floor > HEIGHT + 0.15) act.sustain(d.now);
    const stare = this.staring(d.now);
    if (stare) act.sustain(d.now);
    this.open += ((this.blind ? 0 : stare ? 1 : act.kind === "gaze" ? act.up * 0.45 : 0) - this.open) * easing(stare ? 16 : 6, d.dt);
    const k = easing(26, d.dt);
    for (const ch of ["go", "up", "tip", "jaw"] as const) {
      const r = REST[ch];
      const want = how ? act.mix(r, how.up[ch], how.hit[ch]) : r;
      this.hold[ch] += (want * (ch === "jaw" ? 1 : 1 - this.calm) - this.hold[ch]) * k;
    }
    const idle = 1 - Math.max(act.up, act.hit);
    const wild = this.blind ? 2.2 : 1;
    // Swaying, and nodding along with its slithering.
    const sway = (0.28 * Math.sin(t * 0.9 * wild) + 0.12 * Math.sin(t * 2.3 * wild)) * idle * wild * (1 - this.calm) + 0.35 * Math.sin(this.gone * WAVES) * clamp(this.speed / 4, 0, 1) * (1 - this.calm);
    this.pose(this.hold.go + this.jolt.x * -0.5, this.hold.up + (0.1 * Math.sin(t * 1.3) * idle + this.jolt.x * 0.4) * (1 - this.calm), sway, this.hold.tip - this.jolt.x * 0.5, 0);

    const { j } = this;
    j.jaw.rotation.x = -this.hold.jaw - (idle > 0.6 && Math.sin(t * 0.7) > 0.93 ? 0.12 : 0);
    j.eyes.scale.setScalar(this.blind ? 0.001 : 1);
    j.glare.scale.setScalar(Math.max(0.001, this.open * (1 + 0.12 * Math.sin(t * 31))));
    j.fire.scale.setScalar(Math.max(0.001, act.kind === "breath" ? act.up * 1.5 : 0));
  }

  // Lay out all of it. go, up, side: the head, from the middle of it; tip: down;
  // roll: over.
  private pose(go: number, up: number, side: number, tip: number, roll: number): void {
    const { at, been, line, far, spine, gap } = this;
    const [sin, cos] = [Math.sin(at.yaw), Math.cos(at.yaw)];
    const floor = this.floor ?? at.y - HEIGHT;
    head.set(at.x - sin * go + cos * side, at.y + up, at.z - cos * go - sin * side);
    // The line it lies along: the path it took, on the floor...
    line.length = far.length = 0;
    let gone = Math.max(0, go);
    let [px, pz] = [at.x, at.z];
    const ground: { p: THREE.Vector3; s: number }[] = [];
    for (const s of been) {
      gone += Math.hypot(s.x - px, s.z - pz);
      [px, pz] = [s.x, s.z];
      const sideways = WAVE * s.wave * s.calm * smooth((gone - 1) / 5) * (1 - 0.45 * smooth((gone - 11) / 9));
      ground.push({ p: new THREE.Vector3(s.x + s.sx * sideways, s.y + lies(gone), s.z + s.sz * sideways), s: gone });
    }
    // ...and from there up to the head, in a curve.
    const lift = Math.max(0, head.y - floor - 0.5);
    const long = clamp(1.6 + lift * 1.25 + Math.max(0, go) * 0.3, 1.2, LIFTED);
    let i = ground.findIndex((g) => g.s > long);
    if (i < 1) i = Math.min(4, ground.length - 1);
    a.copy(ground[i].p);
    b.subVectors(ground[i].p, ground[Math.min(ground.length - 1, i + 3)].p).normalize(); // the way it goes there
    const reach = head.distanceTo(a);
    // (Level behind the head, and level where it leaves the floor: an S.)
    c.set(sin * Math.cos(tip), Math.sin(tip), cos * Math.cos(tip));
    const [p1, p2] = [head.clone().addScaledVector(c, reach * 0.42), a.clone().addScaledVector(b, reach * 0.45)];
    const push = (p: THREE.Vector3) => {
      const before = line.at(-1);
      far.push(before ? far[far.length - 1] + before.distanceTo(p) : 0);
      line.push(p);
    };
    for (let n = 0; n <= 12; n++) {
      const [q, u] = [n / 12, 1 - n / 12];
      push(new THREE.Vector3().addScaledVector(head, u * u * u).addScaledVector(p1, 3 * u * u * q).addScaledVector(p2, 3 * u * q * q).addScaledVector(a, q * q * q));
    }
    for (const g of ground.slice(i + 1)) push(g.p);

    // Each joint where it belongs on that line.
    for (const [n, o] of spine.entries()) {
      const s = n * gap;
      this.point(s, v);
      this.along[n].copy(v);
      this.point(Math.max(0, s - 0.5), a);
      this.point(s + 0.5, b);
      this.put(o, v, Z.subVectors(b, a), roll);
    }
    // The head: the way it faces, tipped.
    this.put(this.j.head, head, c, roll);
  }

  // The line, `s` meters from the head.
  private point(s: number, out: THREE.Vector3): void {
    const { line, far } = this;
    let i = 1;
    while (i < far.length - 1 && far[i] < s) i++;
    const k = (s - far[i - 1]) / Math.max(1e-4, far[i] - far[i - 1]);
    out.lerpVectors(line[i - 1], line[i], k); // (past the end: straight on)
  }

  // back: the way its tail is.
  private put(o: THREE.Object3D, p: THREE.Vector3, back: THREE.Vector3, roll: number): void {
    const { at } = this;
    const [sin, cos] = [Math.sin(at.yaw), Math.cos(at.yaw)];
    // From the world to its own space.
    const own = (w: THREE.Vector3, shift: boolean, to: THREE.Vector3) => {
      const [x, y, z] = shift ? [w.x - at.x, w.y - at.y, w.z - at.z] : [w.x, w.y, w.z];
      return to.set(x * cos - z * sin, y, x * sin + z * cos);
    };
    own(p, true, o.position);
    own(back, false, Z).normalize();
    X.set(0, 1, 0).cross(Z);
    if (X.lengthSq() < 0.02) X.copy(this.side);
    X.normalize();
    this.side.copy(X);
    Y.crossVectors(Z, X);
    if (roll) {
      X.multiplyScalar(Math.cos(roll)).addScaledVector(Y, Math.sin(roll));
      Y.crossVectors(Z, X);
    }
    o.quaternion.setFromRotationMatrix(m.makeBasis(X, Y, Z));
  }

  // It rears up as high as it can, sways there, and comes down like a tree.
  override fall(ms: number, floor: number): void {
    const dt = this.passed(ms);
    this.floor = this.at.y + floor;
    if (!this.been.length) this.lay(this.at.x, this.at.z, this.at.yaw, this.floor);
    this.t += dt;
    const rise = smooth(ms / 550);
    const down = clamp((ms - 750) / 620, 0, 1) ** 2;
    const bounce = 0.16 * Math.sin(clamp((ms - 1370) / 260, 0, 1) * Math.PI);
    const low = floor + 0.42;
    this.pose(
      mix(mix(this.hold.go, -0.8, rise), 2.2, down),
      mix(mix(this.hold.up, 3.1, rise), low, down) + bounce,
      mix(0.7 * Math.sin(ms / 90) * rise, 1.3, down),
      mix(mix(this.hold.tip, -0.5, rise), 0.02, down),
      1.1 * smooth((ms - 1000) / 500),
    );
    const { j } = this;
    j.jaw.rotation.x = -mix(0.95 * rise + 0.05, 0.35, down);
    this.open += (0 - this.open) * easing(8, dt);
    j.glare.scale.setScalar(Math.max(0.001, this.open));
    j.eyes.scale.setScalar(this.blind ? 0.001 : 1);
    j.fire.scale.setScalar(0.001);
  }
}
