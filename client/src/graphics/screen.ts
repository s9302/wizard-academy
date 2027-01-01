// The canvas and its graphics context: made once, kept for the whole visit.
//
// Game-dev note: before a graphics card can draw anything it has to compile
// the little programs (shaders) that say how, which can take seconds. They
// belong to the canvas's context, so a new canvas for every room meant
// waiting for all of them again at every portal. Keeping it, a room only
// compiles what no room before it needed. The other half of the bargain is
// tidying up: each room has to hand back its shapes and pictures (discard).

import * as THREE from "three";
import { type Quality, quality, ultra } from "../quality.ts";
import { nearestFirst } from "./drawOrder.ts";
import { keepStillShadows } from "./shadowCache.ts";
import { installSoftShadows } from "./softShadows.ts";

let screen: THREE.WebGLRenderer | null = null;
let madeFor: Quality | null = null;
let made = 0; // how many there have been
export const screenNumber = (): number => made;

export function openScreen(): THREE.WebGLRenderer {
  // Smooth edges are a property of the canvas itself, so another quality
  // needs a new one; so does a context the driver has taken away.
  if (screen && (madeFor !== quality() || screen.getContext().isContextLost())) {
    screen.dispose();
    screen.forceContextLoss(); // browsers only allow so many at once
    screen = null;
  }
  if (!screen) {
    madeFor = quality();
    made++;
    // Smooth edges on High. Ultra does it in its post-processing chain
    // instead (PostFX.ts), and Low goes without.
    screen = new THREE.WebGLRenderer({ antialias: madeFor === "high", powerPreference: "high-performance" });
    screen.setOpaqueSort(nearestFirst);
    screen.shadowMap.enabled = true;
    screen.shadowMap.type = ultra() ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    screen.shadowMap.autoUpdate = false; // see Game.moveSun()
    if (ultra()) installSoftShadows(); // gives BasicShadowMap soft edges
    keepStillShadows(screen);
    counted = 0;
  }
  return screen;
}

// ---- Keeping shaders ----

// three.js throws a shader away with the last thing drawn by it, so a spell's
// would be compiled again every time it's cast. We count as a user of each.
const kept = new WeakSet<object>();
let counted = 0;
export function keepShaders(): void {
  const programs = (screen?.info.programs ?? []) as unknown as { usedTimes: number }[];
  if (programs.length === counted) return;
  for (const p of programs) {
    if (kept.has(p)) continue;
    kept.add(p);
    p.usedTimes++;
  }
  counted = programs.length;
}

// Hand-written shaders are also told apart by which materials use them: keep
// the first material of each kind.
const first = new Map<string, THREE.ShaderMaterial>();
const dispose = THREE.Material.prototype.dispose;
THREE.ShaderMaterial.prototype.dispose = function (this: THREE.ShaderMaterial) {
  const code = this.vertexShader + this.fragmentShader;
  if (!first.has(code)) first.set(code, this);
  if (first.get(code) !== this) dispose.call(this);
};

// ---- Tidying up ----

const isTexture = (x: unknown): x is THREE.Texture => (x as THREE.Texture | null)?.isTexture === true;

// Hands back what a material holds, pictures and all. (Ones marked
// userData.shared stay: every room uses those.)
export function discardMaterial(m: THREE.Material): void {
  const drop = (x: unknown) => {
    if (isTexture(x) && !x.userData.shared) x.dispose();
  };
  for (const value of Object.values(m)) drop(value);
  const uniforms = (m as THREE.ShaderMaterial).uniforms as Record<string, { value: unknown }> | undefined;
  if (uniforms) for (const u of Object.values(uniforms)) drop(u?.value);
  m.dispose();
}

// Frees everything an object and what's in it use on the graphics card.
export function discard(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
    if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
    if (mesh.material) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) discardMaterial(m);
    if (mesh.isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    if (mesh.isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
    if ((o as THREE.Light).isLight) (o as THREE.Light).dispose();
  });
}
