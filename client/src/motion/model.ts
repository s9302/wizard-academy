// Builds a creature out of simple shapes hanging from named joints. The motion
// code bends the joints; whatever hangs from one goes along with it.

import * as THREE from "three";
import { fuse } from "./fuse.ts";

export type Model = {
  body: THREE.Group; // all of it, around its middle; its front is -z
  joints: Record<string, THREE.Group>; // by name (also body.userData.joints)
  mats: THREE.MeshLambertMaterial[]; // these turn red when it's hit
};

type At = [x: number, y: number, z: number];

export class Builder {
  readonly joints: Record<string, THREE.Group>;
  readonly mats: THREE.MeshLambertMaterial[] = [];

  // joints: a skeleton that's there already (a person's).
  constructor(joints?: Record<string, THREE.Group>) {
    this.joints = joints ?? {};
    if (!joints) this.joint("body", null);
  }

  joint(name: string, parent: string | null, x = 0, y = 0, z = 0): THREE.Group {
    const g = new THREE.Group();
    g.name = name;
    g.rotation.order = "YXZ";
    g.position.set(x, y, z);
    if (parent) this.joints[parent].add(g);
    this.joints[name] = g;
    return g;
  }

  // A material that turns red when it's hit.
  lambert(color: string, more: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...more });
    this.mats.push(m);
    return m;
  }

  // turned: angles about x, y and z.
  add(joint: string, geometry: THREE.BufferGeometry, material: THREE.Material, at: At = [0, 0, 0], turned: At = [0, 0, 0]): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.rotation.set(...turned);
    mesh.castShadow = !(material instanceof THREE.MeshBasicMaterial);
    this.joints[joint].add(mesh);
    return mesh;
  }

  box(joint: string, material: THREE.Material, size: At, at?: At, turned?: At): THREE.Mesh {
    return this.add(joint, new THREE.BoxGeometry(...size), material, at, turned);
  }

  cone(joint: string, material: THREE.Material, r: number, h: number, sides: number, at?: At, turned?: At): THREE.Mesh {
    return this.add(joint, new THREE.ConeGeometry(r, h, sides), material, at, turned);
  }

  // A round bone from one point to another.
  bone(joint: string, material: THREE.Material, a: At, b: At, r0: number, r1: number, sides = 7): THREE.Mesh {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const mesh = this.add(joint, new THREE.CylinderGeometry(r1, r0, from.distanceTo(to), sides), material);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
    return mesh;
  }

  // Two eyes, `apart` from the middle.
  eyes(joint: string, material: THREE.Material, r: number, apart: number, y: number, z: number): void {
    for (const s of [-1, 1]) this.add(joint, new THREE.SphereGeometry(r, 6, 4), material, [s * apart, y, z]);
  }

  done(body = this.joints.body): Model {
    body.userData.joints = this.joints;
    return { body, joints: this.joints, mats: this.mats };
  }
}

// The finished creature in one drawing (well, two: see-through cloth and
// glowing eyes don't go with the rest). Its colors are mixed in from here on.
export function fuseModel({ body, joints }: Model): Model {
  fuse(joints.body, Object.values(joints));
  const mats = new Set<THREE.MeshLambertMaterial>();
  body.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshLambertMaterial) mats.add(o.material);
  });
  return { body, joints, mats: [...mats] };
}
