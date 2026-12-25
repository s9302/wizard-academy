// The cloth of a flag: a net of points joined by threads, blown by the wind
// and dragged along by its pole.
//
// Game-dev note: every point remembers where it was a moment ago, so it just
// carries on that way, plus what gravity and the air do to it ("Verlet
// integration"). Then each thread pulls its two ends back to the right
// distance from each other, a few times over. That's all there is to cloth.

import * as THREE from "three";

const COLS = 11; // points along it
const ROWS = 7; // and down
const N = COLS * ROWS;
const LONG = 1.1; // m
const TOP = 2.345; // where it's tied to the pole (models/things.py)
const BOTTOM = 1.655;
const TALL = TOP - BOTTOM;
const NOTCH = 0.24; // how deep the swallowtail is cut
const STEP = 1 / 120; // s
const JUMP = 3; // m: moved further than this in one go, it was put there

// How long row r is.
const long = (r: number): number => LONG - NOTCH * (1 - Math.abs((2 * r) / (ROWS - 1) - 1));

// Threads: from, to, how long. They go from the pole outward. (tied: the first
// end can't move; stiff: it only pushes, against sharp folds)
type Thread = { i: number; k: number; length: number; tied: boolean; stiff: boolean };
const THREADS: Thread[] = [];
for (let c = 0; c < COLS; c++) {
  for (let r = 0; r < ROWS; r++) {
    const add = (c2: number, r2: number, stiff = false): void => {
      if (c2 >= COLS || r2 >= ROWS || r2 < 0) return;
      const x = (k: number, row: number) => (k / (COLS - 1)) * long(row);
      THREADS.push({ i: (c * ROWS + r) * 3, k: (c2 * ROWS + r2) * 3, length: Math.hypot(x(c2, r2) - x(c, r), ((r2 - r) / (ROWS - 1)) * TALL), tied: !c, stiff });
    };
    if (c) add(c, r + 1);
    add(c + 1, r);
    add(c + 1, r + 1);
    add(c + 1, r - 1);
    add(c + 2, r, true);
  }
}

// What's painted on it: a border along its edge, and a sun or a moon.
function painted(color: string, emblem: "sun" | "moon"): THREE.CanvasTexture {
  const [w, h] = [512, 320];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [w, h];
  const g = canvas.getContext("2d")!;
  const field = g.createLinearGradient(0, 0, w, h);
  const c = new THREE.Color(color);
  field.addColorStop(0, `#${c.clone().multiplyScalar(0.72).getHexString()}`);
  field.addColorStop(0.5, `#${c.clone().multiplyScalar(0.92).getHexString()}`);
  field.addColorStop(1, `#${c.clone().multiplyScalar(0.62).getHexString()}`);
  g.fillStyle = field;
  g.fillRect(0, 0, w, h);
  // Threads.
  for (let i = 0; i < 900; i++) {
    g.fillStyle = i % 2 ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.045)";
    const at = Math.random();
    if (i % 4 < 2) g.fillRect(Math.random() * w - 40, at * h, 40 + Math.random() * 120, 1.5);
    else g.fillRect(at * w, Math.random() * h - 40, 1.5, 40 + Math.random() * 80);
  }
  const gold = "#f3d58a";
  const edge = (inset: number, width: number, style: string): void => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.lineJoin = "miter";
    g.beginPath();
    g.moveTo(-20, inset);
    g.lineTo(w - inset * 2.4, inset);
    g.lineTo(w * (1 - NOTCH / LONG) - inset * 1.1, h / 2);
    g.lineTo(w - inset * 2.4, h - inset);
    g.lineTo(-20, h - inset);
    g.stroke();
  };
  edge(7, 16, gold);
  edge(25, 4, gold);
  // Folded over and sewn, where the pole goes.
  g.fillStyle = "rgba(0,0,0,0.28)";
  g.fillRect(0, 0, 26, h);
  g.fillStyle = gold;
  g.strokeStyle = gold;
  const [x, y] = [w * 0.42, h / 2];
  g.beginPath();
  if (emblem === "sun") {
    g.arc(x, y, 38, 0, 7);
    g.fill();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const far = i % 2 ? 74 : 98;
      const at = (r: number, turn: number): [number, number] => [x + Math.cos(a + turn) * r, y + Math.sin(a + turn) * r];
      g.beginPath();
      g.moveTo(...at(46, -0.13));
      g.quadraticCurveTo(...at(70, i % 2 ? 0 : 0.12), ...at(far, 0));
      g.quadraticCurveTo(...at(66, i % 2 ? 0 : 0.2), ...at(46, 0.13));
      g.fill();
    }
  } else {
    g.arc(x, y, 88, 0.62, Math.PI * 2 - 0.62);
    g.bezierCurveTo(x - 6, y - 62, x - 6, y + 62, x + Math.cos(0.62) * 88, y + Math.sin(0.62) * 88);
    g.fill();
    for (const [dx, dy, r] of [[56, 0, 30], [100, -44, 13], [100, 44, 13]]) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const k = i % 2 ? r * 0.42 : r;
        g.lineTo(x + dx + Math.cos(a) * k, y + dy + Math.sin(a) * k);
      }
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class FlagCloth {
  // (Put it in the scene itself, not on the pole: its points are where they are.)
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly at = new Float32Array(N * 3);
  private readonly was = new Float32Array(N * 3);
  private readonly normal: THREE.BufferAttribute;
  private readonly place: THREE.BufferAttribute;
  private readonly tie = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly root = new THREE.Vector3(Infinity, 0, 0);
  private readonly seed = Math.random() * 10;
  private late = 0;

  constructor(color: string, emblem: "sun" | "moon") {
    const g = new THREE.BufferGeometry();
    this.place = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normal = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(N * 2);
    const index: number[] = [];
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const i = c * ROWS + r;
        uv[i * 2] = ((c / (COLS - 1)) * long(r)) / LONG;
        uv[i * 2 + 1] = 1 - r / (ROWS - 1);
        if (c < COLS - 1 && r < ROWS - 1) index.push(i, i + 1, i + ROWS, i + ROWS, i + 1, i + ROWS + 1);
      }
    }
    g.setAttribute("position", this.place);
    g.setAttribute("normal", this.normal);
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2.8);
    const map = painted(color, emblem);
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.28, side: THREE.DoubleSide }));
    this.mesh.castShadow = true;
  }

  // pole: where it stands (its foot), and how it leans. floor: the height of
  // the ground there, if there's any to lie on.
  update(pole: THREE.Object3D, time: number, dt: number, floor: number | null): void {
    pole.updateWorldMatrix(true, false);
    const { tie, end, root, at, was } = this;
    const foot = pole.position;
    const jumped = foot.distanceTo(root) > JUMP;
    const [fx, fy, fz] = jumped ? [foot.x, foot.y, foot.z] : [root.x, root.y, root.z];
    root.copy(foot);
    tie.set(0, TOP, 0).applyMatrix4(pole.matrixWorld);
    end.set(0, BOTTOM, 0).applyMatrix4(pole.matrixWorld);
    // The wind turns slowly, and comes in gusts.
    const t = time + this.seed;
    const way = 0.7 + 0.5 * Math.sin(t * 0.13) + 0.25 * Math.sin(t * 0.41);
    const force = 3.6 + 1.2 * Math.sin(t * 0.55) + 0.7 * Math.sin(t * 1.7);
    if (jumped) {
      for (let i = 0; i < N; i++) {
        const [c, r] = [Math.floor(i / ROWS), i % ROWS];
        const x = (c / (COLS - 1)) * long(r);
        const k = r / (ROWS - 1);
        at[i * 3] = tie.x + (end.x - tie.x) * k + Math.cos(way) * x * 0.8;
        at[i * 3 + 1] = tie.y + (end.y - tie.y) * k - x * 0.6;
        at[i * 3 + 2] = tie.z + (end.z - tie.z) * k + Math.sin(way) * x * 0.8;
      }
      was.set(at);
      this.bend();
    }
    this.late = Math.min(this.late + dt, STEP * 8);
    const steps = Math.floor(this.late / STEP);
    this.late -= steps * STEP;
    for (let s = 1; s <= steps; s++) {
      // (The pole gets to where it is bit by bit.)
      const back = 1 - s / steps;
      this.step(t + s * STEP, way, force, (fx - foot.x) * back, (fy - foot.y) * back, (fz - foot.z) * back, floor);
    }
    if (steps) this.bend();
    const p = this.place.array;
    for (let i = 0; i < N * 3; i += 3) {
      p[i] = at[i] - foot.x;
      p[i + 1] = at[i + 1] - foot.y;
      p[i + 2] = at[i + 2] - foot.z;
    }
    this.place.needsUpdate = true;
    this.mesh.position.copy(foot);
  }

  private step(t: number, way: number, force: number, ox: number, oy: number, oz: number, floor: number | null): void {
    const { at, was, tie, end } = this;
    const n = this.normal.array;
    for (let i = ROWS; i < N; i++) {
      const c = Math.floor(i / ROWS);
      const r = i % ROWS;
      const k = i * 3;
      const vx = (at[k] - was[k]) / STEP;
      const vy = (at[k + 1] - was[k + 1]) / STEP;
      const vz = (at[k + 2] - was[k + 2]) / STEP;
      // Ripples run along it, from the pole to the end.
      const turn = way + 0.5 * Math.sin(t * 9.5 - c * 1.05 + r * 0.22) + 0.22 * Math.sin(t * 15.1 - c * 1.6);
      const ax = Math.cos(turn) * force - vx;
      const ay = 0.3 * Math.sin(t * 5.1 - c * 0.6) * force - vy;
      const az = Math.sin(turn) * force - vz;
      // Air pushes on it where it's flat to the wind, and slips along it.
      const push = 6 * (ax * n[k] + ay * n[k + 1] + az * n[k + 2]);
      const slip = 1.6;
      was[k] = at[k];
      was[k + 1] = at[k + 1];
      was[k + 2] = at[k + 2];
      at[k] += (vx + (push * n[k] + ax * slip) * STEP) * STEP;
      at[k + 1] += (vy + (push * n[k + 1] + ay * slip - 9.8) * STEP) * STEP;
      at[k + 2] += (vz + (push * n[k + 2] + az * slip) * STEP) * STEP;
    }
    for (let r = 0; r < ROWS; r++) {
      const k = r / (ROWS - 1);
      at[r * 3] = tie.x + (end.x - tie.x) * k + ox;
      at[r * 3 + 1] = tie.y + (end.y - tie.y) * k + oy;
      at[r * 3 + 2] = tie.z + (end.z - tie.z) * k + oz;
    }
    for (let round = 0; round < 4; round++) {
      for (let n = 0; n < THREADS.length; n++) {
        const thread = THREADS[n];
        const i = thread.i;
        const k = thread.k;
        const dx = at[k] - at[i];
        const dy = at[k + 1] - at[i + 1];
        const dz = at[k + 2] - at[i + 2];
        const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
        let off = 1 - thread.length / far;
        if (thread.stiff) {
          if (off > 0) continue;
          off *= 0.1;
        }
        // (Both ends give way as much as each other: else it would crack like a whip.)
        const give = thread.tied ? 0 : off / 2;
        at[i] += dx * give;
        at[i + 1] += dy * give;
        at[i + 2] += dz * give;
        at[k] -= dx * (off - give);
        at[k + 1] -= dy * (off - give);
        at[k + 2] -= dz * (off - give);
      }
    }
    // Pulled along faster than the threads can follow: no further than this.
    for (let k = ROWS * 3; k < N * 3; k += 3) {
      const i = k - ROWS * 3;
      const far = Math.sqrt((at[k] - at[i]) ** 2 + (at[k + 1] - at[i + 1]) ** 2 + (at[k + 2] - at[i + 2]) ** 2);
      const most = (long((k / 3) % ROWS) / (COLS - 1)) * 1.07;
      if (far <= most) continue;
      const off = 1 - most / far;
      for (let j = 0; j < 3; j++) {
        const d = (at[k + j] - at[i + j]) * off;
        at[k + j] -= d;
        was[k + j] -= d * 0.9;
      }
    }
    if (floor === null) return;
    for (let k = ROWS * 3; k < N * 3; k += 3) {
      if (at[k + 1] > floor + 0.025) continue;
      at[k + 1] = floor + 0.025;
      // (It doesn't slide along the ground.)
      was[k] = at[k];
      was[k + 1] = at[k + 1];
      was[k + 2] = at[k + 2];
    }
  }

  // Which way each bit of it faces.
  private bend(): void {
    const { at } = this;
    const n = this.normal.array;
    for (let i = 0; i < N; i++) {
      const r = i % ROWS;
      const l = (i >= ROWS ? i - ROWS : i) * 3;
      const m = (i < N - ROWS ? i + ROWS : i) * 3;
      const u = (r ? i - 1 : i) * 3;
      const d = (r < ROWS - 1 ? i + 1 : i) * 3;
      const ax = at[m] - at[l];
      const ay = at[m + 1] - at[l + 1];
      const az = at[m + 2] - at[l + 2];
      const bx = at[d] - at[u];
      const by = at[d + 1] - at[u + 1];
      const bz = at[d + 2] - at[u + 2];
      const x = by * az - bz * ay;
      const y = bz * ax - bx * az;
      const z = bx * ay - by * ax;
      const size = Math.sqrt(x * x + y * y + z * z) || 1;
      n[i * 3] = x / size;
      n[i * 3 + 1] = y / size;
      n[i * 3 + 2] = z / size;
    }
    this.normal.needsUpdate = true;
  }
}
