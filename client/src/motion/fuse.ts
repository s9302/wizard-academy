// A whole body in one drawing.
//
// Game-dev note on draw calls: for every mesh, the browser hands the graphics
// card an order: this shape, in that material, over there. The order takes
// longer than the dozen triangles it's for, and a person is some 40 shapes,
// with as many orders again for their shadow. So a finished body is poured
// into one mesh in which every corner knows which joint it hangs from, and the
// graphics card moves it along with that joint. (That's "skinning", and it's
// how people bend too (graphics/figure.ts). Near a bend, their corners follow
// two joints at once; these are stiff pieces, so one will do.)

import * as THREE from "three";

type Plain = THREE.MeshLambertMaterial | THREE.MeshBasicMaterial; // a color and nothing else

type Piece = {
  mesh: THREE.Mesh<THREE.BufferGeometry, Plain>;
  bone: number; // the joint it hangs from
  at: THREE.Matrix4; // where, seen from that joint
  mirrored: boolean; // that joint is the mirror image of another (a left wing)
};

// Pieces that can go together have the same kind of material but for its
// color. null: this one stays by itself.
function kindOf(o: THREE.Object3D): string | null {
  if (!(o instanceof THREE.Mesh) || o.userData.apart) return null;
  const m = o.material as THREE.Material;
  if (m.transparent || m.vertexColors) return null;
  if (m instanceof THREE.MeshBasicMaterial) return m.map ? null : `glow ${m.toneMapped}`;
  if (m instanceof THREE.MeshLambertMaterial) return m.map ? null : `lit ${m.flatShading} ${m.emissive.getHex()} ${m.emissiveIntensity}`;
  return null;
}
const goesIn = (o: THREE.Object3D): boolean => kindOf(o) !== null && o.children.every(goesIn);

// Can you see its inside? (A cuff, a hood, a sail.)
function isOpen(g: THREE.BufferGeometry): boolean {
  const p = (g as { parameters?: { openEnded?: boolean; phiLength?: number; thetaLength?: number } }).parameters;
  if (!p || g.type === "ShapeGeometry") return true;
  if (p.phiLength !== undefined) return p.phiLength < Math.PI * 2 || (p.thetaLength ?? Math.PI) < Math.PI;
  return p.openEnded === true;
}

// The graphics card's shadow pass, for skinned meshes only (three.js would
// otherwise prepare its own one again each time a stiff mesh comes between).
export const SHADOW = new THREE.MeshDepthMaterial();

export class Skin {
  readonly mesh: THREE.SkinnedMesh<THREE.BufferGeometry, Plain>;
  private readonly runs: { from: Plain; start: number; end: number }[] = [];

  constructor(pieces: Piece[], skeleton: THREE.Skeleton, around: THREE.Box3) {
    const xyz: number[] = [];
    const normals: number[] = [];
    const bone: number[] = [];
    const index: number[] = [];
    const v = new THREE.Vector3();
    const turn = new THREE.Matrix3();
    for (const { mesh, bone: joint, at, mirrored } of pieces) {
      const { position, normal } = mesh.geometry.attributes;
      const from = mesh.geometry.index;
      const corners = from ? from.count : position.count;
      const inOut = (at.determinant() < 0) !== mirrored;
      turn.getNormalMatrix(at);
      const start = xyz.length / 3;
      // side -1: once more, facing the other way.
      for (const side of mesh.material.side === THREE.DoubleSide && isOpen(mesh.geometry) ? [1, -1] : [1]) {
        const first = xyz.length / 3;
        for (let i = 0; i < position.count; i++) {
          v.fromBufferAttribute(position, i).applyMatrix4(at);
          xyz.push(v.x, v.y, v.z);
          v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().multiplyScalar(side);
          normals.push(v.x, v.y, v.z);
          bone.push(joint, 0, 0, 0);
        }
        const order = inOut !== (side < 0) ? [0, 2, 1] : [0, 1, 2];
        for (let i = 0; i < corners; i += 3) for (const k of order) index.push(first + (from ? from.getX(i + k) : i + k));
      }
      this.runs.push({ from: mesh.material, start, end: xyz.length / 3 });
    }
    const count = xyz.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(bone, 4));
    g.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(new Uint8Array(count * 4).map((_, i) => (i % 4 ? 0 : 255)), 4, true));
    g.setIndex(index);
    const material = pieces[0].mesh.material.clone() as Plain;
    material.color.set(1, 1, 1);
    material.vertexColors = true;
    material.side = THREE.FrontSide;
    this.mesh = new THREE.SkinnedMesh(g, material);
    this.mesh.castShadow = pieces.some((p) => p.mesh.castShadow);
    this.mesh.customDepthMaterial = SHADOW;
    this.mesh.bind(skeleton, new THREE.Matrix4());
    // Is it in view? With room for its limbs, wherever they swing.
    this.mesh.boundingBox = around.clone().expandByScalar(0.1);
    const ball = around.getBoundingSphere(new THREE.Sphere());
    ball.radius = ball.radius * 1.2 + 0.25;
    this.mesh.boundingSphere = ball;
    this.paint();
  }

  // Gives every piece the color its own material has now: after changing one
  // (someone's "It", and their hat turns red), paint again.
  paint(): void {
    const c = this.mesh.geometry.attributes.color as THREE.BufferAttribute;
    for (const { from, start, end } of this.runs) for (let i = start; i < end; i++) c.setXYZ(i, from.color.r, from.color.g, from.color.b);
    c.needsUpdate = true;
  }
}

// Replaces the plain pieces under `root` by one mesh for each kind of
// material. moving: what turns by itself in there (its joints). Pieces that
// change their shape stay out of it: mark them userData.apart.
export function fuse(root: THREE.Object3D, moving: THREE.Object3D[]): Skin[] {
  const bones = [root, ...moving.filter((o) => o !== root)];
  const boneOf = new Map(bones.map((o, i) => [o, i]));
  const kinds = new Map<string, { pieces: Piece[]; around: THREE.Box3 }>();
  // at: where o's parent is, seen from the last joint above it; whole: seen from the root.
  const look = (o: THREE.Object3D, bone: number, at: THREE.Matrix4, whole: THREE.Matrix4, mirrored: boolean): void => {
    const own = boneOf.get(o);
    if (o !== root) {
      o.updateMatrix();
      whole = whole.clone().multiply(o.matrix);
      if (own === undefined) at = at.clone().multiply(o.matrix);
      else if (o.matrix.determinant() < 0) mirrored = !mirrored;
    }
    if (own !== undefined) {
      bone = own;
      at = new THREE.Matrix4();
    }
    if (goesIn(o)) {
      const mesh = o as Piece["mesh"];
      const kind = kindOf(o)!;
      let k = kinds.get(kind);
      if (!k) kinds.set(kind, (k = { pieces: [], around: new THREE.Box3() }));
      k.pieces.push({ mesh, bone, at, mirrored });
      mesh.geometry.computeBoundingBox();
      k.around.union(mesh.geometry.boundingBox!.clone().applyMatrix4(whole));
    }
    for (const child of o.children) look(child, bone, at, whole, mirrored);
  };
  look(root, 0, new THREE.Matrix4(), new THREE.Matrix4(), false);
  // One for all of them: where the joints are only has to be sent once a frame.
  // (Corners are measured from their joint, so there's no pose to undo first.)
  const skeleton = new THREE.Skeleton(bones as THREE.Bone[], bones.map(() => new THREE.Matrix4()));
  return [...kinds.values()].map(({ pieces, around }) => {
    for (const p of pieces) p.mesh.removeFromParent();
    const skin = new Skin(pieces, skeleton, around);
    root.add(skin.mesh);
    return skin;
  });
}
