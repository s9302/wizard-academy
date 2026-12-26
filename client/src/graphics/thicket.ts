// Hundreds of trees and ferns: one shape on the graphics card for each kind, and
// a list of where they stand ("instancing"). The castle's way, everything
// merged into big meshes (staticBatch.ts), would take a gigabyte for a forest.
//
// Game-dev notes:
// - Each frame the list is made again, of only those in view: with a few
//   numbers for each tree that's nothing for the computer, and saves the
//   graphics card most of the forest.
// - Each kind has two lists: the trees around you in full, those further off
//   in their simple version (as everywhere in the castle).
// - Their shadows are drawn from a third list: the simple version again, and
//   all those around you, also behind your back. It's only drawn when you've
//   walked a few steps (shadowCache.ts).

import * as THREE from "three";
import type { WoodTree } from "../../../shared/src/levels/types.ts";
import { PALETTE } from "../levels/palette.ts";
import { model } from "./models.ts";
import { hideMeshes } from "./occlusion.ts";
import { shadowsMoved } from "./shadowCache.ts";
import { StaticBatch } from "./staticBatch.ts";

type Stand = {
  n: number;
  at: Float32Array; // a matrix each
  tone: Float32Array; // a color each
  ball: Float32Array; // middle, and how far it reaches
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
  shade: THREE.InstancedMesh | null;
  close: number; // from how near it's drawn in full (m)
  reach: number; // and from how near at all
};
const SHADE = 52; // m around you: a bit more than the shadow map covers

// A model's shape in the level's own format, up close and from afar.
function shapes(name: string, levelId: string, leaf: string, material: THREE.Material): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const batch = new StaticBatch(levelId);
  batch.model(model(name), new THREE.Matrix4(), { ...PALETTE, leaf });
  batch.build(new THREE.Group(), material);
  const { near, far } = batch.cells[0];
  return [near!.geometry, (far ?? near!).geometry];
}

export class Thicket {
  readonly shades: THREE.InstancedMesh[] = [];
  private stands: Stand[] = [];
  private view = new THREE.Frustum();
  private seen = new THREE.Matrix4();
  private was = new THREE.Matrix4();
  private limit = 0;
  private shadeAt = new THREE.Vector3(Infinity, 0, 0);

  constructor(parent: THREE.Object3D, levelId: string, material: THREE.Material) {
    this.make = (list, name, leaf, close, reach, shaded) => {
      const mine = list.filter((t) => t.model === name);
      if (!mine.length) return;
      const [near, far] = shapes(name, levelId, leaf, material);
      const lay = (g: THREE.BufferGeometry): THREE.InstancedMesh => {
        const mesh = new THREE.InstancedMesh(g, material, mine.length);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mine.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
        mesh.name = `thicket:${name}`;
        mesh.frustumCulled = false; // (it picks its own)
        mesh.matrixAutoUpdate = false;
        mesh.receiveShadow = true;
        mesh.count = 0;
        parent.add(mesh);
        return mesh;
      };
      const stand: Stand = { n: mine.length, at: new Float32Array(mine.length * 16), tone: new Float32Array(mine.length * 3), ball: new Float32Array(mine.length * 4), near: lay(near), far: lay(far), shade: null, close, reach };
      if (shaded) {
        stand.shade = lay(far);
        stand.shade.castShadow = true;
        hideMeshes(stand.shade, true); // only the sun sees it
        this.shades.push(stand.shade);
      }
      const { center, radius } = near.boundingSphere!;
      const [m, q, up, mid] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Vector3()];
      for (const [i, t] of mine.entries()) {
        m.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, t.yaw), new THREE.Vector3(t.s, t.s * (0.93 + 0.14 * t.tone), t.s));
        m.toArray(stand.at, i * 16);
        mid.copy(center).applyMatrix4(m).toArray(stand.ball, i * 4);
        stand.ball[i * 4 + 3] = radius * t.s;
        const light = 0.8 + 0.4 * t.tone;
        stand.tone.set([light * (0.94 + 0.12 * ((t.tone * 7) % 1)), light, light * 0.97], i * 3);
      }
      this.stands.push(stand);
    };
  }

  // Plants all of one kind there are in a list. close, reach: see Stand.
  readonly make: (list: WoodTree[], name: string, leaf: string, close: number, reach: number, shaded: boolean) => void;

  // Every frame. most: nothing further off than this is worth drawing (mist).
  update(camera: THREE.PerspectiveCamera, eye: THREE.Vector3, most: number): void {
    if (Math.hypot(eye.x - this.shadeAt.x, eye.z - this.shadeAt.z) > 4) {
      this.shadeAt.copy(eye);
      for (const s of this.stands) if (s.shade) this.fill(s, s.shade, (away) => away < SHADE);
      shadowsMoved();
    }
    this.seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.limit === most && this.seen.equals(this.was)) return;
    this.was.copy(this.seen);
    this.limit = most;
    this.view.setFromProjectionMatrix(this.seen);
    this.eye.copy(eye);
    for (const s of this.stands) {
      const reach = Math.min(s.reach, most);
      this.fill(s, s.near, (away, i) => away < s.close && this.inView(s, i));
      this.fill(s, s.far, (away, i) => away >= s.close && away < reach && this.inView(s, i));
    }
  }
  private eye = new THREE.Vector3();
  private ball = new THREE.Sphere();
  private inView(s: Stand, i: number): boolean {
    this.ball.center.fromArray(s.ball, i * 4);
    this.ball.radius = s.ball[i * 4 + 3];
    return this.view.intersectsSphere(this.ball);
  }

  private fill(s: Stand, mesh: THREE.InstancedMesh, want: (away: number, i: number) => boolean): void {
    const [to, tones] = [mesh.instanceMatrix, mesh.instanceColor!];
    const { x, z } = mesh === s.shade ? this.shadeAt : this.eye;
    let n = 0;
    for (let i = 0; i < s.n; i++) {
      if (!want(Math.hypot(s.at[i * 16 + 12] - x, s.at[i * 16 + 14] - z), i)) continue;
      to.array.set(s.at.subarray(i * 16, i * 16 + 16), n * 16);
      tones.array.set(s.tone.subarray(i * 3, i * 3 + 3), n * 3);
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    for (const [a, size] of [[to, 16], [tones, 3]] as const) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * size);
      a.needsUpdate = true;
    }
  }
}
