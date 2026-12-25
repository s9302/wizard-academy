// A Knight's chain, pulled tight between two people for a moment.

import * as THREE from "three";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { sparks } from "./effects.ts";

const LINK = 0.13; // m, from one link to the next
let link: THREE.BufferGeometry | null = null;
let iron: THREE.MeshStandardMaterial | null = null;

// So many links, not in any place yet. (One of them, hidden in a room while it
// loads, gets the shader ready.)
export function chainLinks(n: number): THREE.InstancedMesh {
  if (!link) {
    link = new THREE.TorusGeometry(0.055, 0.016, 6, 12).scale(1, 1.55, 1);
    link.userData.shared = true;
    iron = new THREE.MeshStandardMaterial({ color: "#8d8f9c", roughness: 0.45, metalness: 0.6 });
  }
  return new THREE.InstancedMesh(link, iron!, n);
}

// from, to: the middle of each body.
export function pullChain(scene: THREE.Scene, from: Vec3, to: Vec3, ms: number): void {
  const a = new THREE.Vector3(from[0], from[1] + 0.3, from[2]);
  const b = new THREE.Vector3(to[0], to[1] + 0.3, to[2]);
  const n = Math.min(240, Math.max(2, Math.round(a.distanceTo(b) / LINK)));
  const chain = chainLinks(n);
  // Every other link is a quarter turn round.
  const along = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  const across = along.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
  const m = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) chain.setMatrixAt(i, m.compose(a.clone().lerp(b, (i + 0.5) / n), i % 2 ? across : along, one));
  chain.frustumCulled = false;
  scene.add(chain);
  sparks(b.toArray(), "#ffffff", "#ffb35a", { count: 14, speed: 4 });
  setTimeout(() => {
    scene.remove(chain);
    chain.dispose();
  }, Math.max(250, ms));
}
