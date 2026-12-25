// Your own hands and what's in them, at the bottom of the screen (a
// "viewmodel"), with an attack animation per weapon (a sword's slash, a mace's
// overhead smash, a staff's jab, daggers stabbing in turn, a shield bash, a
// casting push) and a dip while swapping. The bow is held drawn with an arrow
// nocked; a shot snaps the string forward, then it's nocked and drawn again
// over its cooldown.
//
// It's a child of the camera, and drawn as if it were nearer than anything
// else, so it never pokes into walls (held.ts). The forearms aren't part of
// the animations: each frame they're laid between the hand, wherever that is
// by then, and an elbow just out of sight.

import * as THREE from "three";
import { SKIN_COLORS } from "../../../shared/src/appearance.ts";
import type { WeaponId } from "../../../shared/src/classes.ts";
import type { Look } from "../../../shared/src/unlocks.ts";
import { robeColor } from "../Avatar.ts";
import { type HeldPart, magicOrb } from "../graphics/held.ts";
import { model } from "../graphics/models.ts";
import type { Hands } from "../View.ts";
import { chiRing, disposeWeapon, type Dress, heldMesh, heldParts, makeBow, MIRROR, PLAIN, setBowDraw } from "./WeaponModels.ts";

// How long each weapon's attack animation takes.
const SWING_MS: Partial<Record<WeaponId, number>> = { sword: 340, mace: 420, staff: 300, daggers: 200, shield: 300 };
const DEFAULT_SWING_MS = 280;

const ease = (t: number) => t * t * (3 - 2 * t); // smoothstep
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
// 0 -> 1 over [a, b] of the animation, eased.
const span = (k: number, a: number, b: number) => ease(clamp01((k - a) / (b - a)));
const SWAP_MS = 400;
const HALF = 0.62; // a bow drawn all the way would fill the screen with your own arm

type Triple = [number, number, number];
// Where each weapon sits in view (camera space: x right, y up, -z ahead).
export const POSE: Record<WeaponId, { pos: Triple; rot: Triple; scale: number }> = {
  sword: { pos: [0.34, -0.31, -0.58], rot: [-0.45, 0.25, -0.12], scale: 0.9 },
  shield: { pos: [-0.4, -0.33, -0.72], rot: [0.05, 0.35, 0.05], scale: 0.8 },
  bow: { pos: [0.1, -0.23, -0.8], rot: [0.14, 0.12, -1], scale: 0.85 },
  daggers: { pos: [0, -0.29, -0.52], rot: [-0.7, 0, 0], scale: 0.9 },
  staff: { pos: [0.36, -0.34, -0.62], rot: [-0.34, 0.1, -0.1], scale: 0.78 },
  spell: { pos: [0.32, -0.32, -0.58], rot: [0.3, 0.25, 0], scale: 0.95 },
  mace: { pos: [0.36, -0.32, -0.6], rot: [-0.4, 0.2, -0.16], scale: 0.9 },
  holy: { pos: [0.31, -0.3, -0.58], rot: [0.05, -0.2, 0], scale: 0.9 },
  thorns: { pos: [0.32, -0.3, -0.58], rot: [-0.35, 0.1, -0.12], scale: 0.95 },
  sickle: { pos: [0.34, -0.31, -0.58], rot: [-0.4, 0.2, -0.16], scale: 0.9 },
  fists: { pos: [0, -0.27, -0.5], rot: [0, 0, 0], scale: 0.95 },
  guard: { pos: [0.2, -0.2, -0.5], rot: [0.1, -0.25, 0.08], scale: 0.9 },
};
// Where your elbows are (the second: the right one, drawing a bow).
const ELBOW: Triple = [0.5, -0.72, -0.05];
export const DRAWING: Triple = [0.62, -0.7, 0.05];
const ARM = 0.5; // how long a sleeve's model is

// A hand (its mesh, or the thing it's part of), and the forearm behind it.
type Arm = { on: THREE.Object3D; wrist: THREE.Vector3; side: 1 | -1; sleeve: THREE.Mesh };

const UP = new THREE.Vector3(0, 1, 0);

// Your arms, dressed like the rest of you.
const ARMS: Partial<Record<Look["outfit"], Dress["arm"]>> = { monk: "armBare", rogue: "bracer", ranger: "bracer", traveler: "bracer", gown: "armBare", battlemage: "bracer", tunic: "bracer" };
// Sleeves that aren't in your robe's color.
const SLEEVES: Partial<Record<Look["outfit"], string>> = { rogue: "#3b3442", ranger: "#5f6b4a", traveler: "#8a7a62" };
export function dressFor(id: number, look: Look): Dress {
  const cloth = SLEEVES[look.outfit] ?? `#${robeColor(id, look).getHexString()}`;
  return { skin: SKIN_COLORS[look.skin], cloth, trim: "#e8c547", arm: ARMS[look.outfit] ?? "sleeve" };
}

export class Viewmodel {
  private root = new THREE.Group();
  private hidden = false;
  private visible = true;
  private current: THREE.Group | null = null;
  private arms: Arm[] = [];
  private pair: [left: THREE.Object3D, right: THREE.Object3D] | null = null; // daggers, fists
  private weapon: WeaponId | null = null;
  private spellColor: string | undefined;
  private dress: Dress = PLAIN;
  private swingAt = -Infinity;
  private swapAt = -Infinity;
  private reloadMs = 900; // the bow: how long until it's drawn again
  private stabSide = 1; // daggers alternate

  constructor(camera: THREE.Camera) {
    camera.add(this.root);
  }

  // What you're wearing.
  setDress(dress: Dress): void {
    if (JSON.stringify(dress) === JSON.stringify(this.dress)) return;
    this.dress = dress;
    if (this.weapon) this.build(this.weapon);
  }

  show(weapon: WeaponId, spellColor?: string): void {
    if (weapon === this.weapon && spellColor === this.spellColor) return;
    if (this.weapon !== null && weapon !== this.weapon) this.swapAt = performance.now();
    this.weapon = weapon;
    this.spellColor = spellColor;
    this.build(weapon);
  }

  private clear(): void {
    for (const o of [...this.root.children]) {
      this.root.remove(o);
      disposeWeapon(o);
    }
    this.current = null;
    this.arms = [];
    this.pair = null;
  }

  private build(weapon: WeaponId): void {
    this.clear();
    const made = heldParts(this.dress, true);
    const move = (x: number, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
    // A hand's model where it's needed, with an arm behind it.
    const arms: { wrist: THREE.Vector3; side: 1 | -1 }[] = [];
    const hand = (name: string, side: 1 | -1, at = move(0)): HeldPart => {
      const m = side < 0 ? at.clone().multiply(MIRROR) : at;
      arms.push({ wrist: new THREE.Vector3(...(model(name).extra.wrist as Triple)).applyMatrix4(m), side });
      return { model: name, at: m };
    };
    let group = new THREE.Group();
    let on: THREE.Object3D[] = [];
    switch (weapon) {
      case "bow": {
        const left = hand("handGrip", -1);
        group = makeBow(made, left);
        const right = heldMesh(made, hand("handDraw", 1));
        group.userData.bow.hand = right;
        group.add(right);
        on = [group, right];
        break;
      }
      case "shield": {
        // On your left arm; you see its straps, and your hand in one of them.
        const grip = hand("handGrip", -1, move(0.105, 0.1, 0.055).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
        group.add(heldMesh(made, { model: "shield", at: MIRROR }, grip));
        break;
      }
      case "daggers":
      case "fists": {
        const one = (side: 1 | -1): THREE.Object3D => {
          const parts = weapon === "fists" ? [hand("handFist", side)] : [hand("handGrip", side), { model: "dagger", at: side < 0 ? MIRROR : undefined }];
          return heldMesh(made, ...parts);
        };
        this.pair = [one(-1), one(1)];
        group.add(...this.pair);
        on = this.pair;
        break;
      }
      case "guard":
        group.add(heldMesh(made, hand("handPalm", 1)), chiRing(true));
        break;
      case "spell":
        group.add(heldMesh(made, hand("handCupped", 1)), magicOrb(this.spellColor ?? "#b48cff", 0.052, true).translateY(0.12));
        break;
      default: {
        const [name, y] = GRIPS[weapon] ?? ["handGrip", 0];
        group.add(heldMesh(made, { model: weapon }, hand(name, 1, move(0, y))));
      }
    }
    this.arms = arms.map((a, i) => {
      const sleeve = heldMesh(made, { model: this.dress.arm });
      sleeve.matrixAutoUpdate = false;
      return { ...a, on: on[i] ?? group, sleeve };
    });
    this.current = group;
    this.root.add(group, ...this.arms.map((a) => a.sleeve));
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.frustumCulled = false;
      if (!(o.material as THREE.Material).transparent) o.renderOrder = -10; // it hides what's behind it: first
    });
  }

  // An attack. reloadMs: for the bow, its cooldown (re-nock and draw).
  swing(reloadMs = 900): void {
    this.swingAt = performance.now();
    this.reloadMs = reloadMs;
    this.stabSide = -this.stabSide;
  }

  // Seen from your own eyes at all (not in third person).
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.visible = visible && !this.hidden;
  }

  // Nothing in your hands for a while (Dragon Form, Rock Disguise).
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.root.visible = this.visible && !hidden;
  }

  // hands: moving with your steps, and a moment behind your eyes (see View).
  update(hands: Hands): void {
    if (!this.current || !this.weapon) return;
    const pose = POSE[this.weapon];
    const now = performance.now();
    // Swapping: the new weapon comes up from below.
    const swap = ease(clamp01((now - this.swapAt) / SWAP_MS));
    const dip = (1 - swap) * 0.4;
    this.current.position.set(pose.pos[0] + hands.x, pose.pos[1] + hands.y - dip, pose.pos[2] + hands.z);
    this.current.rotation.set(pose.rot[0] - dip * 0.8, pose.rot[1], pose.rot[2] + hands.tilt);
    this.current.scale.setScalar(pose.scale);
    if (this.pair) for (const [i, one] of this.pair.entries()) this.hold(one, i ? 1 : -1, this.weapon);
    this.animate(this.current, this.weapon, now - this.swingAt);
    this.current.updateMatrix();
    for (const arm of this.arms) this.reach(arm);
  }

  // Each of a pair, held a little inward.
  private hold(one: THREE.Object3D, side: number, weapon: WeaponId): void {
    if (weapon === "fists") {
      one.position.set(side * 0.17, side > 0 ? 0 : 0.015, side > 0 ? 0 : -0.06);
      one.rotation.set(0.35, side * 0.35, side * -0.25);
    } else {
      one.position.set(side * 0.27, 0, 0);
      one.rotation.set(0, side * 0.3, side * 0.32);
    }
  }

  private m = new THREE.Matrix4();
  private at = new THREE.Vector3();
  private back = new THREE.Vector3();
  private x = new THREE.Vector3();
  private y = new THREE.Vector3();

  // Lays a forearm from the wrist toward the elbow.
  private reach(arm: Arm): void {
    const { m, at, back, x, y } = this;
    m.copy(this.current!.matrix);
    if (arm.on !== this.current) {
      arm.on.updateMatrix();
      m.multiply(arm.on.matrix);
    }
    at.copy(arm.wrist).applyMatrix4(m);
    const elbow = this.weapon === "bow" && arm.side > 0 ? DRAWING : ELBOW;
    const size = this.current!.scale.x;
    const long = back.set(arm.side * elbow[0], elbow[1], elbow[2]).sub(at).length();
    back.divideScalar(long);
    x.crossVectors(UP, back).normalize();
    y.crossVectors(back, x);
    // (Its end stays out of sight, however far you reach.)
    arm.sleeve.matrix.makeBasis(x, y, back).scale(x.set(size, size, Math.max(size, long / ARM))).setPosition(at);
    arm.sleeve.matrixWorldNeedsUpdate = true;
  }

  private animate(m: THREE.Group, weapon: WeaponId, ms: number): void {
    if (weapon === "bow") {
      // Held drawn. A shot: the string snaps forward (the arrow's gone), your
      // hand fetches another arrow from behind you, nocks it and draws again
      // over the cooldown.
      const k = ms / this.reloadMs;
      if (k < 0 || k >= 1) return setBowDraw(m, HALF, true);
      const hand = (m.userData.bow as { hand: THREE.Object3D }).hand;
      setBowDraw(m, HALF, false);
      const drawn = this.at.copy(hand.position);
      const snap = clamp01(ms / 60);
      setBowDraw(m, (k < 0.38 ? 1 - snap : span(k, 0.42, 0.95)) * HALF, k >= 0.38);
      if (k < 0.38) {
        const away = span(k, 0.02, 0.17) * (1 - span(k, 0.2, 0.38));
        hand.position.lerpVectors(drawn, hand.position, span(k, 0.17, 0.3));
        hand.position.x += away * 0.22;
        hand.position.y -= away * 0.5;
        hand.position.z += away * 0.12;
      }
      m.position.z += k < 0.15 ? Math.sin((k / 0.15) * Math.PI) * 0.05 : 0; // a little kick
      return;
    }
    const dur = SWING_MS[weapon] ?? DEFAULT_SWING_MS;
    const k = ms / dur;
    if (k < 0 || k >= 1) return;
    switch (weapon) {
      case "sword": {
        // Cock up and right, sweep across to the left, settle back.
        const up = span(k, 0, 0.25) * (1 - span(k, 0.25, 0.55));
        const sweep = span(k, 0.25, 0.55) * (1 - span(k, 0.65, 1));
        m.position.x += up * 0.12 - sweep * 0.55;
        m.position.y += up * 0.12 - sweep * 0.05;
        m.rotation.z += -up * 0.7 + sweep * 1.5;
        m.rotation.y += sweep * 0.9;
        m.rotation.x += -sweep * 0.4;
        break;
      }
      case "mace": {
        // Up over the shoulder, then down hard.
        const up = span(k, 0, 0.35) * (1 - span(k, 0.35, 0.55));
        const down = span(k, 0.35, 0.55) * (1 - span(k, 0.7, 1));
        m.position.x -= down * 0.14;
        m.position.y += up * 0.2 - down * 0.04;
        m.position.z += down * -0.1;
        m.rotation.x += up * 0.95 - down * 1.05;
        m.rotation.z += down * 0.45;
        break;
      }
      case "guard":
      case "staff": {
        // A jab forward with a twist.
        const jab = span(k, 0, 0.35) * (1 - span(k, 0.45, 1));
        m.position.z -= jab * 0.3;
        m.position.x -= jab * 0.12;
        m.rotation.x -= jab * 0.6;
        m.rotation.y += jab * 0.8;
        break;
      }
      case "fists":
      case "daggers": {
        // A quick stab or punch, left and right in turn.
        const stab = Math.sin(clamp01(k) * Math.PI);
        const one = this.pair?.[this.stabSide > 0 ? 1 : 0];
        if (!one) break;
        one.position.z -= stab * 0.42;
        one.position.x -= stab * 0.14 * this.stabSide;
        one.position.y += stab * 0.1;
        one.rotation.x -= stab * (weapon === "daggers" ? 0.55 : 0.2);
        break;
      }
      case "shield": {
        // A bash: forward and toward the middle.
        const bash = span(k, 0, 0.3) * (1 - span(k, 0.4, 1));
        m.position.z -= bash * 0.35;
        m.position.x += bash * 0.18;
        m.rotation.y -= bash * 0.4;
        break;
      }
      default: {
        // Casting (spell, holy light): a push forward and a flare.
        const push = Math.sin(clamp01(k) * Math.PI);
        m.position.z -= push * 0.22;
        m.position.y += push * 0.04;
        m.rotation.x -= push * 0.3;
        if (weapon === "spell") m.children[1]?.scale.setScalar(k < 0.3 ? 1 + k * 1.6 : 0.15 + 0.85 * span(k, 0.5, 1)); // it leaves your hand
      }
    }
  }

  dispose(): void {
    this.clear();
    this.root.removeFromParent();
  }
}

// How you hold it: which hand, and how high up its handle.
const GRIPS: Partial<Record<WeaponId, [hand: string, y: number]>> = { mace: ["handGrip", -0.02], staff: ["handStaff", 0], thorns: ["handGrip", -0.05], sickle: ["handGrip", -0.02], holy: ["handGrip", -0.005] };
