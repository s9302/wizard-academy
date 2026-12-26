// The Warden's Vault, as you see it: the doors between its rooms (solid until
// the server says they're open), the clockwork birds, the vials, and the card
// that says what a room wants from you. (Its rules: shared vaultRules.ts; who
// keeps the score: server VaultRoom.ts.)

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { birdAt, BIRDS, DOOR_HIGH, DOOR_WIDE, LAST_STAGE, VAULT_DOORS, VAULT_ROOMS, type VaultState, VIAL_COLORS, type VialColor, VIALS, WAVES } from "../../../shared/src/levels/vaultRules.ts";
import type { VaultDoMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { debris, flash, smoke, sparks } from "../graphics/effects.ts";
import { Flames } from "../graphics/Flames.ts";
import { particles } from "../graphics/Particles.ts";
import { easing, smooth } from "../motion/ease.ts";
import { merge } from "./stoneLooks.ts";

const OPENS = 1.8; // seconds
const AGAIN_MS = 750; // between two tries (the server's a little quicker)
type Piece = (name: string, color?: string) => THREE.Object3D;
type Door = { z: number; bar: RAPIER.Collider; looks: THREE.Object3D | null; open: number; wanted: boolean };

export class Vault {
  private root = new THREE.Group();
  private doors: Door[];
  private fire = new Flames(0.3);
  private birds: THREE.InstancedMesh;
  private wings: THREE.InstancedMesh;
  private key: THREE.Object3D;
  private vials = new Map<VialColor, THREE.Object3D>();
  private now: VaultState = { stage: 0, left: 0, wave: 0, vials: [], clues: [] };
  private heard = false;
  private triedAt = 0;
  private card = document.createElement("div");
  private send: (msg: VaultDoMsg) => void;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(parent: THREE.Object3D, world: RAPIER.World, hud: HTMLElement, piece: Piece, send: (msg: VaultDoMsg) => void) {
    this.send = send;
    parent.add(this.root);
    const looks = ["vaultThorns", "vaultBirdGate", "vaultIvoryGate", null];
    this.doors = VAULT_DOORS.map((z, i) => {
      const bar = world.createCollider(RAPIER.ColliderDesc.cuboid(DOOR_WIDE / 2, DOOR_HIGH / 2, 0.25).setTranslation(0, DOOR_HIGH / 2, z));
      const name = looks[i];
      const door = name ? piece(name) : null;
      if (door) {
        door.position.z = z;
        this.root.add(door);
      }
      return { z, bar, looks: door, open: 0, wanted: false };
    });
    for (let i = 0; i < 16; i++) {
      const x = ((i % 8) / 7 - 0.5) * (DOOR_WIDE - 0.2) + (i > 7 ? 0.2 : 0);
      this.fire.add([x, 0, VAULT_DOORS[3] + (i > 7 ? 0.18 : -0.1)], { width: 0.85, height: DOOR_HIGH * (0.82 + ((i * 7) % 5) * 0.05), color: ["#4fc8ff", "#2f7dff", "#9fe8ff"][i % 3] });
    }
    this.fire.build(this.root);

    // The flock.
    const metal = (emissive: string) => new THREE.MeshLambertMaterial({ color: "#ffffff", emissive, side: THREE.DoubleSide });
    this.birds = new THREE.InstancedMesh(birdShape(), metal("#4a3216"), BIRDS.count);
    this.wings = new THREE.InstancedMesh(wingShape(), metal("#3a2c1c"), BIRDS.count * 2);
    const tint = new THREE.Color();
    for (let i = 0; i < BIRDS.count; i++) {
      this.birds.setColorAt(i, tint.set(i ? ["#e0b050", "#c8ccd6", "#b8904a", "#d9c48a"][i % 4] : "#ff7a3a"));
      for (const j of [0, 1]) this.wings.setColorAt(i * 2 + j, tint.set(i ? ["#f0cf80", "#e4e8f0", "#d0a860"][i % 3] : "#8affc0"));
    }
    this.key = piece("vaultKey");
    for (const mesh of [this.birds, this.wings]) mesh.frustumCulled = false;
    this.root.add(this.birds, this.wings, this.key);

    for (const color of Object.keys(VIAL_COLORS) as VialColor[]) {
      const vial = piece("vaultVial", VIAL_COLORS[color]);
      vial.scale.setScalar(1.25);
      vial.position.set(...VIALS.at[2]);
      this.vials.set(color, vial);
      this.root.add(vial);
    }
    this.card.id = "vault-card";
    this.card.hidden = true;
    hud.appendChild(this.card);
  }

  get stage(): number {
    return this.now.stage;
  }

  // The latest from the server.
  hear(state: VaultState): void {
    const was = this.now;
    this.now = state;
    const further = this.heard && state.stage > was.stage;
    this.doors.forEach((d, i) => {
      d.wanted = i < state.stage;
      d.bar.setEnabled(!d.wanted);
      // (Before you got here, or a new run: there at once.)
      if (!this.heard || (!d.wanted && d.open > 0)) d.open = d.wanted ? 1 : 0;
    });
    if (further) {
      const at: Vec3 = [0, 1.9, VAULT_DOORS[state.stage - 1]];
      sound.fx("rumble", { at });
      sound.fx("checkpoint");
      if (state.stage === 1) debris(at, "#4f7a3a", "#2c4a26", { count: 40, spread: 1.5, speed: 2.5, up: 2 });
      else if (state.stage === 4) smoke(at, "#cfeeff", "#6a9ac0", { count: 16, spread: 1.4, up: 1.6, size: 0.9, life: 1.6 });
      else smoke([0, 0.3, at[2]], "#b3a690", "#948873", { count: 12, spread: 1.4, size: 0.6 });
    }
    if (this.heard && state.stage === 3 && was.stage === 3 && state.vials.join() !== was.vials.join()) sound.play("glass", { at: VIALS.at[2] });
    this.heard = true;
    this.write();
  }

  private write(): void {
    const { stage, left, wave, clues } = this.now;
    const room = VAULT_ROOMS[stage];
    this.card.hidden = !room;
    if (!room) return;
    const line = (tag: string, text: string) => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    this.card.replaceChildren(line("small", `Room ${stage + 1} of ${LAST_STAGE + 1}`), line("h3", room.name), line("p", room.task));
    if (stage === 0 && left) this.card.append(line("b", `${left} heart${left === 1 ? "" : "s"} left`));
    if (stage === 2 && wave) this.card.append(line("b", `Wave ${wave} of ${WAVES.length} \u00b7 ${left} left`));
    if (!clues.length) return;
    const list = document.createElement("ul");
    for (const clue of clues) list.append(line("li", clue));
    this.card.append(list, line("p", "One vial is the way through, one heals, one is water, and two are venom. All of the clues are true."));
  }

  // What E would do from here. t: the server's clock (s).
  prompt(p: Vec3, t: number): { label: string; act: () => void } | null {
    const act = (what: VaultDoMsg["do"], i: number) => () => {
      const now = performance.now();
      if (now - this.triedAt < AGAIN_MS) return;
      this.triedAt = now;
      this.send({ t: "vaultDo", do: what, i });
      sound.fx("swing", { volume: 0.6 });
    };
    if (this.now.stage === 1) {
      let [best, which] = [BIRDS.reach, -1];
      for (let i = 0; i < BIRDS.count; i++) {
        const b = birdAt(i, t);
        // (You reach further for the one you're after.)
        const d = Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) * (i ? 1.7 : 1);
        if (d < best) [best, which] = [d, i];
      }
      if (which >= 0) return { label: which ? "Catch this bird" : "Catch the bird with the key", act: act("catch", which) };
    }
    if (this.now.stage === 3) {
      const i = VIALS.at.findIndex(([x, , z]) => Math.abs(p[0] - x) < 0.62 && Math.abs(p[2] - z) < VIALS.reach);
      if (i >= 0) return { label: `Drink the ${this.now.vials[i]} vial`, act: act("drink", i) };
    }
    return null;
  }

  // t: the server's clock (s). eye: the camera.
  update(t: number, dt: number, eye: THREE.Vector3): void {
    this.doors.forEach((d, i) => {
      d.open = Math.min(1, Math.max(0, d.open + (d.wanted ? dt : -dt) / OPENS));
      const k = smooth(d.open);
      if (!d.looks) return;
      d.looks.visible = k < 0.999;
      // The briars shrink back into the floor; the others go up into the wall.
      if (i === 0) d.looks.scale.set(1 + 0.12 * k, Math.max(0.001, 1 - k), 1);
      else d.looks.position.y = k * DOOR_HIGH;
    });
    this.fire.update(t % 1000, 1 - smooth(this.doors[3].open));
    if (this.doors[3].open < 0.1 && Math.abs(eye.z - VAULT_DOORS[3]) < 25 && Math.random() < 12 * dt) sparks([(Math.random() - 0.5) * DOOR_WIDE, 0.4, VAULT_DOORS[3]], "#e8faff", "#4fc8ff", { count: 1, speed: 0.6, up: 2.4, gravity: -0.5, life: 1.2 });
    this.fly(t, eye);
    this.now.vials.forEach((color, i) => {
      const at = this.vials.get(color)!.position;
      const [x, y, z] = VIALS.at[i];
      const far = Math.abs(x - at.x);
      at.x += (x - at.x) * easing(5, dt);
      at.y = y + Math.min(0.35, far * 0.4); // (over each other)
      at.z = z;
    });
  }

  private fly(t: number, eye: THREE.Vector3): void {
    const seen = eye.z > 6;
    this.birds.visible = this.wings.visible = seen;
    const here = this.now.stage <= 1; // the one with the key
    this.key.visible = seen && here;
    if (!seen) return;
    for (let i = 0; i < BIRDS.count; i++) {
      const [p, next] = [birdAt(i, t), birdAt(i, t + 0.06)];
      const [vx, vy, vz] = [next[0] - p[0], next[1] - p[1], next[2] - p[2]];
      const yaw = Math.atan2(vx, vz);
      const big = i ? 1 : here ? 1.55 : 0;
      const climb = -Math.atan2(vy, Math.hypot(vx, vz)) * 0.7;
      this.q.setFromEuler(this.e.set(climb, yaw, 0, "YXZ"));
      this.birds.setMatrixAt(i, this.m.compose(this.v.set(...p), this.q, this.s.setScalar(big)));
      // (Clockwork: it beats, and sticks a moment.)
      const beat = Math.sin(t * (i ? 17 + (i % 5) : 9) + i * 2.4);
      const flap = 0.25 + 0.7 * Math.sign(beat) * Math.abs(beat) ** 0.6;
      for (const j of [0, 1]) {
        this.q.setFromEuler(this.e.set(climb, yaw, j ? -flap : flap, "YXZ"));
        this.wings.setMatrixAt(i * 2 + j, this.m.compose(this.v.set(p[0], p[1] + 0.05 * big, p[2]), this.q, this.s.set(j ? -big : big, big, big)));
      }
      if (i || !here) continue;
      this.key.position.set(p[0], p[1] - 0.2, p[2]);
      this.key.rotation.set(0.25 * Math.sin(t * 5), yaw, 0.2 * Math.sin(t * 3.7));
      if (Math.random() < 0.35) particles.emit({ at: p, count: 1, color: "#d8ffe8", color2: "#3fff9a", spread: 0.25, speed: 0.2, gravity: 0.5, size: 0.07, life: 1.1 });
      if (Math.random() < 0.02) flash(p, "#6affb0", 0.5, 7, 300);
    }
    this.birds.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
  }
}

// A bird the length of a hand, along z, its beak in front.
function birdShape(): THREE.BufferGeometry {
  return merge([
    new THREE.SphereGeometry(0.1, 9, 7).scale(0.8, 0.85, 1.7),
    new THREE.SphereGeometry(0.066, 8, 6).translate(0, 0.07, 0.17),
    new THREE.ConeGeometry(0.022, 0.09, 5).rotateX(Math.PI / 2).translate(0, 0.065, 0.265),
    new THREE.BoxGeometry(0.1, 0.012, 0.2).translate(0, 0.015, -0.23),
    new THREE.TorusGeometry(0.034, 0.01, 4, 8).rotateY(Math.PI / 2).translate(0, 0.12, -0.05), // its winding key
  ]);
}
// Three long feathers, out to +x.
function wingShape(): THREE.BufferGeometry {
  return merge([0, 1, 2].map((i) => new THREE.BoxGeometry(0.34 - 0.06 * i, 0.008, 0.075).translate(0.2 - 0.03 * i, 0, 0).rotateY(0.28 * i - 0.1).translate(0, 0, 0.05 - 0.05 * i)));
}
