// Battle royale pickups, floating where the server put them: a Fire Tome (a
// book with a flame on its cover), a Healing Draught (a flask), a Ward (a
// small shield), and the powerups you carry until F: a Haste Charm (a
// lightning bolt), Cloud Boots (with wings), a Shadow Cloak and a Fury Rune
// (cut into a stone). Walking into one is all it takes; the server decides if
// you got it.
//
// The models are made in models/things.py.

import * as THREE from "three";
import { type PickupKind, PICKUPS } from "../../../shared/src/combat.ts";
import type { PickupInfo } from "../../../shared/src/protocol.ts";
import { thing } from "../graphics/beast.ts";
import { chainLinks } from "../graphics/chain.ts";
import { magic, type MagicMesh, place } from "../graphics/magic.ts";
import { particles } from "../graphics/Particles.ts";
import { discard } from "../graphics/screen.ts";

const MODEL: Record<PickupKind, string> = { tome: "tome", potion: "potion", ward: "ward", haste: "haste", quadjump: "boots", cloak: "cloak", fury: "rune" };
const FLOOR = 0.9; // it floats this high

type Item = { root: THREE.Group; item: THREE.Group; circle: MagicMesh; color: string; turn: number };

export class Pickups {
  private scene: THREE.Scene;
  private items = new Map<number, Item>();
  private lastSpark = 0;
  // Hidden, until the room has compiled its shaders: so the first pickup to
  // turn up (or the first grapple) doesn't make the game stutter. (The flask
  // has all it takes: solid parts and clear ones.)
  private spare = new THREE.Group();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.spare.name = "warm up";
    this.spare.visible = false;
    this.spare.add(thing("potion"), magic("circle", { color: "#ffffff", size: 1 }), chainLinks(1));
    scene.add(this.spare);
  }

  set(list: PickupInfo[]): void {
    const keep = new Set(list.map((p) => p.id));
    for (const [id, item] of this.items) {
      if (keep.has(id)) continue;
      this.scene.remove(item.root);
      discard(item.root);
      this.items.delete(id);
    }
    for (const p of list) if (!this.items.has(p.id)) this.items.set(p.id, this.make(p));
  }

  private make({ id, kind, p }: PickupInfo): Item {
    const { color } = PICKUPS[kind];
    const root = new THREE.Group();
    const item = thing(MODEL[kind]);
    // (In the air, and small: its shadow would hardly show.)
    item.traverse((o) => (o.castShadow = false));
    // A circle of magic on the ground holds it up.
    const circle = magic("circle", { color, size: 0.8, strength: 0.6 });
    circle.position.y = 0.05 - FLOOR;
    root.add(item, circle);
    root.position.set(...p);
    this.scene.add(root);
    place(circle);
    return { root, item, circle, color, turn: id * 2.4 };
  }

  update(time: number): void {
    if (this.spare.parent) {
      this.scene.remove(this.spare);
      discard(this.spare);
    }
    const spark = time - this.lastSpark > 0.1;
    if (spark) this.lastSpark = time;
    for (const { root, item, color, turn } of this.items.values()) {
      const bob = Math.sin(time * 2 + turn) * 0.09;
      item.position.y = bob;
      item.rotation.set(0.1 * Math.sin(time * 1.3 + turn), time * 1.1 + turn, 0);
      if (!spark) continue;
      const { x, y, z } = root.position;
      // Light around it, and specks rising out of the circle.
      particles.emit({ at: [x, y + bob, z], count: 1, even: true, color, size: 0.62, grow: 1.15, alpha: 0.13, life: 0.5 });
      particles.emit({ at: [x, y - FLOOR + 0.1, z], kind: "star", count: 1, color, color2: "#ffffff", ring: 0.62, speed: 0.1, up: 0.75, life: 1.3, size: 0.13, wander: 0.12 });
    }
  }
}
