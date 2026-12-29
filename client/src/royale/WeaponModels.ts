// What people hold: models made in Blender (models/weapons.py), in other
// players' hands (Avatar.ts) and in your own (Viewmodel.ts). A weapon's grip
// is at its origin, pointing up (+Y) like a sword held upright. The bow is the
// exception: its limbs run along Y and its arrow points along -Z, and
// setBowDraw() pulls its string back.

import * as THREE from "three";
import { isGun } from "../../../shared/src/guns.ts";
import { gunModel, makeGuns } from "../guns/models.ts";
import type { Held } from "../motion/clips.ts";
import { type HeldPart, heldMaterial, heldShape, magicOrb } from "../graphics/held.ts";
import { quality } from "../quality.ts";

// Whose hands: the colors of their skin and clothes, and what's on their arms.
export type Dress = { skin: string; cloth: string; trim: string; arm: "sleeve" | "bracer" | "armBare" };
export const PLAIN: Dress = { skin: "#e2b48c", cloth: "#5a4a7a", trim: "#e8c547", arm: "sleeve" };
const WRAP = "#e8e0cc";

const move = (x: number, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
export const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1); // a right hand's model, for the left

export type Made = { material: THREE.Material; colors: Record<string, string>; own: boolean };
export function heldParts(dress: Dress, own: boolean): Made {
  return { material: heldMaterial(own), colors: { skin: dress.skin, cloth: dress.cloth, trim: dress.trim, wrap: WRAP }, own };
}
export function heldMesh(made: Made, ...parts: HeldPart[]): THREE.Mesh {
  // (Others are seen from farther off than your own hands: on Low they get by
  // with fewer triangles.)
  const m = new THREE.Mesh(heldShape(parts, made.colors, !made.own && quality() === "low"), made.material);
  m.castShadow = false;
  return m;
}

// Which of the wands is somebody's: always the same one.
export const wandOf = (id: number): string => `wand${Math.abs(Math.floor(id)) % 4}`;
export const WAND_TIP = 0.29; // how far its tip is from the middle of the hand (m)

// id: whose it is (wands differ).
export function makeWeapon(weapon: Held, spellColor = "#b48cff", dress = PLAIN, id = 0): THREE.Group {
  const g = new THREE.Group();
  const made = heldParts(dress, false);
  switch (weapon) {
    case "bow":
      return makeBow(made);
    case "wand":
      g.add(heldMesh(made, { model: wandOf(id) }));
      return g;
    case "daggers":
    case "fists":
      // One for each hand, side by side (a pair of separate things).
      for (const s of [-1, 1]) {
        const one = heldMesh(made, { model: weapon === "fists" ? "handFist" : "dagger", at: s < 0 ? MIRROR : undefined });
        one.position.x = s * (weapon === "fists" ? 0.13 : 0.12);
        g.add(one);
      }
      return g;
    case "guard":
      g.add(heldMesh(made, { model: "handPalm" }), chiRing(false));
      return g;
    case "spell":
      g.add(magicOrb(spellColor, 0.075).translateY(0.16));
      return g;
    default:
      if (isGun(weapon)) makeGuns();
      g.add(heldMesh(made, { model: isGun(weapon) ? gunModel(weapon) : weapon }));
      return g;
  }
}

// A faint ring of chi before a raised palm.
export function chiRing(own: boolean): THREE.Object3D {
  const ring = magicOrb("#9fefff", 0.03, own);
  ring.position.set(0, 0.02, -0.075);
  return ring;
}

// ---- The bow ----

const TIP: [y: number, z: number] = [0.515, 0.094]; // where the string is tied, at rest
const ROOT = 0.1; // the limbs bend from here (y)
const NOCK_Y = 0.075; // the arrow lies just over the hand
const DRAW = 0.4; // how far the string comes back
const FLEX = 0.17; // and how far that bends the limbs (radians)
const ARROW = 0.36; // from an arrow's middle to its nock

type Bow = { limbs: [THREE.Mesh, THREE.Mesh]; strings: [THREE.Mesh, THREE.Mesh]; arrow: THREE.Mesh; hand: THREE.Object3D | null };

export function makeBow(made: Made, ...holding: HeldPart[]): THREE.Group {
  const g = new THREE.Group();
  const limb = () => heldMesh(made, { model: "bowLimb", at: move(0, -ROOT) });
  const string = () => {
    const m = new THREE.Mesh(stringShape(), made.material);
    m.castShadow = false;
    return m;
  };
  const bow: Bow = { limbs: [limb(), limb()], strings: [string(), string()], arrow: heldMesh(made, { model: "arrow" }), hand: null };
  g.add(heldMesh(made, { model: "bowGrip" }, ...holding), ...bow.limbs, ...bow.strings, bow.arrow);
  g.userData.bow = bow;
  setBowDraw(g, 0, false);
  return g;
}

let thread: THREE.BufferGeometry | null = null;
function stringShape(): THREE.BufferGeometry {
  if (thread) return thread;
  thread = new THREE.CylinderGeometry(0.0021, 0.0021, 1, 5, 1, true);
  const n = thread.getAttribute("position").count;
  thread.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.82), 3));
  thread.setAttribute("aHeld", new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 3 ? 1 : 0)), 4));
  thread.userData.shared = true;
  return thread;
}

const up = new THREE.Vector3(0, 1, 0);
const nock = new THREE.Vector3();
const tip = new THREE.Vector3();
const along = new THREE.Vector3();

// Pull the string back: 0 at rest, 1 fully drawn; `nocked` shows the arrow.
export function setBowDraw(g: THREE.Object3D, draw: number, nocked: boolean): void {
  const bow = g.userData.bow as Bow | undefined;
  if (!bow) return;
  nock.set(0, NOCK_Y, TIP[1] + draw * DRAW);
  const bend = draw * FLEX;
  const [y, z] = [TIP[0] - ROOT, TIP[1]];
  for (const [i, side] of [1, -1].entries()) {
    const limb = bow.limbs[i];
    // (The lower limb is the upper one turned over.)
    limb.position.set(0, side * ROOT, 0);
    limb.rotation.set(side * bend, 0, side > 0 ? 0 : Math.PI);
    tip.set(0, side * (ROOT + y * Math.cos(bend) - z * Math.sin(bend)), y * Math.sin(bend) + z * Math.cos(bend));
    const string = bow.strings[i];
    along.subVectors(tip, nock);
    string.position.copy(tip).add(nock).multiplyScalar(0.5);
    string.scale.y = along.length();
    string.quaternion.setFromUnitVectors(up, along.normalize());
  }
  bow.arrow.visible = nocked;
  bow.arrow.position.set(0, NOCK_Y, nock.z - ARROW);
  bow.hand?.position.copy(nock);
}

export function disposeWeapon(g: THREE.Object3D): void {
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (!o.geometry.userData.shared) o.geometry.dispose();
    (o.material as THREE.Material).dispose();
  });
}
