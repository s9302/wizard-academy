// What lies about on a Call of Duty map in the modern look: rubble along the
// walls, broken bricks, boards, bottles and cans, splinters of glass, paper,
// dead leaves, loose cable; stains and cracks on the walls; wires overhead.
//
// It's only for the eye: low, and you walk through it, so nobody can hide
// behind what others may not have on their screen. Where it goes is worked out
// from the map (the bots' walking map says where there's floor, and where it
// ends at a wall), the same for everyone.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { NOWHERE, type SolidMap } from "../../../shared/src/levels/solidMap.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { withWorldLight } from "../graphics/worldLight.ts";
import { quality } from "../quality.ts";
import { dice } from "./chance.ts";
import { facing, type Stuff, touch } from "./ground.ts";

const BASE = "/textures/modern/";
const CELL = 14; // m: it's drawn in blocks this wide, those nearby
const SEEN = 46; // m: small things are left out from farther off
const KINDS = 4; // (the pictures: 4 x 4 in one)

type Shape = { pos: Float32Array; nor: Float32Array; uv: Float32Array; idx: ArrayLike<number> };
type Kit = { shapes: Map<string, Shape>; loose: THREE.Material; stains: THREE.Material; decals: THREE.Texture };

let kit: Promise<Kit> | null = null;
export function dressingKit(): Promise<Kit> {
  return (kit ??= (async () => {
    const textures = new THREE.TextureLoader();
    const picture = async (name: string, color: boolean): Promise<THREE.Texture> => {
      const t = await textures.loadAsync(BASE + name);
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      t.anisotropy = 8;
      t.userData.shared = true; // (screen.ts)
      return t;
    };
    const [file, c, n, m, d] = await Promise.all([new GLTFLoader().loadAsync(BASE + "debris.glb"), picture("debris.c.webp", true), picture("debris.n.webp", false), picture("debris.m.webp", false), picture("decals.webp", true)]);
    const shapes = new Map<string, Shape>();
    file.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry;
      const array = (k: string): Float32Array => g.getAttribute(k).array as Float32Array;
      shapes.set(mesh.name, { pos: array("position"), nor: array("normal"), uv: array("uv"), idx: g.index!.array });
    });
    const loose = new THREE.MeshStandardMaterial({ map: c, normalMap: n, roughnessMap: m, aoMap: m, metalnessMap: m, metalness: 0.8, roughness: 1, vertexColors: true, envMapIntensity: 0.7 });
    loose.normalScale.set(1, 1);
    const stains = new THREE.MeshStandardMaterial({ map: d, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 0.93, metalness: 0, vertexColors: true, envMapIntensity: 0.4 });
    // (No picture ends in a straight line.)
    stains.onBeforeCompile = (s) => {
      withWorldLight(s);
      s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
        vec2 in4 = fract(vMapUv * 4.0);
        vec2 rim = min(in4, 1.0 - in4) + (texture2D(map, in4.yx * 0.25 + vec2(0.0, 0.5)).g - 0.3) * 0.12;
        diffuseColor.a *= smoothstep(0.015, 0.2, rim.x) * smoothstep(0.015, 0.2, rim.y);`);
    };
    return { shapes, loose, stains, decals: d };
  })().catch((e) => {
    kit = null;
    throw e;
  }));
}

// A growing heap of triangles.
class Heap {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  put(s: Shape, m: THREE.Matrix4, tint: THREE.Color): void {
    const e = m.elements;
    const first = this.pos.length / 3;
    const n = s.pos.length / 3;
    const k = 1 / Math.hypot(e[0], e[1], e[2]); // (the same size every way)
    for (let i = 0; i < n * 3; i += 3) {
      const [x, y, z] = [s.pos[i], s.pos[i + 1], s.pos[i + 2]];
      this.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const [a, b, c] = [s.nor[i], s.nor[i + 1], s.nor[i + 2]];
      this.nor.push((e[0] * a + e[4] * b + e[8] * c) * k, (e[1] * a + e[5] * b + e[9] * c) * k, (e[2] * a + e[6] * b + e[10] * c) * k);
      this.col.push(tint.r, tint.g, tint.b);
    }
    for (let i = 0; i < n * 2; i++) this.uv.push(s.uv[i]);
    for (let i = 0; i < s.idx.length; i++) this.idx.push(first + s.idx[i]);
  }
  quad(corners: Vec3[], n: Vec3, tile: number, tint: THREE.Color, flip: boolean): void {
    const first = this.pos.length / 3;
    const [x, y] = [tile % KINDS, Math.floor(tile / KINDS)];
    corners.forEach((c, i) => {
      this.pos.push(...c);
      this.nor.push(...n);
      this.col.push(tint.r, tint.g, tint.b);
      const u = i === 1 || i === 2 ? 1 : 0;
      this.uv.push((x + (flip ? 1 - u : u)) / KINDS, (y + (i < 2 ? 1 : 0)) / KINDS);
    });
    this.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  build(material: THREE.Material): THREE.Mesh | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int16Array(this.nor.map((v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767))), 3, true));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 3));
    g.setIndex(this.idx);
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

// What breaks off what.
const RUBBLE: Partial<Record<Stuff, string[]>> = {
  plaster: ["plaster0", "plaster1", "plaster2", "plaster0", "concrete0", "stone1"],
  brick: ["brick0", "brick1", "brickbit0", "brickbit1", "brickbit2", "brickbit1", "plaster1"],
  stone: ["concrete0", "concrete1", "concrete2", "concrete3", "stone0", "stone2"],
  wood: ["splinter0", "plank1", "splinter0", "plank0", "splinter0"],
  metal: ["splinter0", "can0", "stone1", "brickbit0"],
};
const LITTER: [string, number][] = [["paper0", 3], ["paper1", 2], ["card0", 2], ["can0", 2], ["bottle0", 1.4], ["jug0", 0.5], ["glass0", 2.5], ["glass1", 2.5], ["cable0", 0.8], ["plank0", 1], ["plank1", 1.4]];
const WILD: [string, number][] = [["rock0", 2], ["rock1", 2], ["stone0", 4], ["stone1", 4], ["stone2", 4], ["branch0", 1.3], ["branch1", 1.3], ["leaf0", 3], ["leaf1", 3]];
function pick(list: [string, number][], r: number): string {
  let left = r * list.reduce((n, [, w]) => n + w, 0);
  for (const [name, w] of list) if ((left -= w) <= 0) return name;
  return list[0][0];
}

export class Dressing {
  readonly root = new THREE.Group();
  private blocks: { mesh: THREE.Mesh; x: number; z: number; reach: number }[] = [];

  // Throws if the pictures can't be fetched.
  static async make(map: SolidMap, seed: string): Promise<Dressing> {
    const k = await dressingKit();
    const d = new Dressing();
    d.strew(map, seed, k);
    return d;
  }

  private strew(map: SolidMap, seed: string, { shapes, loose, stains }: Kit): void {
    const rnd = dice(seed);
    const low = quality() === "low";
    const { cols, rows, x: x0, z: z0 } = map.head.nav;
    const snowy = map.head.palette.some(([, , , photo]) => photo === "snow");
    const heaps = new Map<string, { loose: Heap; stains: Heap; x: number; z: number }>();
    const heap = (x: number, z: number) => {
      const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
      let h = heaps.get(`${i},${j}`);
      if (!h) heaps.set(`${i},${j}`, (h = { loose: new Heap(), stains: new Heap(), x: (i + 0.5) * CELL, z: (j + 0.5) * CELL }));
      return h;
    };
    const m = new THREE.Matrix4();
    const tilt = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    const UP = new THREE.Vector3(0, 1, 0);
    const n = new THREE.Vector3();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    const tint = new THREE.Color();
    let count = 0;
    const most = low ? 1500 : 5200;

    // Puts one thing down on the ground here. sink: how deep it's in it.
    const lay = (name: string, x: number, z: number, y: number, k: number, sink = 0.15): void => {
      const s = shapes.get(name);
      if (!s || count >= most) return;
      const g = map.floor(x, z, y + 0.5);
      if (g === null || Math.abs(g - y) > 0.45) return;
      // (Lying as the ground slopes.)
      const [gx, gz] = [map.floor(x + 0.12, z, g + 0.3), map.floor(x, z + 0.12, g + 0.3)];
      n.set(gx === null ? 0 : (g - gx) / 0.12, 1, gz === null ? 0 : (g - gz) / 0.12);
      if (Math.abs(n.x) > 1 || Math.abs(n.z) > 1) return; // (half over an edge)
      tilt.setFromUnitVectors(UP, n.normalize());
      turn.setFromAxisAngle(UP, rnd() * Math.PI * 2);
      const flat = /^(paper|card|glass|leaf|cable|plank)/.test(name);
      if (!flat) turn.multiply(tmp.setFromAxisAngle(AXIS, (rnd() - 0.5) * 0.7));
      if (/^(can|bottle|jug)/.test(name) && rnd() < 0.8) turn.multiply(tmp.setFromAxisAngle(AXIS, Math.PI / 2)); // knocked over
      const lie = /^(can|bottle|jug)/.test(name) ? 0.05 * k : 0.004;
      at.set(x, g + lie - (flat ? 0 : sink * 0.05 * k), z);
      m.compose(at, tilt.multiply(turn), size.setScalar(k));
      const v = 0.72 + rnd() * 0.5;
      // (Dusty like the ground it's on; paper's no longer white.)
      if (snowy) tint.setRGB(v, v, v * 1.02);
      else tint.setRGB(v * (0.98 + rnd() * 0.06), v * 0.9, v * (0.72 + rnd() * 0.1));
      if (/^(paper|card|glass)/.test(name)) tint.multiplyScalar(0.62);
      heap(x, z).loose.put(s, m, tint);
      count++;
    };
    const tmp = new THREE.Quaternion();
    const AXIS = new THREE.Vector3(1, 0, 0);

    const floorOf = (c: number, r: number): number => (c < 0 || r < 0 || c >= cols || r >= rows ? NOWHERE : map.navFloor[r * cols + c]);
    const step = 0.5;
    // Every spot of floor, in no particular order.
    const spots: [number, number][] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (floorOf(c, r) !== NOWHERE) spots.push([c, r]);
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    // More here, less there, as it happens where people have been.
    const patch = (x: number, z: number): number => 0.5 + 0.28 * Math.sin(x * 0.21 + z * 0.13 + 1.7) + 0.28 * Math.sin(x * 0.09 - z * 0.17 + 0.4);
    const WAYS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let piles = 0;
    let marks = 0;
    const mostPiles = (low ? 90 : 330) * Math.min(1.4, spots.length / 14000);
    for (const [c, r] of spots) {
      const y = floorOf(c, r) / 200;
      const [x, z] = [x0 + (c + 0.5) * step, z0 + (r + 0.5) * step];
      const wall = WAYS.find(([dx, dz]) => floorOf(c + dx, r + dz) === NOWHERE);
      const busy = patch(x, z);
      if (wall) {
        const from: Vec3 = [x, y + 0.7, z];
        const hit = touch(map, from, [x + wall[0] * 1.6, y + 0.7, z + wall[1] * 1.6]);
        if (!hit) continue;
        const d = hit.t * 1.6;
        if (piles < mostPiles && rnd() < 0.05 + 0.3 * busy * busy) {
          // A heap of what's come off this wall, big lumps in the middle.
          piles++;
          const list = RUBBLE[hit.stuff] ?? ["stone0", "stone1", "stone2", "concrete1"];
          const many = Math.round(5 + rnd() * rnd() * 34);
          const wide = 0.35 + many * 0.022;
          const [mx, mz] = [x + wall[0] * (d - 0.12), z + wall[1] * (d - 0.12)];
          for (let i = 0; i < many; i++) {
            const a = rnd() * Math.PI * 2;
            const far = rnd() ** 0.7 * wide;
            const [px, pz] = [mx + Math.cos(a) * far * (wall[0] ? 0.55 : 1.3), mz + Math.sin(a) * far * (wall[0] ? 1.3 : 0.55)];
            const k = (0.35 + rnd() ** 2.4 * 1.25) * (1.15 - 0.5 * (far / wide));
            lay(rnd() < 0.82 ? list[Math.floor(rnd() * list.length)] : "stone1", px, pz, y, k);
          }
          if (rnd() < 0.4) lay(pick(LITTER, rnd()), mx - wall[0] * 0.5, mz - wall[1] * 0.5, y, 0.9 + rnd() * 0.2);
        } else if (marks < (low ? 120 : 420) && rnd() < 0.16) marks += this.stain(map, heap, x, y, z, wall, hit.stuff, rnd, tint);
      } else if (rnd() < 0.012 + 0.03 * busy) {
        const under = touch(map, [x, y + 0.3, z], [x, y - 0.3, z]);
        const wild = under && (under.stuff === "grass" || under.stuff === "dirt" || under.stuff === "gravel" || under.stuff === "snow");
        if (snowy && wild && rnd() < 0.7) continue;
        lay(pick(wild || rnd() < 0.35 ? WILD : LITTER, rnd()), x + rnd() * 0.5, z + rnd() * 0.5, y, 0.7 + rnd() * 0.55);
      } else if (rnd() < 0.05) lay(rnd() < 0.5 ? "stone1" : "stone2", x + rnd() * 0.5, z + rnd() * 0.5, y, 0.14 + rnd() * 0.3);
      else if (marks < (low ? 160 : 560) && rnd() < 0.006) marks += this.crack(map, heap, x, y, z, rnd, tint);
    }
    this.wires(map, spots, [x0, z0, step], heap, rnd, tint);

    for (const h of heaps.values()) {
      for (const [mesh, reach] of [[h.loose.build(loose), SEEN], [h.stains.build(stains), SEEN * 1.6]] as const) {
        if (!mesh) continue;
        if (mesh.material === stains) mesh.renderOrder = -1;
        mesh.name = "dressing";
        this.root.add(mesh);
        this.blocks.push({ mesh, x: h.x, z: h.z, reach });
      }
    }
  }

  // A streak of rust or rain down a wall, if there's room for it there.
  private stain(map: SolidMap, heap: (x: number, z: number) => { stains: Heap }, x: number, y: number, z: number, way: [number, number], stuff: Stuff, rnd: () => number, tint: THREE.Color): number {
    if (stuff === "wood" || stuff === "cloth" || stuff === "glass") return 0;
    const w = 0.5 + rnd() * 1.1;
    const h = w * (1 + rnd() * 0.8);
    const top = y + 1 + rnd() * 2.2;
    const n = facing(map, [x, top, z], [way[0], 0, way[1]], 2);
    if (!n || Math.abs(n[1]) > 0.08) return 0;
    const mid = touch(map, [x, top, z], [x + way[0] * 2, top, z + way[1] * 2]);
    if (!mid) return 0;
    const side: Vec3 = [n[2], 0, -n[0]];
    const corner = (a: number, b: number): Vec3 => [mid.at[0] + side[0] * a * w * 0.5 + n[0] * 0.006, top + b * h * 0.5, mid.at[2] + side[2] * a * w * 0.5 + n[2] * 0.006];
    const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    if (!corners.every((c) => this.flush(map, c, n))) return 0;
    const v = 0.5 + rnd() * 0.4;
    heap(x, z).stains.quad(corners, n, Math.floor(rnd() * 6), tint.setRGB(v, v, v), rnd() < 0.5);
    return 1;
  }

  // Cracks, patches and oil on the ground.
  private crack(map: SolidMap, heap: (x: number, z: number) => { stains: Heap }, x: number, y: number, z: number, rnd: () => number, tint: THREE.Color): number {
    const under = touch(map, [x, y + 0.3, z], [x, y - 0.3, z]);
    if (!under || under.stuff === "snow" || under.stuff === "cloth" || under.stuff === "wood") return 0;
    const n = facing(map, [x, y + 0.4, z], [0, -1, 0], 1);
    if (!n || n[1] < 0.97) return 0;
    const hard = under.stuff === "stone" || under.stuff === "brick" || under.stuff === "plaster";
    const w = 0.5 + rnd() * 0.9;
    const a = rnd() * Math.PI * 2;
    const corner = (i: number, j: number): Vec3 => {
      const [u, v] = [(i * Math.cos(a) - j * Math.sin(a)) * w, (i * Math.sin(a) + j * Math.cos(a)) * w];
      return [x + u, under.at[1] - (n[0] * u + n[2] * v) / n[1] + 0.006, z + v];
    };
    const corners = [corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)];
    if (!corners.every((c) => this.flush(map, c, n))) return 0;
    const v = 0.6 + rnd() * 0.4;
    heap(x, z).stains.quad(corners, n, hard && rnd() < 0.55 ? 6 + Math.floor(rnd() * 4) : 14 + Math.floor(rnd() * 2), tint.setRGB(v, v, v), rnd() < 0.5);
    return 1;
  }

  // Is there wall right behind this corner?
  private flush(map: SolidMap, c: Vec3, n: Vec3): boolean {
    const t = map.hit([c[0] + n[0] * 0.12, c[1] + n[1] * 0.12, c[2] + n[2] * 0.12], [c[0] - n[0] * 0.08, c[1] - n[1] * 0.08, c[2] - n[2] * 0.08]);
    return t !== null && Math.abs(t * 0.2 - 0.12) < 0.025;
  }

  // Wires from house to house, hanging as wires do.
  private wires(map: SolidMap, spots: [number, number][], [x0, z0, step]: number[], heap: (x: number, z: number) => { loose: Heap }, rnd: () => number, tint: THREE.Color): void {
    const ring = 4;
    let made = 0;
    tint.setRGB(0.6, 0.6, 0.6);
    for (const [c, r] of spots.slice(0, 900)) {
      if (made >= 22) break;
      const [x, z] = [x0 + (c + 0.5) * step, z0 + (r + 0.5) * step];
      const y = map.navFloor[r * map.head.nav.cols + c] / 200 + 4.1 + rnd() * 1.6;
      if (map.hit([x, y - 3, z], [x, y + 3, z]) !== null) continue; // (indoors)
      const a = rnd() * Math.PI;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const [p, q] = [1, -1].map((s) => touch(map, [x, y, z], [x + dx * s * 11, y, z + dz * s * 11]));
      if (!p || !q || p.t + q.t < 0.36) continue;
      const hang = 0.25 + rnd() * 0.5;
      const lean = (rnd() - 0.5) * 0.5;
      const many = 1 + Math.floor(rnd() * 2.4);
      let clear = true;
      for (let i = 1; i < 8 && clear; i++) {
        const k = i / 8;
        const [wx, wz] = [p.at[0] + (q.at[0] - p.at[0]) * k, p.at[2] + (q.at[2] - p.at[2]) * k];
        clear = map.hit([wx, y + lean * (k - 0.5) - hang - 0.3, wz], [wx, y + 0.3, wz]) === null;
      }
      if (!clear) continue;
      made++;
      for (let w = 0; w < many; w++) {
        const sag = hang * (0.6 + rnd() * 0.6);
        const s: Shape = { pos: new Float32Array(13 * ring * 3), nor: new Float32Array(13 * ring * 3), uv: new Float32Array(13 * ring * 2).fill(0.87), idx: [] };
        const idx = s.idx as number[];
        for (let i = 0; i <= 12; i++) {
          const k = i / 12;
          for (let j = 0; j < ring; j++) {
            const b = (j / ring) * Math.PI * 2;
            const o = i * ring + j;
            s.nor.set([Math.cos(b) * -dz, Math.sin(b), Math.cos(b) * dx], o * 3);
            s.pos.set([p.at[0] + (q.at[0] - p.at[0]) * k - dz * (Math.cos(b) * 0.011 + w * 0.08), y + lean * (k - 0.5) - sag * 4 * k * (1 - k) + Math.sin(b) * 0.011, p.at[2] + (q.at[2] - p.at[2]) * k + dx * (Math.cos(b) * 0.011 + w * 0.08)], o * 3);
            if (i < 12) {
              const next = i * ring + ((j + 1) % ring);
              idx.push(o, next, o + ring, next, next + ring, o + ring);
            }
          }
        }
        heap(x, z).loose.put(s, new THREE.Matrix4(), tint);
      }
    }
  }

  update(eye: THREE.Vector3): void {
    for (const { mesh, x, z, reach } of this.blocks) mesh.visible = Math.hypot(eye.x - x, eye.z - z) < reach;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const { mesh } of this.blocks) mesh.geometry.dispose();
    this.blocks = [];
  }
}
