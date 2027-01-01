// What bullets and spells do to a Call of Duty map, by what they hit: dust out
// of concrete, splinters out of wood, sparks off metal, clods out of the
// ground, and a hole that stays (the modern look); a flat puff (the old one).
// And the empty cases a gun throws out.

import * as THREE from "three";
import type { SolidMap } from "../../../shared/src/levels/solidMap.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { particles } from "../graphics/Particles.ts";
import { withWorldLight } from "../graphics/worldLight.ts";
import { quality } from "../quality.ts";
import { dressingKit } from "./dressing.ts";
import { facing, type Stuff, stuffOf, touch } from "./ground.ts";
import { isModern, isOld } from "./mapLook.ts";
import { oldSprites } from "./oldSprites.ts";

let map: SolidMap | null = null;
let holes: Holes | null = null;
let cases: Cases | null = null;
export function impactsOn(m: SolidMap | null, scene: THREE.Scene): void {
  map = m;
  holes?.dispose();
  cases?.dispose();
  holes = cases = null;
  if (!m || !isModern()) return;
  holes = new Holes(scene);
  cases = new Cases(scene, m);
}

// What you're standing on (feet at y); null where there's no such map.
export function underfoot(x: number, y: number, z: number): Stuff | null {
  if (!map) return null;
  return touch(map, [x, y + 0.4, z], [x, y - 0.5, z])?.stuff ?? null;
}

const AWAY = new THREE.Vector3();
// k: how hard (1: a rifle's bullet); hole: does it leave one.
function burst(stuff: Stuff, color: string, at: Vec3, n: Vec3, k: number): void {
  const out = (v: number): THREE.Vector3 => AWAY.set(...n).multiplyScalar(v * k).clone();
  const dust = (c: string, c2: string, count: number, size: number, alpha: number, life: number): void =>
    particles.emit({ at, kind: "smoke", count, color: c, color2: c2, solid: 1, lit: 1, alpha, speed: 0.35 * k, dir: out(1.5), up: 0.15, drag: 3.2, gravity: 0.25, size: size * k, grow: 3.6, spin: 0.5, life });
  const chips = (c: string, c2: string, count: number, size: number, speed = 2.6): void =>
    particles.emit({ at, kind: "chip", count, color: c, color2: c2, solid: 1, lit: 1, speed: speed * 0.55 * k, dir: out(speed * 0.7), up: 0.8, gravity: 9.8, drag: 0.5, size, grow: 1, spin: 12, life: 0.9 });
  switch (stuff) {
    case "metal":
      particles.emit({ at, kind: "spark", count: 9, color: "#fff2cf", color2: "#ffab4a", speed: 3.4 * k, dir: out(2.6), size: 0.016, stretch: 0.03, gravity: 9.8, drag: 0.9, life: 0.4, grow: 0.6 });
      dust("#77736c", "#5a564f", 1, 0.07, 0.3, 0.5);
      break;
    case "wood":
      chips("#b08d5f", "#6e5433", 8, 0.034);
      dust("#a08a6c", "#81705a", 2, 0.1, 0.35, 0.7);
      break;
    case "dirt":
    case "grass":
      chips("#5f4f3a", "#3d3326", 9, 0.045, 3.2);
      dust("#85735a", "#67583f", 3, 0.15, 0.5, 0.9);
      break;
    case "sand":
      dust("#c2ac85", "#a5906b", 4, 0.17, 0.55, 1);
      break;
    case "snow":
      dust("#e9eef2", "#cfd8df", 4, 0.16, 0.6, 0.9);
      break;
    case "glass":
      particles.emit({ at, kind: "shard", count: 8, color: "#dfeaea", color2: "#a9bcbc", solid: 0.7, lit: 1, speed: 1.6 * k, dir: out(1.3), up: 0.5, gravity: 9.8, drag: 0.4, size: 0.04, grow: 1, spin: 9, life: 0.8 });
      break;
    case "cloth":
      dust(color, "#8c8069", 2, 0.1, 0.35, 0.6);
      break;
    default: {
      const pale = stuff === "brick" ? ["#a5705a", "#7b5040"] : stuff === "plaster" ? ["#cfc6b4", "#a79d8a"] : ["#aaa59b", "#837e75"];
      chips(pale[0], pale[1], stuff === "gravel" ? 9 : 5, 0.03);
      dust(pale[0], pale[1], 3, 0.13, 0.5, 1);
    }
  }
}

// A bullet, going along d, ends at `end`.
export function bulletHits(end: Vec3, d: Vec3, k = 1): boolean {
  if (!map || !(isModern() || isOld())) return false;
  const from: Vec3 = [end[0] - d[0] * 0.3, end[1] - d[1] * 0.3, end[2] - d[2] * 0.3];
  const hit = touch(map, from, [end[0] + d[0] * 0.3, end[1] + d[1] * 0.3, end[2] + d[2] * 0.3]);
  if (!hit) return false; // (a person, or nothing)
  const n = facing(map, from, d, 0.7) ?? ([-d[0], -d[1], -d[2]] as Vec3);
  if (isOld()) {
    if (hit.stuff === "metal") particles.emit({ at: hit.at, kind: "spark", count: 3, color: "#ffe9b0", color2: "#ffb45a", speed: 2, size: 0.03, gravity: 9, life: 0.3 });
    oldSprites()?.puff(hit.at, n, 0.34 * k);
    return true;
  }
  burst(hit.stuff, hit.color, hit.at, n, k);
  holes?.add(hit.at, n, hit.stuff, k);
  return true;
}

// A spell lands: what it's landed on flies about too.
export function spellHits(at: Vec3, n: Vec3): void {
  if (!map || !isModern()) return;
  const hit = touch(map, [at[0] + n[0] * 0.25, at[1] + n[1] * 0.25, at[2] + n[2] * 0.25], [at[0] - n[0] * 0.35, at[1] - n[1] * 0.35, at[2] - n[2] * 0.35]);
  if (hit) burst(hit.stuff, hit.color, hit.at, n, 1.6);
}

// An empty case, out of a gun at `at`, off to the right.
export function dropCase(at: THREE.Vector3, right: THREE.Vector3, big: boolean): void {
  cases?.add(at, right, big);
}

// ---- Holes ----

const HOLES = 180;
const HOLE: Partial<Record<Stuff, number>> = { wood: 11, metal: 12, dirt: 13, sand: 13, grass: 13, gravel: 13, snow: -1, cloth: 11, glass: -1 };
class Holes {
  private mesh: THREE.InstancedMesh | null = null;
  private next = 0;
  private tile = new THREE.InstancedBufferAttribute(new Float32Array(HOLES), 1);
  private gone = false;
  constructor(scene: THREE.Scene) {
    void dressingKit().then(({ decals }) => {
      if (this.gone) return;
      const g = new THREE.PlaneGeometry(1, 1);
      g.setAttribute("aTile", this.tile);
      const m = new THREE.MeshLambertMaterial({ map: decals, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
      m.onBeforeCompile = (s) => {
        withWorldLight(s);
        s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTile;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = (vec2(mod(aTile, 4.0), floor(aTile / 4.0)) + vec2(uv.x, 1.0 - uv.y)) * 0.25;");
      };
      m.customProgramCacheKey = () => "holes";
      const mesh = (this.mesh = new THREE.InstancedMesh(g, m, HOLES));
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.name = "bullet holes";
      scene.add(mesh);
    }, () => {});
  }
  add(at: Vec3, n: Vec3, stuff: Stuff, k: number): void {
    const tile = HOLE[stuff] ?? 10;
    if (!this.mesh || tile < 0) return;
    const i = this.next++ % HOLES;
    const z = new THREE.Vector3(...n);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), z).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * 6.28));
    const size = (tile === 12 ? 0.07 : tile === 13 ? 0.16 : 0.12) * (0.8 + Math.random() * 0.5) * k;
    this.mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(...at).addScaledVector(z, 0.004), q, new THREE.Vector3(size, size, size)));
    this.tile.setX(i, tile);
    this.mesh.count = Math.min(HOLES, this.next);
    this.mesh.instanceMatrix.needsUpdate = this.tile.needsUpdate = true;
  }
  dispose(): void {
    this.gone = true;
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

// ---- Cases ----

const CASES = 40;
type Case = { p: THREE.Vector3; v: THREE.Vector3; turn: THREE.Euler; spin: number; size: number; floor: number; still: boolean };
class Cases {
  private mesh: THREE.InstancedMesh;
  private list: Case[] = [];
  private map: SolidMap;
  constructor(scene: THREE.Scene, m: SolidMap) {
    this.map = m;
    const g = new THREE.CylinderGeometry(0.0055, 0.006, 0.042, quality() === "low" ? 6 : 10);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: "#b08a45", metalness: 1, roughness: 0.42 }), CASES);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.name = "cases";
    scene.add(this.mesh);
  }
  add(at: THREE.Vector3, right: THREE.Vector3, big: boolean): void {
    if (this.list.length >= CASES) this.list.shift();
    const r = Math.random;
    this.list.push({ p: at.clone(), v: right.clone().multiplyScalar(1.5 + r() * 0.9).add(new THREE.Vector3((r() - 0.5) * 0.5, 1.5 + r() * 0.8, (r() - 0.5) * 0.5)), turn: new THREE.Euler(r() * 6, r() * 6, 1.4), spin: 14 + r() * 18, size: big ? 1.6 : 1, floor: this.map.floor(at.x, at.z, at.y) ?? -Infinity, still: false });
  }
  update(dt: number): void {
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const m = new THREE.Matrix4();
    let moved = this.mesh.count !== this.list.length;
    for (const [i, c] of this.list.entries()) {
      if (!c.still) {
        moved = true;
        c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt);
        c.turn.x += c.spin * dt;
        c.turn.y += c.spin * 0.4 * dt;
        if (c.p.y < c.floor + 0.008) {
          c.p.y = c.floor + 0.008;
          if (c.v.y > -0.9) {
            c.still = true;
            c.turn.set(0, c.turn.y, Math.PI / 2);
          }
          c.v.set(c.v.x * 0.5, -c.v.y * 0.34, c.v.z * 0.5);
          c.spin *= 0.5;
        }
      }
      this.mesh.setMatrixAt(i, m.compose(c.p, q.setFromEuler(c.turn), s.setScalar(c.size)));
    }
    this.mesh.count = this.list.length;
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

export function updateImpacts(dt: number): void {
  cases?.update(dt);
}
export { stuffOf };
